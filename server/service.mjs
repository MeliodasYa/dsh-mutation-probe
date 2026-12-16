/**
 * Stateful service layer for dsh-mutation-probe.
 */
import fs from "node:fs";
import path from "node:path";
import { readJsonBody, sendJson } from "./auth.mjs";
import { isEligibleSourceFile } from "./mutator.mjs";
import {
  executeMutationProbe,
  getDefaultStorageDir,
  inferDefaultTestCommand,
  recoverPendingJournal,
  scanCandidateMutants,
} from "./runner.mjs";

const ALL_OPERATORS = ["equality", "boundary", "logical", "boolean", "arithmetic", "guard"];

export function createMutationProbeService({ storageDir = getDefaultStorageDir(), defaultCwd = process.cwd() } = {}) {
  recoverPendingJournal(storageDir);

  const configPath = path.join(storageDir, "config.json");
  const historyPath = path.join(storageDir, "last-report.json");
  const touchedFiles = new Set();
  let running = false;

  function loadConfig() {
    try {
      if (fs.existsSync(configPath)) {
        const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
        return {
          testCommand: typeof raw.testCommand === "string" ? raw.testCommand : "",
          maxMutants: Number(raw.maxMutants) > 0 ? Math.min(64, Number(raw.maxMutants)) : 16,
          diffOnly: Boolean(raw.diffOnly),
          enabledOperators: Array.isArray(raw.enabledOperators) && raw.enabledOperators.length
            ? raw.enabledOperators.filter((o) => ALL_OPERATORS.includes(o))
            : ALL_OPERATORS,
        };
      }
    } catch {
      /* ignore */
    }
    return {
      testCommand: "",
      maxMutants: 16,
      diffOnly: false,
      enabledOperators: ALL_OPERATORS,
    };
  }

  function saveConfig(patch) {
    const cur = loadConfig();
    const next = {
      testCommand: typeof patch.testCommand === "string" ? patch.testCommand.trim() : cur.testCommand,
      maxMutants: Number(patch.maxMutants) > 0 ? Math.min(64, Number(patch.maxMutants)) : cur.maxMutants,
      diffOnly: typeof patch.diffOnly === "boolean" ? patch.diffOnly : cur.diffOnly,
      enabledOperators: Array.isArray(patch.enabledOperators) && patch.enabledOperators.length
        ? patch.enabledOperators.filter((o) => ALL_OPERATORS.includes(o))
        : cur.enabledOperators,
    };
    fs.writeFileSync(configPath, JSON.stringify(next, null, 2), "utf8");
    return next;
  }

  function loadLastReport() {
    try {
      if (fs.existsSync(historyPath)) {
        return JSON.parse(fs.readFileSync(historyPath, "utf8"));
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  function observeFileTouch(candidatePath) {
    if (!candidatePath || typeof candidatePath !== "string") return;
    const resolved = path.resolve(defaultCwd, candidatePath);
    if (isEligibleSourceFile(resolved) && fs.existsSync(resolved)) {
      touchedFiles.add(resolved);
    }
  }

  function getState() {
    const config = loadConfig();
    const lastReport = loadLastReport();
    return {
      ok: true,
      running,
      cwd: defaultCwd,
      inferredTestCommand: config.testCommand || inferDefaultTestCommand(defaultCwd),
      config,
      touchedFiles: [...touchedFiles].map((f) => path.relative(defaultCwd, f).replace(/\\/g, "/")),
      lastReport,
    };
  }

  async function runProbe(overrides = {}) {
    if (running) {
      return { ok: false, error: "already_running", message: "A mutation probe run is already in progress." };
    }
    running = true;
    try {
      const cfg = loadConfig();
      const targetCwd = overrides.cwd ? path.resolve(defaultCwd, overrides.cwd) : defaultCwd;
      const explicitFiles = Array.isArray(overrides.files) && overrides.files.length > 0
        ? overrides.files
        : [...touchedFiles];
      const report = await executeMutationProbe({
        cwd: targetCwd,
        files: explicitFiles,
        testCommand: overrides.testCommand || cfg.testCommand || inferDefaultTestCommand(targetCwd),
        diffOnly: typeof overrides.diffOnly === "boolean" ? overrides.diffOnly : cfg.diffOnly,
        enabledOperators: cfg.enabledOperators,
        maxMutants: Number(overrides.maxMutants) > 0 ? Math.min(64, Number(overrides.maxMutants)) : cfg.maxMutants,
        storageDir,
      });
      if (report.ok) {
        fs.writeFileSync(historyPath, JSON.stringify(report, null, 2), "utf8");
      }
      return report;
    } finally {
      running = false;
    }
  }

  function scanPreview(overrides = {}) {
    const cfg = loadConfig();
    const targetCwd = overrides.cwd ? path.resolve(defaultCwd, overrides.cwd) : defaultCwd;
    const explicitFiles = Array.isArray(overrides.files) && overrides.files.length > 0
      ? overrides.files
      : [...touchedFiles];
    const candidates = scanCandidateMutants({
      cwd: targetCwd,
      files: explicitFiles,
      diffOnly: typeof overrides.diffOnly === "boolean" ? overrides.diffOnly : cfg.diffOnly,
      enabledOperators: cfg.enabledOperators,
      maxMutants: Number(overrides.maxMutants) > 0 ? Math.min(64, Number(overrides.maxMutants)) : cfg.maxMutants,
    }).map(({ mutatedContent, ...rest }) => rest);
    return { ok: true, count: candidates.length, candidates };
  }

  async function handleHttp(req, res, { route, method }) {
    if (route === "/state" && method === "GET") {
      sendJson(res, 200, getState());
      return;
    }
    if (route === "/scan" && method === "POST") {
      const body = await readJsonBody(req);
      sendJson(res, 200, scanPreview(body));
      return;
    }
    if (route === "/run" && method === "POST") {
      const body = await readJsonBody(req);
      const report = await runProbe(body);
      sendJson(res, report.ok ? 200 : 400, report);
      return;
    }
    if (route === "/config" && method === "POST") {
      const body = await readJsonBody(req);
      const config = saveConfig(body);
      sendJson(res, 200, { ok: true, config });
      return;
    }
    if (route === "/recover" && method === "POST") {
      sendJson(res, 200, { ok: true, ...recoverPendingJournal(storageDir) });
      return;
    }
    sendJson(res, 404, { ok: false, error: "not_found" });
  }

  return {
    observeFileTouch,
    getState,
    scanPreview,
    runProbe,
    saveConfig,
    handleHttp,
  };
}
