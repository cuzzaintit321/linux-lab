import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mts|mjs)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

describe("UI DOM injection hygiene", () => {
  it("contains zero innerHTML or dangerouslySetInnerHTML sinks in app/ and components/", () => {
    const root = process.cwd();
    const files = [
      ...walkFiles(path.join(root, "app")),
      ...walkFiles(path.join(root, "components")),
    ];

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      assert.equal(
        content.includes("dangerouslySetInnerHTML"),
        false,
        `Found dangerouslySetInnerHTML in ${file}`,
      );
      assert.equal(
        /\.innerHTML\b/.test(content),
        false,
        `Found .innerHTML assignment/access in ${file}`,
      );
    }
  });
});
