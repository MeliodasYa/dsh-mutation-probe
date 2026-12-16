/**
 * Crash-safe mutation test runner with atomic byte-exact journal recovery.
 */
import crypto from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateMutantsForContent, isEligibleSourceFile } from "./mutator.mjs";

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function getDefaultStorageDir() {
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  const dir = path.join(dshHome, "dsh-mutation-probe");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function recoverPendingJournal(storageDir = getDefaultStorageDir()) {
  const journalPath = path.join(storageDir, "active-journal.json");
  if (!fs.existsSync(journalPath)) return { recovered: false };
  try {
    const entry = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    if (entry?.filePath && entry?.originalBase64 && fs.existsSync(entry.filePath)) {
      const origBuf = Buffer.from(entry.originalBase64, "base64");
      const curBuf = fs.readFileSync(entry.filePath);
      if (sha256Hex(curBuf) !== entry.sha256) {
        fs.writeFileSync(entry.filePath, origBuf);
      }
    }
    fs.unlinkSync(journalPath);
    return { recovered: true, filePath: entry?.filePath || null };
  } catch (error) {
    return { recovered: false, error: String(error?.message || error) };
  }
}

export function runShellCommand(command, { cwd, timeoutMs = 15000 } = {}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const child = spawn(command, {
      cwd: cwd || process.cwd(),
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: { ...process.env, CI: "1", FORCE_COLOR: "0", NO_COLOR: "1" },
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (process.platform === "win32" && child.pid) {
          spawn("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore", windowsHide: true });
        } else {
          child.kill("SIGKILL");
        }
      } catch {
        /* ignore */
      }
    }, timeoutMs);

    child.stdout?.on("data", (d) => {
      if (stdout.length < 16384) stdout += d.toString("utf8");
    });
    child.stderr?.on("data", (d) => {
      if (stderr.length < 16384) stderr += d.toString("utf8");
    });

    const finish = (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: timedOut ? -1 : (code ?? 1),
        timedOut,
        durationMs: Date.now() - startedAt,
        excerpt: `${stdout}\n${stderr}`.trim().slice(-600),
      });
    };

    child.on("close", finish);
    child.on("error", () => finish(1));
  });
}

/**
 * Extracts modified file paths and 1-based changed line numbers from `git diff -U0 HEAD`.
 */
export function detectGitModifiedLines(cwd) {
  const fileLineMap = new Map();
  try {
    const out = execFileSync("git", ["diff", "-U0", "HEAD"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 4000,
    });
    let currentFile = null;
    for (const line of out.split(/\r?\n/)) {
      if (line.startsWith("+++ b/")) {
        const rel = line.slice(6).trim();
        currentFile = path.resolve(cwd, rel);
        if (!fileLineMap.has(currentFile)) fileLineMap.set(currentFile, new Set());
      } else if (currentFile && line.startsWith("@@")) {
        const m = /\+(\d+)(?:,(\d+))?/.exec(line);
        if (m) {
          const start = Number(m[1]);
          const count = m[2] !== undefined ? Number(m[2]) : 1;
          const set = fileLineMap.get(currentFile);
          for (let k = 0; k < count; k += 1) {
            set.add(start + k);
          }
        }
      }
    }
  } catch {
    /* not a git repo or git unavailable */
  }
  return fileLineMap;
}

export function inferDefaultTestCommand(cwd) {
  try {
    const pkgPath = path.join(cwd, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (pkg.scripts?.test && !pkg.scripts.test.includes("no test specified")) {
        return "npm test";
      }
    }
    if (fs.existsSync(path.join(cwd, "pytest.ini")) || fs.existsSync(path.join(cwd, "pyproject.toml"))) {
      return "pytest -q";
    }
  } catch {
    /* ignore */
  }
  return "npm test";
}

export function scanCandidateMutants({
  cwd = process.cwd(),
  files = [],
  diffOnly = false,
  enabledOperators,
  maxMutants = 16,
} = {}) {
  const gitMap = detectGitModifiedLines(cwd);
  let targetFiles = files.map((f) => path.resolve(cwd, f)).filter((f) => fs.existsSync(f) && isEligibleSourceFile(f));

  if (targetFiles.length === 0 && gitMap.size > 0) {
    targetFiles = [...gitMap.keys()].filter((f) => fs.existsSync(f) && isEligibleSourceFile(f));
  }

  if (targetFiles.length === 0) {
    // Fallback shallow scan up to 2 levels for small workspaces
    const walk = (dir, depth = 0) => {
      if (depth > 2 || targetFiles.length >= 12) return;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (e.name.startsWith(".") || e.name === "node_modules" || e.name === "dist" || e.name === "coverage") continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full, depth + 1);
        else if (isEligibleSourceFile(full)) targetFiles.push(full);
      }
    };
    walk(cwd, 0);
  }

  const all = [];
  for (const filePath of targetFiles) {
    if (all.length >= maxMutants) break;
    const content = fs.readFileSync(filePath, "utf8");
    const allowedLines = diffOnly && gitMap.has(filePath) && gitMap.get(filePath).size > 0 ? gitMap.get(filePath) : null;
    const generated = generateMutantsForContent({
      filePath,
      content,
      allowedLines,
      enabledOperators,
      maxPerFile: maxMutants - all.length,
    });
    for (const m of generated) {
      all.push({
        ...m,
        relativePath: path.relative(cwd, filePath).replace(/\\/g, "/"),
      });
    }
  }
  return all.slice(0, maxMutants);
}

