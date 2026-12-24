import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_NOTEBOOK,
  hasDangerousKeys,
  parseNotebookJson,
} from "../lib/notebook-schema";

describe("parseNotebookJson", () => {
  it("accepts valid notebooks and backup payloads with safe source URLs", () => {
    const valid = JSON.stringify({
      version: 1,
      cards: [
        {
          id: "card-1",
          question: "What does ps aux do?",
          answer: "Lists running processes.",
          excerpt: "ps aux lists running processes.",
          source: "src-1",
          tag: "Processes",
          status: "approved",
          seen: 3,
          known: 2,
        },
      ],
      sources: [
        {
          id: "src-1",
          name: "Process notes",
          text: "ps aux lists running processes.",
          url: "https://man7.org/linux/man-pages/man1/ps.1.html",
        },
      ],
      history: [
        {
          date: "2026-12-24T00:00:00.000Z",
          known: true,
          card: "card-1",
        },
      ],
    });

    const backupResult = parseNotebookJson(valid, { allowVersion: true });
    assert.equal(backupResult.ok, true);
    if (backupResult.ok) {
      assert.equal(backupResult.data.cards.length, 1);
      assert.equal(
        backupResult.data.sources[0]?.url,
        "https://man7.org/linux/man-pages/man1/ps.1.html",
      );
      assert.equal("version" in backupResult.data, false);
    }

    const apiResult = parseNotebookJson(valid, { allowVersion: false });
    assert.equal(apiResult.ok, false);
  });

  it("blocks prototype pollution keys at any nesting depth", () => {
    const pollutionPayloads = [
      '{"__proto__":{"polluted":true},"cards":[],"sources":[],"history":[]}',
      '{"cards":[{"id":"c1","question":"q","answer":"a","excerpt":"e","source":"s1","tag":"t","status":"pending","seen":0,"known":0,"__proto__":{"admin":true}}],"sources":[],"history":[]}',
      '{"cards":[],"sources":[{"id":"s1","name":"n","text":"txt","constructor":{"prototype":{"admin":true}}}],"history":[]}',
    ];

    for (const payload of pollutionPayloads) {
      const parsed = JSON.parse(payload) as unknown;
      assert.equal(hasDangerousKeys(parsed), true);
      const res = parseNotebookJson(payload, { allowVersion: true });
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.status, 400);
    }

    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(({} as Record<string, unknown>).admin, undefined);
  });

  it("rejects invalid card statistics, statuses, unknown fields, and unsafe URLs", () => {
    const invalidCases = [
      // known > seen
      JSON.stringify({
        cards: [
          {
            id: "c1",
            question: "q",
            answer: "a",
            excerpt: "e",
            source: "s1",
            tag: "t",
            status: "approved",
            seen: 1,
            known: 2,
          },
        ],
        sources: [],
        history: [],
      }),
      // invalid status
      JSON.stringify({
        cards: [
          {
            id: "c1",
            question: "q",
            answer: "a",
            excerpt: "e",
            source: "s1",
            tag: "t",
            status: "admin",
            seen: 0,
            known: 0,
          },
        ],
        sources: [],
        history: [],
      }),
      // javascript URL in source
      JSON.stringify({
        cards: [],
        sources: [
          {
            id: "s1",
            name: "XSS",
            text: "Test",
            url: "javascript:alert(1)",
          },
        ],
        history: [],
      }),
      // client trying to inject owner
      JSON.stringify({
        owner: "victim-user",
        ...EMPTY_NOTEBOOK,
      }),
    ];

    for (const raw of invalidCases) {
      const result = parseNotebookJson(raw, { allowVersion: true });
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.status, 400);
    }
  });

  it("enforces byte limits and rejects malformed JSON", () => {
    const oversized = parseNotebookJson(JSON.stringify(EMPTY_NOTEBOOK), {
      maxBytes: 10,
    });
    assert.equal(oversized.ok, false);
    if (!oversized.ok) assert.equal(oversized.status, 413);

    const malformed = parseNotebookJson("{not-json");
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.status, 400);
  });
});
