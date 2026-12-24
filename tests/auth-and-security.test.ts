import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  parseChatGPTUserFromHeaders,
  safeRelativeReturnPath,
} from "../lib/auth-utils";
import {
  applySecurityHeaders,
  isSameOriginMutation,
} from "../lib/security-headers";

describe("parseChatGPTUserFromHeaders", () => {
  it("returns null when required headers are missing or invalid", () => {
    assert.equal(parseChatGPTUserFromHeaders(new Headers()), null);
    assert.equal(
      parseChatGPTUserFromHeaders(
        new Headers({ "oai-authenticated-user-id": "user-1" }),
      ),
      null,
    );
    assert.equal(
      parseChatGPTUserFromHeaders(
        new Headers({
          "oai-authenticated-user-id": "   ",
          "oai-authenticated-user-email": "a@example.com",
        }),
      ),
      null,
    );
    assert.equal(
      parseChatGPTUserFromHeaders(
        {
          get(name) {
            if (name === "oai-authenticated-user-id") return "user\r\n1";
            if (name === "oai-authenticated-user-email") return "a@example.com";
            return null;
          },
        },
      ),
      null,
    );
    assert.equal(
      parseChatGPTUserFromHeaders(
        new Headers({
          "oai-authenticated-user-id": "user-1",
          "oai-authenticated-user-email": "invalid-email",
        }),
      ),
      null,
    );
  });

  it("parses valid ChatGPT user headers with optional percent-encoded name", () => {
    const user = parseChatGPTUserFromHeaders(
      new Headers({
        "oai-authenticated-user-id": "usr_123",
        "oai-authenticated-user-email": "jason@example.com",
        "oai-authenticated-user-full-name": "Jason%20Edwards",
        "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
      }),
    );

    assert.deepEqual(user, {
      userId: "usr_123",
      email: "jason@example.com",
      fullName: "Jason Edwards",
      displayName: "Jason Edwards",
    });

    const malformedNameUser = parseChatGPTUserFromHeaders(
      new Headers({
        "oai-authenticated-user-id": "usr_123",
        "oai-authenticated-user-email": "jason@example.com",
        "oai-authenticated-user-full-name": "%E0%A4%A",
        "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
      }),
    );
    assert.equal(malformedNameUser?.displayName, "jason@example.com");
    assert.equal(malformedNameUser?.fullName, null);
  });
});

describe("safeRelativeReturnPath", () => {
  it("prevents open redirects and reserved auth path loops", () => {
    assert.equal(safeRelativeReturnPath("//evil.com"), "/");
    assert.equal(safeRelativeReturnPath("/\\evil.com"), "/");
    assert.equal(safeRelativeReturnPath("https://evil.com/path"), "/");
    assert.equal(safeRelativeReturnPath("/\r\nSet-Cookie: a=b"), "/");
    assert.equal(safeRelativeReturnPath("/signin-with-chatgpt"), "/");
    assert.equal(safeRelativeReturnPath("/signout-with-chatgpt?x=1"), "/");
    assert.equal(safeRelativeReturnPath("/callback"), "/");

    assert.equal(
      safeRelativeReturnPath("/notebook?tab=library#top"),
      "/notebook?tab=library#top",
    );
    assert.equal(
      chatGPTSignInPath("//evil.com"),
      "/signin-with-chatgpt?return_to=%2F",
    );
    assert.equal(
      chatGPTSignOutPath("/study"),
      "/signout-with-chatgpt?return_to=%2Fstudy",
    );
  });
});

describe("isSameOriginMutation", () => {
  it("allows same-origin requests and blocks cross-site/mismatched origins", () => {
    const valid = new Request("https://linux-lab.example/api/notebook", {
      method: "PUT",
      headers: {
        Origin: "https://linux-lab.example",
        "Sec-Fetch-Site": "same-origin",
      },
    });
    assert.equal(isSameOriginMutation(valid), true);

    const proxied = new Request("http://linux-lab.example/api/notebook", {
      method: "PUT",
      headers: {
        Origin: "https://linux-lab.example",
        "X-Forwarded-Proto": "https",
        "Sec-Fetch-Site": "same-origin",
      },
    });
    assert.equal(isSameOriginMutation(proxied), true);

    const crossOrigin = new Request("https://linux-lab.example/api/notebook", {
      method: "PUT",
      headers: {
        Origin: "https://attacker.example",
        "Sec-Fetch-Site": "cross-site",
      },
    });
    assert.equal(isSameOriginMutation(crossOrigin), false);

    const crossSiteOnly = new Request(
      "https://linux-lab.example/api/notebook",
      {
        method: "PUT",
        headers: {
          "Sec-Fetch-Site": "cross-site",
        },
      },
    );
    assert.equal(isSameOriginMutation(crossSiteOnly), false);

    const badReferer = new Request("https://linux-lab.example/api/notebook", {
      method: "PUT",
      headers: {
        Referer: "https://attacker.example/form.html",
      },
    });
    assert.equal(isSameOriginMutation(badReferer), false);
  });
});

describe("applySecurityHeaders", () => {
  it("applies strict API headers on /api/ routes and document headers elsewhere", () => {
    const apiReq = new Request("https://linux-lab.example/api/notebook");
    const apiRes = applySecurityHeaders(Response.json({ ok: true }), apiReq);
    assert.equal(apiRes.headers.get("Cache-Control"), "private, no-store");
    assert.equal(apiRes.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(apiRes.headers.get("X-Frame-Options"), "DENY");
    assert.equal(
      apiRes.headers.get("Content-Security-Policy"),
      "default-src 'none'; frame-ancestors 'none'",
    );
    assert.ok(apiRes.headers.get("Strict-Transport-Security"));

    const pageReq = new Request("http://127.0.0.1:5173/");
    const pageRes = applySecurityHeaders(
      new Response("<html></html>", {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
      pageReq,
    );
    assert.equal(pageRes.headers.get("X-Frame-Options"), "SAMEORIGIN");
    assert.equal(pageRes.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(pageRes.headers.get("Cache-Control"), "private, no-store");
    assert.equal(pageRes.headers.get("Strict-Transport-Security"), null);
  });
});
