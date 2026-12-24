import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEMO_NOTES,
  MAX_DRAFTS_PER_SOURCE,
  extractDraftCards,
  filterApprovedCards,
  getInitials,
  isValidExternalUrl,
  sanitizeExternalUrl,
  type Card,
} from "../lib/notebook-utils";

describe("sanitizeExternalUrl", () => {
  it("accepts valid http and https URLs", () => {
    assert.equal(
      sanitizeExternalUrl("https://man7.org/linux/man-pages/man1/chmod.1.html"),
      "https://man7.org/linux/man-pages/man1/chmod.1.html",
    );
    assert.equal(
      sanitizeExternalUrl("  http://localhost:8080/docs?topic=ssh#keys  "),
      "http://localhost:8080/docs?topic=ssh#keys",
    );
    assert.equal(isValidExternalUrl("https://kernel.org/"), true);
  });

  it("blocks javascript:, data:, vbscript:, file:, and credentialed URLs", () => {
    const unsafeInputs = [
      "",
      "   ",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "blob:https://example.com/123",
      "//evil.example/payload",
      "https://user:pass@example.com/secret",
      "https://example.com/\nfoo",
      `https://example.com/${"a".repeat(2100)}`,
    ];

    for (const candidate of unsafeInputs) {
      assert.equal(
        sanitizeExternalUrl(candidate),
        null,
        `Expected unsafe URL to be rejected: ${candidate}`,
      );
      assert.equal(isValidExternalUrl(candidate), false);
    }
  });
});

describe("extractDraftCards", () => {
  it("generates pending source-linked drafts from DEMO_NOTES", () => {
    const cards = extractDraftCards({
      id: "src-demo",
      name: "Demo",
      text: DEMO_NOTES,
    });

    assert.equal(cards.length, 12);
    assert.equal(cards[0]?.status, "pending");
    assert.equal(cards[0]?.source, "src-demo");
    assert.equal(cards[0]?.seen, 0);
    assert.equal(cards[0]?.known, 0);
    assert.equal(
      cards[0]?.question,
      "What does SSH do?",
    );
    assert.equal(
      cards[9]?.question,
      "What is A Docker image?",
    );
  });

  it("filters short fragments and caps drafts at MAX_DRAFTS_PER_SOURCE", () => {
    const longText = [
      "Too short.",
      ...Array.from(
        { length: MAX_DRAFTS_PER_SOURCE + 25 },
        (_, i) => `Command ${i + 1} shows diagnostic information for node ${i + 1}.`,
      ),
    ].join("\n");

    const cards = extractDraftCards({
      id: "src-1",
      name: "Long notes",
      text: longText,
    });

    assert.equal(cards.length, MAX_DRAFTS_PER_SOURCE);
  });
});

describe("filterApprovedCards", () => {
  const sampleCards: Card[] = [
    {
      id: "1",
      question: "What does chmod do?",
      answer: "Changes file permissions.",
      excerpt: "The chmod command changes file permissions.",
      source: "s1",
      tag: "Permissions",
      status: "approved",
      seen: 2,
      known: 2,
    },
    {
      id: "2",
      question: "What does df -h do?",
      answer: "Displays disk usage.",
      excerpt: "df -h displays filesystem disk space usage.",
      source: "s1",
      tag: "Storage",
      status: "pending",
      seen: 0,
      known: 0,
    },
  ];

  it("returns only approved cards matching tag and query", () => {
    assert.equal(filterApprovedCards(sampleCards, "", "All topics").length, 1);
    assert.equal(filterApprovedCards(sampleCards, "chmod", "Permissions").length, 1);
    assert.equal(filterApprovedCards(sampleCards, "df -h", "All topics").length, 0);
    assert.equal(filterApprovedCards(sampleCards, "", "Storage").length, 0);
  });
});

describe("getInitials", () => {
  it("computes initials cleanly from names and emails", () => {
    assert.equal(getInitials("Jason Edwards"), "JE");
    assert.equal(getInitials("seedy@sites.test"), "SS");
    assert.equal(getInitials("linux"), "LI");
    assert.equal(getInitials("   "), "LL");
  });
});
