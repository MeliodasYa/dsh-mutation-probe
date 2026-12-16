# dsh-mutation-probe

<p align="center">
  <img src="./assets/icon-180.png" width="96" height="96" alt="dsh-mutation-probe icon" />
</p>

<h3 align="center">Surgical Zero-LLM Mutation Testing &amp; AI Hollow-Test Verifier for DeepSeek Harness (DSH)</h3>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/DSH-Plugin-34C759.svg" alt="DSH Plugin" />
  <img src="https://img.shields.io/badge/dependencies-0-34C759.svg" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/LLM_tokens-0-0071E3.svg" alt="Zero LLM Tokens" />
</p>

<p align="center">
  <img src="./assets/preview.svg" alt="dsh-mutation-probe preview" width="100%" />
</p>

---

## English

AI coding agents frequently fall into the **"Green Test Illusion"**: they generate unit tests that exit `0` (`npm test` / `pytest`) while asserting nothing meaningful (`expect(res).toBeDefined()`, over-mocking the target function, or omitting boundary checks).

**`dsh-mutation-probe`** defeats hollow tests deterministically with **zero LLM token cost**:

- **Six Surgical Mutation Operators (JS/TS & Python)**: Generates single-point mutants across `equality` (`===` ↔ `!==`, `==` ↔ `!=`), `boundary` (`>=` → `>`, `<=` → `<`), `logical` (`&&` ↔ `||`, `and` ↔ `or`), `boolean` (`true` ↔ `false`, `True` ↔ `False`), `arithmetic` (`+ 1` ↔ `- 1`), and `guard` (`if (...) return` → `if (false) return`), while masking comments and string literals.
- **Crash-Safe Byte-Exact Restore Journal**: Writes a SHA-256 + raw-byte recovery journal before every single mutant and restores original bytes in `finally` (and on startup recovery) so your working tree is never left dirty.
- **Surviving Mutant Blind-Spot Report**: Any mutant where the test suite *still passes (exit 0)* is flagged as a **Surviving Mutant**, complete with `file:line` unified diff and a one-click **Hardening Prompt** for DeepSeek.
- **Agent Tools & Apple HIG Workbench**: Registers `mutation_probe_scan` and `mutation_probe_run` tools, plus a Light/Dark bilingual workbench in the left sidebar, right sidebar tab, and conversation header pill. All HTTP routes enforce DSH `ownerAdmission`.

### Installation

```bash
dsh plugin --profile web add github:MeliodasYa/dsh-mutation-probe
```

---

## 简体中文

AI 编程助手编写单元测试时极易产生**「假绿灯（空壳测试）」幻觉**：测试命令（`npm test` / `pytest`）虽然 `100% PASS`（退出码 `0`），但实际上只写了 `typeof res === "object"` 或把待测核心逻辑全给 Mock 掉了。

**`dsh-mutation-probe`** 用**零 LLM Token** 的确定性代码变异测试直接戳破空壳单测：

- **六大精准变异算子（支持 JS/TS 与 Python）**：自动跳过字符串字面量、注释与测试文件，对会话修改过的生产代码执行单点逻辑翻转（`equality` 等值、`boundary` 边界、`logical` 逻辑与或、`boolean` 布尔常量、`arithmetic` 偏移、`guard` 卫语句短路）。
- **崩溃安全的字节级还原日志（Crash-Safe Journal）**：每次注入变异前先记录原文件 SHA-256 与原始字节快照，`finally` 块与启动自检双重保障 `100%` 原样恢复源码。
- **幸存盲区定位与一键补强**：若生产逻辑被故意改错后测试依然通过（Exit `0`），即标记为**幸存变异（Survived Mutant）**，展示精确到 `文件:行号` 的差异对比并支持一键复制单测补强提示词。
- **双 Agent 工具 + Apple HIG 工作台**：内置 `mutation_probe_scan` 与 `mutation_probe_run` 工具，配备左栏面板、右栏标签页与顶栏实时击杀率胶囊，所有 HTTP 接口均通过 DSH `ownerAdmission` 鉴权保护。

### 安装方式

```bash
dsh plugin --profile web add github:MeliodasYa/dsh-mutation-probe
```

### 本地验证

```bash
npm run check
```

## License

MIT © 2026 MeliodasYa
