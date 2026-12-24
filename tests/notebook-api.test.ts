import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  handleGetNotebook,
  handlePutNotebook,
  type NotebookStore,
  type NotebookUser,
} from "../lib/notebook-api";

function createMemoryStore(): NotebookStore & { records: Map<string, string> } {
  const records = new Map<string, string>();
  return {
    records,
    async getContent(userId: string) {
      return records.get(userId) ?? null;
    },
    async upsertContent(userId: string, content: string) {
      records.set(userId, content);
    },
  };
}

describe("notebook API handlers", () => {
  it("rejects unauthenticated GET and PUT requests with 401 and no-store", async () => {
    const store = createMemoryStore();
    const deps = { getUser: async () => null, store };

    const getRes = await handleGetNotebook(deps);
    assert.equal(getRes.status, 401);
    assert.equal(getRes.headers.get("Cache-Control"), "private, no-store");

    const putRes = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cards: [], sources: [], history: [] }),
      }),
      deps,
    );
    assert.equal(putRes.status, 401);
    assert.equal(putRes.headers.get("Cache-Control"), "private, no-store");
  });

  it("returns an empty notebook on first load when no record exists", async () => {
    const store = createMemoryStore();
    const res = await handleGetNotebook({
      getUser: async () => ({ userId: "new-user" }),
      store,
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), "private, no-store");
    assert.deepEqual(await res.json(), {
      data: { cards: [], sources: [], history: [] },
    });
  });

  it("isolates notebook reads and writes strictly per authenticated user", async () => {
    const store = createMemoryStore();
    let activeUser: NotebookUser = { userId: "user-a" };
    const deps = { getUser: async () => activeUser, store };

    const payloadA = {
      cards: [
        {
          id: "c-a",
          question: "What does uname -a do?",
          answer: "Prints system information.",
          excerpt: "uname -a prints all system information.",
          source: "s-a",
          tag: "System",
          status: "approved",
          seen: 1,
          known: 1,
        },
      ],
      sources: [{ id: "s-a", name: "User A Notes", text: "uname -a prints all system information." }],
      history: [],
    };

    const putA = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://linux-lab.example",
          "Sec-Fetch-Site": "same-origin",
        },
        body: JSON.stringify(payloadA),
      }),
      deps,
    );
    assert.equal(putA.status, 200);

    activeUser = { userId: "user-b" };
    const getB = await handleGetNotebook(deps);
    assert.equal(getB.status, 200);
    assert.deepEqual(await getB.json(), {
      data: { cards: [], sources: [], history: [] },
    });

    // Ensure user-b cannot inject owner/userId to overwrite user-a
    const spoofedPut = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://linux-lab.example",
        },
        body: JSON.stringify({
          owner: "user-a",
          cards: [],
          sources: [],
          history: [],
        }),
      }),
      deps,
    );
    assert.equal(spoofedPut.status, 400);
    assert.ok(store.records.get("user-a")?.includes("User A Notes"));
  });

  it("enforces CSRF origin, JSON content-type, payload size, and prototype pollution guards", async () => {
    const store = createMemoryStore();
    const deps = { getUser: async () => ({ userId: "user-a" }), store };

    const csrfRes = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ cards: [], sources: [], history: [] }),
      }),
      deps,
    );
    assert.equal(csrfRes.status, 403);

    const wrongTypeRes = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "text/plain",
          Origin: "https://linux-lab.example",
        },
        body: JSON.stringify({ cards: [], sources: [], history: [] }),
      }),
      deps,
    );
    assert.equal(wrongTypeRes.status, 415);

    const oversizedHeaderRes = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": "5000000",
          Origin: "https://linux-lab.example",
        },
        body: JSON.stringify({ cards: [], sources: [], history: [] }),
      }),
      deps,
    );
    assert.equal(oversizedHeaderRes.status, 413);

    const protoRes = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://linux-lab.example",
        },
        body: '{"__proto__":{"admin":true},"cards":[],"sources":[],"history":[]}',
      }),
      deps,
    );
    assert.equal(protoRes.status, 400);
  });

  it("returns generic 500 responses without leaking internal database errors", async () => {
    const failingStore: NotebookStore = {
      async getContent() {
        throw new Error("D1_ERROR: SQLITE_CORRUPT internal table path /secret");
      },
      async upsertContent() {
        throw new Error("D1_ERROR: constraint failed secret_token=abc");
      },
    };
    const deps = { getUser: async () => ({ userId: "user-a" }), store: failingStore };

    const getRes = await handleGetNotebook(deps);
    assert.equal(getRes.status, 500);
    const getBody = (await getRes.json()) as { error: string };
    assert.equal(getBody.error, "Failed to load notebook");
    assert.equal(JSON.stringify(getBody).includes("SQLITE"), false);

    const putRes = await handlePutNotebook(
      new Request("https://linux-lab.example/api/notebook", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://linux-lab.example",
        },
        body: JSON.stringify({ cards: [], sources: [], history: [] }),
      }),
      deps,
    );
    assert.equal(putRes.status, 500);
    const putBody = (await putRes.json()) as { error: string };
    assert.equal(putBody.error, "Failed to save notebook");
    assert.equal(JSON.stringify(putBody).includes("secret_token"), false);
  });
});