export function buildHardeningPrompt(report) {
  const survivors = (report?.results || []).filter((r) => r.status === "survived");
  if (survivors.length === 0) {
    return "All tested code mutants were killed by the test suite (100% Mutation Kill Score).";
  }
  const lines = [
    `Mutation Probe detected ${survivors.length} surviving code mutant(s) (Mutation Kill Score: ${report.killScorePct}%).`,
    `The test command \`${report.testCommand}\` STILL PASSED (exit code 0) when the following production logic was broken, exposing hollow/missing assertions:`,
    "",
  ];
  survivors.forEach((s, i) => {
    lines.push(`${i + 1}. \`${s.relativePath}:${s.line}\` [${s.operator}: ${s.label}]`);
    lines.push(`   - Original: \`${s.originalLine}\``);
    lines.push(`   - Mutated (still passed!): \`${s.mutatedLine}\``);
  });
  lines.push("");
  lines.push("Please strengthen the unit tests with concrete assertions that fail when each of these mutations is introduced, without weakening production logic.");
  return lines.join("\n");
}

export async function executeMutationProbe({
  cwd = process.cwd(),
  files = [],
  testCommand = "",
  diffOnly = false,
  enabledOperators,
  maxMutants = 16,
  timeoutMs = 15000,
  storageDir = getDefaultStorageDir(),
} = {}) {
  recoverPendingJournal(storageDir);
  const cmd = (testCommand || inferDefaultTestCommand(cwd)).trim();
  const startedAt = new Date().toISOString();

  // 1. Verify baseline passes before mutating anything
  const baseline = await runShellCommand(cmd, { cwd, timeoutMs });
  if (baseline.exitCode !== 0) {
    return {
      ok: false,
      error: "baseline_failed",
      message: `Baseline test command failed (exit ${baseline.exitCode}) before any mutation. Fix failing tests first.`,
      testCommand: cmd,
      baseline,
      startedAt,
    };
  }

  const candidates = scanCandidateMutants({
    cwd,
    files,
    diffOnly,
    enabledOperators,
    maxMutants,
  });

  if (candidates.length === 0) {
    return {
      ok: true,
      startedAt,
      finishedAt: new Date().toISOString(),
      testCommand: cmd,
      baselineDurationMs: baseline.durationMs,
      totalMutants: 0,
      killedCount: 0,
      survivedCount: 0,
      timeoutCount: 0,
      killScorePct: 100,
      results: [],
      hardeningPrompt: "No eligible production code mutants found in target scope.",
    };
  }

  const journalPath = path.join(storageDir, "active-journal.json");
  const perMutantTimeout = Math.min(timeoutMs, Math.max(3000, baseline.durationMs * 4 + 1500));
  const results = [];

  for (const mutant of candidates) {
    const origBuf = fs.readFileSync(mutant.filePath);
    const origHash = sha256Hex(origBuf);

    fs.writeFileSync(
      journalPath,
      JSON.stringify({
        filePath: mutant.filePath,
        sha256: origHash,
        originalBase64: origBuf.toString("base64"),
        startedAt: Date.now(),
      }),
      "utf8"
    );

    let runRes;
    try {
      fs.writeFileSync(mutant.filePath, mutant.mutatedContent, "utf8");
      runRes = await runShellCommand(cmd, { cwd, timeoutMs: perMutantTimeout });
    } finally {
      fs.writeFileSync(mutant.filePath, origBuf);
      try {
        fs.unlinkSync(journalPath);
      } catch {
        /* ignore */
      }
    }

    const status = runRes.timedOut ? "timeout" : runRes.exitCode === 0 ? "survived" : "killed";
    results.push({
      id: mutant.id,
      relativePath: mutant.relativePath,
      line: mutant.line,
      operator: mutant.operator,
      label: mutant.label,
      originalLine: mutant.originalLine,
      mutatedLine: mutant.mutatedLine,
      diff: mutant.diff,
      status,
      durationMs: runRes.durationMs,
    });
  }

  const killedCount = results.filter((r) => r.status === "killed").length;
  const timeoutCount = results.filter((r) => r.status === "timeout").length;
  const survivedCount = results.filter((r) => r.status === "survived").length;
  const totalMutants = results.length;
  const killScorePct = totalMutants > 0 ? Math.round(((killedCount + timeoutCount) / totalMutants) * 100) : 100;

  const report = {
    ok: true,
    startedAt,
    finishedAt: new Date().toISOString(),
    cwd,
    testCommand: cmd,
    baselineDurationMs: baseline.durationMs,
    totalMutants,
    killedCount,
    timeoutCount,
    survivedCount,
    killScorePct,
    results,
  };
  report.hardeningPrompt = buildHardeningPrompt(report);
  return report;
}
