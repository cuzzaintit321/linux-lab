import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const tscBin = path.join(projectRoot, "node_modules", "typescript", "bin", "tsc");
const tempOutDir = mkdtempSync(path.join(os.tmpdir(), "linux-lab-tests-"));

function collectTestFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const fullPath = path.join(directory, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectTestFiles(fullPath));
    } else if (entry.endsWith(".test.js")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

try {
  const compileResult = spawnSync(
    process.execPath,
    [tscBin, "-p", "tsconfig.test.json", "--outDir", tempOutDir],
    { cwd: projectRoot, stdio: "inherit" },
  );
  if (compileResult.status !== 0) {
    process.exit(compileResult.status ?? 1);
  }

  const testFiles = collectTestFiles(path.join(tempOutDir, "tests"));
  if (testFiles.length === 0) {
    console.error("No compiled test files found.");
    process.exit(1);
  }

  const existingNodePath = process.env.NODE_PATH
    ? `${path.delimiter}${process.env.NODE_PATH}`
    : "";
  const testResult = spawnSync(
    process.execPath,
    ["--test", ...testFiles],
    {
      cwd: projectRoot,
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_PATH: `${path.join(projectRoot, "node_modules")}${existingNodePath}`,
      },
    },
  );
  process.exitCode = testResult.status ?? 1;
} finally {
  rmSync(tempOutDir, { recursive: true, force: true });
}
