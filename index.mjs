/**
 * dsh-mutation-probe — Host Entry (Cordis plugin).
 * Surgical zero-LLM mutation testing & AI hollow-test verifier for DeepSeek Harness.
 */
import { ownerAdmission, sendJson } from "./server/auth.mjs";
import { createMutationProbeService } from "./server/service.mjs";

export const name = "dsh-mutation-probe";

const API_PREFIX = "/dsh-mutation-probe/api";

export function apply(ctx) {
  const service = createMutationProbeService({ ctx });

  // Passively track edited production source files in the current session
  ctx.on?.("fs/write-intent", (payload) => {
    try {
      const p = payload?.path || payload?.filePath || payload?.target;
      if (p) service.observeFileTouch(p);
    } catch {
      /* never disrupt fs pipeline */
    }
  });

  ctx.on?.("tools/post-execute", (payload) => {
    try {
      const args = payload?.args || payload?.input || {};
      const candidate = args.path || args.filePath || args.file_path || args.target_file;
      if (candidate) service.observeFileTouch(candidate);
    } catch {
      /* never disrupt tool loop */
    }
  });

  ctx.inject?.(["tools"], (toolCtx) => {
    const tools = toolCtx?.tools;
    if (!tools?.register) return;

    tools.register({
      name: "mutation_probe_scan",
      description: "Dry-run preview of deterministic single-point code mutants on edited or specified JS/TS/Python production files without executing tests.",
      parameters: {
        type: "object",
        properties: {
          files: {
            type: "array",
            items: { type: "string" },
            description: "Optional list of source file paths to scan for candidate mutants.",
          },
          maxMutants: {
            type: "integer",
            description: "Maximum candidate mutants to return (1-64, default 16).",
          },
        },
      },
      output: {
        schema: { type: "string" },
        render: (_args, value) => [{ type: "text", text: String(value) }],
      },
      async execute(args = {}) {
        return JSON.stringify(service.scanPreview(args), null, 2);
      },
    });

    tools.register({
      name: "mutation_probe_run",
      description: "Run surgical mutation testing against edited or specified production files using a crash-safe restore journal, returning the Mutation Kill Score and surviving hollow-test blind spots.",
      parameters: {
        type: "object",
        properties: {
          testCommand: {
            type: "string",
            description: "Shell test command to execute per mutant (e.g. 'npm test' or 'pytest -q').",
          },
          files: {
            type: "array",
            items: { type: "string" },
            description: "Optional explicit source file paths to mutate.",
          },
          maxMutants: {
            type: "integer",
            description: "Maximum mutants to test (1-64, default 16).",
          },
        },
      },
      output: {
        schema: { type: "string" },
        render: (_args, value) => [{ type: "text", text: String(value) }],
      },
      async execute(args = {}) {
        const res = await service.runProbe(args);
        return JSON.stringify(res, null, 2);
      },
    });
  });

  ctx.inject?.(["connection", "webServer"], (webCtx) => {
    const registerFn = () =>
      webCtx.webServer.register({
        kind: "prefix",
        path: API_PREFIX,
        auth: "required",
        handler: async (req, res, peer) => {
          const admission = ownerAdmission(webCtx.connection, req, peer);
          if (!admission.ok) {
            sendJson(res, admission.status, { ok: false, error: "unauthorized" });
            return;
          }
          let url;
          try {
            url = new URL(req.url || "/", "http://localhost");
          } catch {
            sendJson(res, 400, { ok: false, error: "invalid-url" });
            return;
          }
          const route = url.pathname.slice(API_PREFIX.length) || "/";
          try {
            await service.handleHttp(req, res, { route, url, method: req.method || "GET" });
          } catch (error) {
            ctx.logger?.warn?.(`[dsh-mutation-probe] API error: ${String(error?.message || error)}`);
            sendJson(res, 500, { ok: false, error: "internal", message: String(error?.message || error) });
          }
        },
      });
    if (typeof webCtx.effect === "function") {
      webCtx.effect(registerFn, "dsh-mutation-probe: API routes");
    } else {
      registerFn();
    }
  });
}

export default { name, apply };
