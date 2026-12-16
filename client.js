/**
 * dsh-mutation-probe — Browser UI (Apple HIG Surgical Mutation Workbench, zero external deps).
 */
window.__ModuleLoader__.load({
  id: "dsh-mutation-probe",
  factory: (require) => {
    const React = require("react");
    const { useState, useEffect, useCallback } = React;
    const h = React.createElement;

    const PANEL_ID = "dsh-mutation-probe-panel";
    const SIDE_ID = "dsh-mutation-probe-side";
    const API_BASE = "/dsh-mutation-probe/api";
    const STYLE_ID = "dsh-mutation-probe-style";

    const I18N = {
      en: {
        title: "Mutation Probe",
        subtitle: "Surgical Zero-LLM Mutation Testing & AI Hollow-Test Verifier",
        probe: "Probe Run",
        survivors: "Survivors",
        settings: "Settings",
        killScore: "Mutation Kill Score",
        killed: "Killed",
        survived: "Survived (Blind Spots)",
        baseline: "Baseline Speed",
        runNow: "Run Mutation Probe",
        running: "Probing Mutants...",
        previewBtn: "Dry-Run Scan",
        copyFix: "Copy Hardening Prompt",
        copied: "Copied",
        testCmd: "Test Command",
        maxMutants: "Max Mutants per Run",
        diffOnly: "Restrict to Git Modified Lines Only",
        save: "Save Settings",
        saved: "Saved",
        noReport: "Run a probe to verify whether your unit tests genuinely fail when production logic is mutated.",
        allKilled: "Zero surviving mutants — every tested logic branch is genuinely guarded by assertions.",
        operators: "Active Mutation Operators",
      },
      zh: {
        title: "Mutation Probe 变异探针",
        subtitle: "零 Token 代码变异测试 · 揪出 AI「假绿灯 / 空壳断言」单测盲区",
        probe: "变异探测",
        survivors: "幸存盲区",
        settings: "参数配置",
        killScore: "变异击杀率 (Kill Score)",
        killed: "已击杀变异",
        survived: "幸存盲区 (假绿灯)",
        baseline: "基线耗时",
        runNow: "立即执行变异探测",
        running: "正在逐点变异验证...",
        previewBtn: "预扫描变异点",
        copyFix: "复制单测补强提示词",
        copied: "已复制",
        testCmd: "测试执行命令",
        maxMutants: "单次最大变异点数",
        diffOnly: "仅变异 Git 修改过的代码行",
        save: "保存配置",
        saved: "已保存",
        noReport: "点击「立即执行变异探测」，自动在安全还原日志保护下逐点翻转生产逻辑，检验单测是否真能报错。",
        allKilled: "0 幸存变异！所有被测分支一旦被破坏均触发测试失败，不存在空壳断言。",
        operators: "启用变异算子",
      },
    };

    const CSS = `
.mp-root {
  --mp-bg: #f5f5f7; --mp-surface: #ffffff; --mp-glass: rgba(255,255,255,0.76);
  --mp-fill: rgba(118,118,128,0.12); --mp-border: rgba(60,60,67,0.12);
  --mp-text: #1d1d1f; --mp-text-2: rgba(29,29,31,0.68); --mp-text-3: rgba(29,29,31,0.45);
  --mp-blue: #0071e3; --mp-blue-tint: rgba(0,113,227,0.12);
  --mp-green: #248a3d; --mp-green-tint: rgba(52,199,89,0.14);
  --mp-orange: #c96a00; --mp-orange-tint: rgba(255,149,0,0.15);
  --mp-red: #d70015; --mp-red-tint: rgba(255,59,48,0.13);
  --mp-font: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", sans-serif;
  --mp-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-family: var(--mp-font); color: var(--mp-text); background: var(--mp-bg);
  height: 100%; display: flex; flex-direction: column; overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
html.dark .mp-root, [data-theme="dark"] .mp-root, [data-color-mode="dark"] .mp-root {
  --mp-bg: #000000; --mp-surface: #1c1c1e; --mp-glass: rgba(28,28,30,0.78);
  --mp-fill: rgba(118,118,128,0.24); --mp-border: rgba(255,255,255,0.12);
  --mp-text: #f5f5f7; --mp-text-2: rgba(245,245,247,0.70); --mp-text-3: rgba(245,245,247,0.45);
  --mp-blue: #0a84ff; --mp-blue-tint: rgba(10,132,255,0.18);
  --mp-green: #30d158; --mp-green-tint: rgba(48,209,88,0.18);
  --mp-orange: #ff9f0a; --mp-orange-tint: rgba(255,159,10,0.18);
  --mp-red: #ff453a; --mp-red-tint: rgba(255,69,58,0.18);
}
@media (prefers-color-scheme: dark) {
  .mp-root {
    --mp-bg: #000000; --mp-surface: #1c1c1e; --mp-glass: rgba(28,28,30,0.78);
    --mp-fill: rgba(118,118,128,0.24); --mp-border: rgba(255,255,255,0.12);
    --mp-text: #f5f5f7; --mp-text-2: rgba(245,245,247,0.70); --mp-text-3: rgba(245,245,247,0.45);
    --mp-blue: #0a84ff; --mp-blue-tint: rgba(10,132,255,0.18);
    --mp-green: #30d158; --mp-green-tint: rgba(48,209,88,0.18);
    --mp-orange: #ff9f0a; --mp-orange-tint: rgba(255,159,10,0.18);
    --mp-red: #ff453a; --mp-red-tint: rgba(255,69,58,0.18);
  }
}
.mp-num { font-variant-numeric: tabular-nums; }
.mp-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px;
  background: var(--mp-glass); backdrop-filter: blur(20px) saturate(180%); -webkit-backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid var(--mp-border); flex-wrap: wrap;
}
.mp-seg { display: inline-flex; padding: 2px; gap: 2px; background: var(--mp-fill); border-radius: 10px; }
.mp-seg button { border: 0; background: transparent; color: var(--mp-text-2); font-size: 12px; font-weight: 500; padding: 4px 10px; border-radius: 8px; cursor: pointer; transition: all 180ms cubic-bezier(0.22,1,0.36,1); }
.mp-seg button[aria-selected="true"] { background: var(--mp-surface); color: var(--mp-text); box-shadow: 0 1px 3px rgba(0,0,0,0.12); }
.mp-btn { border: 0; border-radius: 9999px; font-size: 12px; font-weight: 500; padding: 6px 13px; cursor: pointer; background: var(--mp-fill); color: var(--mp-text); transition: transform 180ms cubic-bezier(0.22,1,0.36,1), opacity 180ms; }
.mp-btn:active { transform: scale(0.98); }
.mp-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.mp-btn-primary { background: var(--mp-blue); color: #ffffff; }
.mp-btn-tinted { background: var(--mp-blue-tint); color: var(--mp-blue); }
.mp-body { flex: 1; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.mp-bento { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
.mp-card { background: var(--mp-surface); border: 1px solid var(--mp-border); border-radius: 14px; padding: 13px 15px; }
.mp-kpi-label { font-size: 11px; color: var(--mp-text-2); font-weight: 500; }
.mp-kpi-val { font-size: 22px; font-weight: 600; letter-spacing: -0.025em; margin-top: 3px; }
.mp-pill {
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 9999px;
  font-size: 11px; font-weight: 600; border: 1px solid var(--mp-border); background: var(--mp-fill); cursor: pointer;
}
.mp-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 600; }
.mp-diff { font-family: var(--mp-mono); font-size: 11.5px; padding: 8px 10px; border-radius: 10px; background: var(--mp-fill); overflow-x: auto; white-space: pre; line-height: 1.45; margin-top: 7px; }
.mp-input { background: var(--mp-fill); border: 1px solid transparent; border-radius: 10px; padding: 7px 11px; font-size: 13px; color: var(--mp-text); outline: none; width: 100%; box-sizing: border-box; }
.mp-input:focus { border-color: var(--mp-blue); box-shadow: 0 0 0 3px var(--mp-blue-tint); }
@media (prefers-reduced-motion: reduce) { .mp-btn, .mp-seg button { transition: none; } }
`;

    function ensureStyle() {
      if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
      const el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = CSS;
      document.head.appendChild(el);
    }

    function ProbeIcon({ size = 18 }) {
      return h("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" },
        h("path", { d: "M9 3h6M10 3v5.2L5.4 16.4A2 2 0 0 0 7.1 19.5h9.8a2 2 0 0 0 1.7-3.1L14 8.2V3" }),
        h("path", { d: "M8.5 14h7" })
      );
    }

    async function apiFetch(route, opts = {}) {
      const res = await fetch(`${API_BASE}${route}`, {
        headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
        ...opts,
      });
      return res.json();
    }

    class ErrorBoundary extends React.Component {
      constructor(props) { super(props); this.state = { error: null }; }
      static getDerivedStateFromError(error) { return { error }; }
      render() {
        if (this.state.error) return h("div", { className: "mp-root", style: { padding: 16 } }, String(this.state.error.message || this.state.error));
        return this.props.children;
      }
    }

    function MutationProbePanel({ defaultLang = "zh", compact = false }) {
      const [lang, setLang] = useState(defaultLang);
      const t = I18N[lang] || I18N.en;
      const [tab, setTab] = useState("probe");
      const [state, setState] = useState(null);
      const [busy, setBusy] = useState(false);
      const [errMsg, setErrMsg] = useState("");
      const [preview, setPreview] = useState(null);
      const [cmdInput, setCmdInput] = useState("");
      const [maxInput, setMaxInput] = useState("16");
      const [diffOnly, setDiffOnly] = useState(false);
      const [ops, setOps] = useState(["equality", "boundary", "logical", "boolean", "arithmetic", "guard"]);
      const [copied, setCopied] = useState(false);
      const [savedToast, setSavedToast] = useState(false);

      useEffect(() => { ensureStyle(); }, []);

      const refresh = useCallback(async () => {
        try {
          const res = await apiFetch("/state");
          if (res?.ok) {
            setState(res);
            setCmdInput((prev) => prev || res.config?.testCommand || res.inferredTestCommand || "npm test");
            setMaxInput(String(res.config?.maxMutants || 16));
            setDiffOnly(Boolean(res.config?.diffOnly));
            if (Array.isArray(res.config?.enabledOperators)) setOps(res.config.enabledOperators);
          }
        } catch { /* ignore */ }
      }, []);

      useEffect(() => { refresh(); }, [refresh]);

      const triggerRun = async () => {
        setBusy(true);
        setErrMsg("");
        try {
          const res = await apiFetch("/run", {
            method: "POST",
            body: JSON.stringify({ testCommand: cmdInput, maxMutants: Number(maxInput) || 16, diffOnly }),
          });
          if (!res?.ok) setErrMsg(res?.message || res?.error || "Run failed");
          await refresh();
          if (res?.survivedCount > 0) setTab("survivors");
        } catch (e) {
          setErrMsg(String(e?.message || e));
        } finally {
          setBusy(false);
        }
      };

      const triggerScan = async () => {
        const res = await apiFetch("/scan", {
          method: "POST",
          body: JSON.stringify({ maxMutants: Number(maxInput) || 16, diffOnly }),
        });
        if (res?.ok) setPreview(res.candidates || []);
      };

      const saveSettings = async (e) => {
        e.preventDefault();
        const res = await apiFetch("/config", {
          method: "POST",
          body: JSON.stringify({ testCommand: cmdInput, maxMutants: Number(maxInput) || 16, diffOnly, enabledOperators: ops }),
        });
        if (res?.ok) {
          setSavedToast(true);
          setTimeout(() => setSavedToast(false), 1800);
          refresh();
        }
      };

      const copyBrief = async () => {
        const text = state?.lastReport?.hardeningPrompt || "";
        if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      };

      const rep = state?.lastReport;
      const score = rep?.killScorePct ?? null;
      const scoreColor = score === null ? "var(--mp-text)" : score >= 85 ? "var(--mp-green)" : score >= 60 ? "var(--mp-orange)" : "var(--mp-red)";
      const survivors = (rep?.results || []).filter((r) => r.status === "survived");

      return h("div", { className: "mp-root" },
        h("div", { className: "mp-bar" },
          h("div", { style: { display: "flex", alignItems: "center", gap: 10 } },
            h("div", { style: { width: 32, height: 32, borderRadius: 9, background: "var(--mp-blue-tint)", color: "var(--mp-blue)", display: "inline-flex", alignItems: "center", justifyContent: "center" } }, h(ProbeIcon, { size: 17 })),
            h("div", null,
              h("div", { style: { fontSize: 15, fontWeight: 600, letterSpacing: "-0.02em" } }, t.title),
              !compact && h("div", { style: { fontSize: 11, color: "var(--mp-text-2)" } }, t.subtitle)
            )
          ),
          h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
            h("div", { className: "mp-seg", role: "tablist" },
              ["probe", "survivors", "settings"].map((k) =>
                h("button", { key: k, "aria-selected": String(tab === k), onClick: () => setTab(k) },
                  k === "survivors" && survivors.length > 0 ? `${t[k]} (${survivors.length})` : t[k]
                )
              )
            ),
            h("button", { className: "mp-btn", onClick: () => setLang(lang === "zh" ? "en" : "zh") }, lang === "zh" ? "EN" : "中文")
          )
        ),
        h("div", { className: "mp-body" },
          h("div", { className: "mp-bento" },
            h("div", { className: "mp-card" },
              h("div", { className: "mp-kpi-label" }, t.killScore),
              h("div", { className: "mp-kpi-val mp-num", style: { color: scoreColor } }, score === null ? "—" : `${score}%`)
            ),
            h("div", { className: "mp-card" },
              h("div", { className: "mp-kpi-label" }, t.killed),
              h("div", { className: "mp-kpi-val mp-num", style: { color: "var(--mp-green)" } }, rep ? `${rep.killedCount + (rep.timeoutCount || 0)} / ${rep.totalMutants}` : "—")
            ),
            h("div", { className: "mp-card" },
              h("div", { className: "mp-kpi-label" }, t.survived),
              h("div", { className: "mp-kpi-val mp-num", style: { color: survivors.length > 0 ? "var(--mp-red)" : "var(--mp-text)" } }, rep ? String(rep.survivedCount) : "—")
            ),
            h("div", { className: "mp-card" },
              h("div", { className: "mp-kpi-label" }, t.baseline),
              h("div", { className: "mp-kpi-val mp-num" }, rep?.baselineDurationMs ? `${rep.baselineDurationMs} ms` : "—")
            )
          ),

          h("div", { className: "mp-card", style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" } },
            h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
              h("button", { className: "mp-btn mp-btn-primary", disabled: busy, onClick: triggerRun }, busy ? t.running : t.runNow),
              h("button", { className: "mp-btn", disabled: busy, onClick: triggerScan }, t.previewBtn)
            ),
            survivors.length > 0 && h("button", { className: "mp-btn mp-btn-tinted", onClick: copyBrief }, copied ? t.copied : t.copyFix)
          ),

          errMsg && h("div", { className: "mp-card", style: { borderColor: "var(--mp-red)", color: "var(--mp-red)", fontSize: 12.5 } }, errMsg),

          tab === "probe" && h(React.Fragment, null,
            !rep && !preview && h("div", { className: "mp-card", style: { fontSize: 12.5, color: "var(--mp-text-2)" } }, t.noReport),
            preview && h("div", { className: "mp-card" },
              h("strong", { style: { fontSize: 13 } }, `${t.previewBtn} (${preview.length})`),
              preview.map((c) =>
                h("div", { key: c.id, style: { padding: "8px 0", borderBottom: "1px solid var(--mp-border)", fontSize: 12 } },
                  h("div", { style: { display: "flex", justifyContent: "space-between" } },
                    h("span", { style: { fontFamily: "var(--mp-mono)", fontWeight: 600 } }, `${c.relativePath}:${c.line}`),
                    h("span", { className: "mp-badge", style: { background: "var(--mp-blue-tint)", color: "var(--mp-blue)" } }, c.label)
                  ),
                  h("div", { className: "mp-diff" }, c.diff)
                )
              )
            ),
            rep && (rep.results || []).map((r) => {
              const isSurv = r.status === "survived";
              return h("div", { key: r.id, className: "mp-card" },
                h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 } },
                  h("span", { style: { fontFamily: "var(--mp-mono)", fontSize: 12.5, fontWeight: 600 } }, `${r.relativePath}:${r.line}`),
                  h("div", { style: { display: "flex", gap: 6, alignItems: "center" } },
                    h("span", { style: { fontSize: 11, color: "var(--mp-text-3)" }, className: "mp-num" }, `${r.durationMs} ms`),
                    h("span", {
                      className: "mp-badge",
                      style: isSurv
                        ? { background: "var(--mp-red-tint)", color: "var(--mp-red)" }
                        : { background: "var(--mp-green-tint)", color: "var(--mp-green)" },
                    }, `${r.status.toUpperCase()} · ${r.label}`)
                  )
                ),
                h("div", { className: "mp-diff" }, r.diff)
              );
            })
          ),

          tab === "survivors" && (
            survivors.length === 0
              ? h("div", { className: "mp-card", style: { fontSize: 12.5, color: "var(--mp-green)" } }, t.allKilled)
              : survivors.map((s) =>
                  h("div", { key: s.id, className: "mp-card", style: { borderColor: "var(--mp-red-tint)" } },
                    h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                      h("span", { style: { fontFamily: "var(--mp-mono)", fontSize: 12.5, fontWeight: 600 } }, `${s.relativePath}:${s.line}`),
                      h("span", { className: "mp-badge", style: { background: "var(--mp-red-tint)", color: "var(--mp-red)" } }, s.label)
                    ),
                    h("div", { className: "mp-diff" }, s.diff)
                  )
                )
          ),

          tab === "settings" && h("form", { className: "mp-card", onSubmit: saveSettings, style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("label", { style: { fontSize: 12, color: "var(--mp-text-2)" } }, t.testCmd),
            h("input", { className: "mp-input", value: cmdInput, onChange: (e) => setCmdInput(e.target.value), placeholder: "npm test" }),
            h("label", { style: { fontSize: 12, color: "var(--mp-text-2)" } }, t.maxMutants),
            h("input", { className: "mp-input mp-num", type: "number", min: "1", max: "64", value: maxInput, onChange: (e) => setMaxInput(e.target.value) }),
            h("label", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" } },
              h("input", { type: "checkbox", checked: diffOnly, onChange: (e) => setDiffOnly(e.target.checked) }),
              h("span", null, t.diffOnly)
            ),
            h("div", { style: { fontSize: 12, color: "var(--mp-text-2)", marginTop: 4 } }, t.operators),
            h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
              ["equality", "boundary", "logical", "boolean", "arithmetic", "guard"].map((op) => {
                const active = ops.includes(op);
                return h("button", {
                  key: op,
                  type: "button",
                  className: `mp-btn ${active ? "mp-btn-tinted" : ""}`,
                  onClick: () => setOps(active && ops.length > 1 ? ops.filter((x) => x !== op) : [...new Set([...ops, op])]),
                }, op);
              })
            ),
            h("div", { style: { display: "flex", gap: 8, alignItems: "center", marginTop: 4 } },
              h("button", { type: "submit", className: "mp-btn mp-btn-primary" }, t.save),
              savedToast && h("span", { style: { fontSize: 12, color: "var(--mp-green)" } }, t.saved)
            )
          )
        )
      );
    }

    function HeaderPill({ onClick }) {
      const [info, setInfo] = useState(null);
      useEffect(() => {
        ensureStyle();
        let mounted = true;
        const load = async () => {
          try {
            const res = await apiFetch("/state");
            if (mounted && res?.ok) setInfo(res.lastReport);
          } catch { /* ignore */ }
        };
        load();
        const timer = setInterval(load, 15000);
        return () => { mounted = false; clearInterval(timer); };
      }, []);
      const score = info?.killScorePct;
      const surv = info?.survivedCount ?? 0;
      const dot = score == null ? "#8e8e93" : surv === 0 ? "#34c759" : score >= 60 ? "#ff9500" : "#ff3b30";
      return h("button", { className: "mp-pill mp-num", onClick, title: "Open Mutation Probe" },
        h("span", { style: { width: 7, height: 7, borderRadius: "50%", background: dot, display: "inline-block" } }),
        h("span", null, score == null ? "Mutants: Ready" : `${score}% killed · ${surv} blind`)
      );
    }

    function apply(ctx) {
      const lang = String(ctx?.locale?.current || (typeof navigator !== "undefined" ? navigator.language : "zh")).toLowerCase().startsWith("zh") ? "zh" : "en";
      const wrap = (compact) => () => h(ErrorBoundary, null, h(MutationProbePanel, { defaultLang: lang, compact }));

      try {
        ctx.slots?.inject?.("main", function* () {
          yield ctx.slots.register({ name: "main", key: PANEL_ID }, wrap(false));
        });
        ctx.slots?.inject?.("sidebar.panellist", () =>
          ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 46, label: () => "Mutation Probe" }, () => h(ProbeIcon, { size: 18 }))
        );
      } catch { /* ignore */ }

      try {
        ctx.effect?.(() =>
          ctx.sidebarRightTabs?.register?.({
            id: SIDE_ID,
            kind: SIDE_ID,
            priority: "extension",
            title: () => "Mutation Probe",
            guide: [{ id: "mutationprobe", order: 36, title: () => "Mutation Probe", description: () => "Surgical Mutation Testing & Hollow-Test Verifier" }],
          }), "dsh-mutation-probe: side tab"
        );
        ctx.slots?.inject?.("sidebar.right.pane.tab", () =>
          ctx.slots.register({ name: "sidebar.right.pane.tab", key: SIDE_ID }, wrap(true))
        );
        ctx.slots?.inject?.("conversation.session.header.utilities", () =>
          ctx.slots.register({ name: "conversation.session.header.utilities", id: "dsh-mutation-probe-hdr", order: 18 }, () =>
            h(HeaderPill, { onClick: () => ctx.sidebarRight?.open?.({ kind: SIDE_ID }) || ctx.layout?.openPanel?.(PANEL_ID) })
          )
        );
      } catch { /* ignore */ }
    }

    return { apply, inject: ["slots", "locale", "sidebarRightTabs", "sidebarRight", "layout"] };
  },
});
