import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { ownerAdmission } from "../server/auth.mjs";
import { generateMutantsForContent, isEligibleSourceFile, maskStringsAndComments } from "../server/mutator.mjs";
import { executeMutationProbe, recoverPendingJournal } from "../server/runner.mjs";

test("isEligibleSourceFile excludes test files and node_modules", () => {
  assert.equal(isEligibleSourceFile("src/pricing.mjs"), true);
  assert.equal(isEligibleSourceFile("core/risk_engine.py"), true);
  assert.equal(isEligibleSourceFile("tests/pricing.test.mjs"), false);
  assert.equal(isEligibleSourceFile("core/test_risk.py"), false);
  assert.equal(isEligibleSourceFile("node_modules/pkg/index.js"), false);
});

test("maskStringsAndComments protects string literals and inline comments from mutation", () => {
  const line = `const label = "a === b >= c"; // x === y`;
  const masked = maskStringsAndComments(line, false);
  assert.equal(masked.length, line.length);
  assert.equal(masked.includes("==="), false);

  const mutants = generateMutantsForContent({
    filePath: "src/sample.mjs",
    content: `${line}\nif (score >= 80 && active === true) {\n  return count + 1;\n}\n`,
  });
  assert.ok(mutants.length >= 2);
  assert.ok(mutants.every((m) => m.line >= 2));
});

test("generateMutantsForContent supports Python operators and guard clauses", () => {
  const pyCode = [
    "# comment a == b",
    "def allow_access(role, quota):",
    "    if quota <= 0: return False",
    "    return role == 'admin' and True",
  ].join("\n");
  const mutants = generateMutantsForContent({ filePath: "app/policy.py", content: pyCode });
  assert.ok(mutants.some((m) => m.operator === "guard"));
  assert.ok(mutants.some((m) => m.operator === "equality"));
  assert.ok(mutants.some((m) => m.operator === "logical"));
});

test("executeMutationProbe exposes hollow test blind spots and restores original bytes identically", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-mp-test-"));
  const storageDir = path.join(tmpDir, ".store");
  fs.mkdirSync(storageDir, { recursive: true });

  const srcFile = path.join(tmpDir, "authGate.mjs");
  const originalSource = [
    "export function canWithdraw(balance, amount, isFrozen) {",
    "  if (isFrozen === true) return false;",
    "  return balance >= amount;",
    "}",
    "",
  ].join("\n");
  fs.writeFileSync(srcFile, originalSource, "utf8");

  // Hollow test: only asserts return type is boolean, completely misses logic inversions!
  const hollowTestFile = path.join(tmpDir, "check.mjs");
  fs.writeFileSync(
    hollowTestFile,
    [
      'import assert from "node:assert/strict";',
      'import { canWithdraw } from "./authGate.mjs";',
      'assert.equal(typeof canWithdraw(100, 50, false), "boolean");',
    ].join("\n"),
    "utf8"
  );

  const hollowReport = await executeMutationProbe({
    cwd: tmpDir,
    files: [srcFile],
    testCommand: `node "${hollowTestFile}"`,
    storageDir,
  });

  assert.equal(hollowReport.ok, true);
  assert.ok(hollowReport.survivedCount >= 2, "Hollow test should leave surviving mutants");
  assert.equal(hollowReport.killScorePct < 100, true);
  assert.equal(fs.readFileSync(srcFile, "utf8"), originalSource, "Source file must be byte-for-byte restored");

  // Now upgrade to a thorough test suite that kills every mutant
  fs.writeFileSync(
    hollowTestFile,
    [
      'import assert from "node:assert/strict";',
      'import { canWithdraw } from "./authGate.mjs";',
      "assert.equal(canWithdraw(100, 50, false), true);",
      "assert.equal(canWithdraw(50, 50, false), true);",
      "assert.equal(canWithdraw(49, 50, false), false);",
      "assert.equal(canWithdraw(100, 50, true), false);",
    ].join("\n"),
    "utf8"
  );

  const strongReport = await executeMutationProbe({
    cwd: tmpDir,
    files: [srcFile],
    testCommand: `node "${hollowTestFile}"`,
    storageDir,
  });

  assert.equal(strongReport.ok, true);
  assert.equal(strongReport.survivedCount, 0);
  assert.equal(strongReport.killScorePct, 100);
  assert.equal(fs.readFileSync(srcFile, "utf8"), originalSource);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("recoverPendingJournal restores interrupted mutation crash state", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-mp-journal-"));
  const target = path.join(tmpDir, "calc.mjs");
  const orig = Buffer.from("export const add = (a, b) => a + 1;\n", "utf8");
  fs.writeFileSync(target, "export const add = (a, b) => a - 1;\n", "utf8");
  fs.writeFileSync(
    path.join(tmpDir, "active-journal.json"),
    JSON.stringify({
      filePath: target,
      sha256: "mismatch-triggers-restore",
      originalBase64: orig.toString("base64"),
    }),
    "utf8"
  );

  const rec = recoverPendingJournal(tmpDir);
  assert.equal(rec.recovered, true);
  assert.equal(fs.readFileSync(target, "utf8"), orig.toString("utf8"));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("ownerAdmission rejects non-owner peers", () => {
  assert.equal(ownerAdmission(null, {}, { principal: { kind: "guest" } }).ok, false);
  assert.equal(ownerAdmission(null, {}, { principal: { kind: "owner" } }).ok, true);
});
