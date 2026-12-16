/**
 * Deterministic single-point mutation generator for JS/TS and Python production files.
 * Skips test files, comments, imports, and string literals to keep every mutant syntactically clean.
 */
import path from "node:path";

const SUPPORTED_EXTS = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py"]);

const TEST_FILE_RE = /(?:^|[\\/])(?:__tests__|tests?|spec)(?:[\\/]|$)|\.(?:test|spec)\.[a-z0-9]+$|(?:^|[\\/])test_[^\\/]+\.py$|_test\.py$/i;

export function isEligibleSourceFile(filePath) {
  if (!filePath || typeof filePath !== "string") return false;
  const ext = path.extname(filePath).toLowerCase();
  if (!SUPPORTED_EXTS.has(ext)) return false;
  if (filePath.includes("node_modules") || filePath.includes(".git")) return false;
  if (TEST_FILE_RE.test(filePath)) return false;
  return true;
}

/**
 * Masks string literals and inline comments with spaces of identical length so indices align 1:1 with raw line.
 */
export function maskStringsAndComments(line, isPython = false) {
  let out = "";
  let i = 0;
  let inQuote = null;
  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1];
    if (inQuote) {
      if (ch === "\\") {
        out += "  ";
        i += 2;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
      }
      out += " ";
      i += 1;
      continue;
    }
    if (!isPython && ch === "/" && next === "/") {
      out += " ".repeat(line.length - i);
      break;
    }
    if (isPython && ch === "#") {
      out += " ".repeat(line.length - i);
      break;
    }
    if (ch === '"' || ch === "'" || (!isPython && ch === "`")) {
      inQuote = ch;
      out += " ";
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

const JS_RULES = [
  { operator: "equality", find: "===", replace: "!==", label: "=== -> !==" },
  { operator: "equality", find: "!==", replace: "===", label: "!== -> ===" },
  { operator: "boundary", find: ">=", replace: ">", label: ">= -> >" },
  { operator: "boundary", find: "<=", replace: "<", label: "<= -> <" },
  { operator: "logical", find: "&&", replace: "||", label: "&& -> ||" },
  { operator: "logical", find: "||", replace: "&&", label: "|| -> &&" },
  { operator: "arithmetic", regex: /\+\s*1\b/, replace: "- 1", label: "+ 1 -> - 1" },
  { operator: "arithmetic", regex: /-\s*1\b/, replace: "+ 1", label: "- 1 -> + 1" },
  { operator: "boolean", regex: /\btrue\b/, replace: "false", label: "true -> false" },
  { operator: "boolean", regex: /\bfalse\b/, replace: "true", label: "false -> true" },
];

const PY_RULES = [
  { operator: "equality", find: "==", replace: "!=", label: "== -> !=" },
  { operator: "equality", find: "!=", replace: "==", label: "!= -> ==" },
  { operator: "equality", regex: /\bis\s+not\b/, replace: "is", label: "is not -> is" },
  { operator: "boundary", find: ">=", replace: ">", label: ">= -> >" },
  { operator: "boundary", find: "<=", replace: "<", label: "<= -> <" },
  { operator: "logical", regex: /\band\b/, replace: "or", label: "and -> or" },
  { operator: "logical", regex: /\bor\b/, replace: "and", label: "or -> and" },
  { operator: "arithmetic", regex: /\+\s*1\b/, replace: "- 1", label: "+ 1 -> - 1" },
  { operator: "boolean", regex: /\bTrue\b/, replace: "False", label: "True -> False" },
  { operator: "boolean", regex: /\bFalse\b/, replace: "True", label: "False -> True" },
];

function shouldSkipCodeLine(trimmed, isPython) {
  if (!trimmed) return true;
  if (!isPython) {
    if (
      trimmed.startsWith("//") ||
      trimmed.startsWith("/*") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("import ") ||
      trimmed.startsWith("export type ") ||
      trimmed.startsWith("interface ") ||
      trimmed.startsWith("type ") ||
      /^console\.(log|debug|info|warn|error)\b/.test(trimmed)
    ) {
      return true;
    }
  } else {
    if (
      trimmed.startsWith("#") ||
      trimmed.startsWith("import ") ||
      trimmed.startsWith("from ") ||
      /^print\s*\(/.test(trimmed)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Generates candidate single-line mutants for a source file's content.
 * @param {object} opts
 * @param {string} opts.filePath
 * @param {string} opts.content
 * @param {Set<number>|null} [opts.allowedLines] 1-based line numbers to restrict mutation to (e.g. git diff)
 * @param {string[]} [opts.enabledOperators]
 * @param {number} [opts.maxPerFile]
 */
export function generateMutantsForContent({
  filePath,
  content,
  allowedLines = null,
  enabledOperators = ["equality", "boundary", "logical", "boolean", "arithmetic", "guard"],
  maxPerFile = 24,
}) {
  const isPython = path.extname(filePath).toLowerCase() === ".py";
  const opSet = new Set(enabledOperators);
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const rules = isPython ? PY_RULES : JS_RULES;
  const mutants = [];
  let inBlockComment = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    if (mutants.length >= maxPerFile) break;
    const lineNo = idx + 1;
    if (allowedLines && !allowedLines.has(lineNo)) continue;

    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!isPython) {
      if (inBlockComment) {
        if (trimmed.includes("*/")) inBlockComment = false;
        continue;
      }
      if (trimmed.startsWith("/*") && !trimmed.includes("*/")) {
        inBlockComment = true;
        continue;
      }
    }

    if (shouldSkipCodeLine(trimmed, isPython)) continue;
    const masked = maskStringsAndComments(rawLine, isPython);

    // Guard bypass operator: `if (...) return ...` -> `if (false) return ...`
    if (opSet.has("guard")) {
      if (!isPython) {
        const gm = /^(\s*if\s*\()(.+?)(\)\s*return\b.*)$/.exec(rawLine);
        if (gm && gm[2].trim() !== "false" && !gm[2].includes("(")) {
          const mutatedLine = `${gm[1]}false${gm[3]}`;
          if (mutatedLine !== rawLine) {
            mutants.push(buildMutantRecord({ filePath, lines, eol, idx, lineNo, operator: "guard", label: "guard if(...) -> if(false)", rawLine, mutatedLine }));
            if (mutants.length >= maxPerFile) break;
            continue;
          }
        }
      } else {
        const gm = /^(\s*if\s+)(.+?)(:\s*return\b.*)$/.exec(rawLine);
        if (gm && gm[2].trim() !== "False") {
          const mutatedLine = `${gm[1]}False${gm[3]}`;
          if (mutatedLine !== rawLine) {
            mutants.push(buildMutantRecord({ filePath, lines, eol, idx, lineNo, operator: "guard", label: "guard if ... -> if False", rawLine, mutatedLine }));
            if (mutants.length >= maxPerFile) break;
            continue;
          }
        }
      }
    }

    let matchedOnLine = 0;
    for (const rule of rules) {
      if (!opSet.has(rule.operator)) continue;
      if (matchedOnLine >= 2 || mutants.length >= maxPerFile) break;

      if (rule.find) {
        const pos = masked.indexOf(rule.find);
        if (pos === -1) continue;
        // Prevent `>=` rule from matching `=>` or `===` matching inside `!==`
        if (rule.find === ">=" && masked[pos - 1] === "=") continue;
        if (rule.find === "==" && (masked[pos - 1] === "!" || masked[pos - 1] === "=" || masked[pos + 2] === "=")) continue;
        const mutatedLine = rawLine.slice(0, pos) + rule.replace + rawLine.slice(pos + rule.find.length);
        if (mutatedLine !== rawLine) {
          mutants.push(buildMutantRecord({ filePath, lines, eol, idx, lineNo, operator: rule.operator, label: rule.label, rawLine, mutatedLine }));
          matchedOnLine += 1;
        }
      } else if (rule.regex) {
        const m = rule.regex.exec(masked);
        if (!m) continue;
        const pos = m.index;
        const len = m[0].length;
        const mutatedLine = rawLine.slice(0, pos) + rule.replace + rawLine.slice(pos + len);
        if (mutatedLine !== rawLine) {
          mutants.push(buildMutantRecord({ filePath, lines, eol, idx, lineNo, operator: rule.operator, label: rule.label, rawLine, mutatedLine }));
          matchedOnLine += 1;
        }
      }
    }
  }

  return mutants;
}

function buildMutantRecord({ filePath, lines, eol, idx, lineNo, operator, label, rawLine, mutatedLine }) {
  const nextLines = lines.slice();
  nextLines[idx] = mutatedLine;
  return {
    id: `${path.basename(filePath)}:L${lineNo}:${operator}:${label.replace(/\s+/g, "")}`,
    filePath,
    line: lineNo,
    operator,
    label,
    originalLine: rawLine.trim(),
    mutatedLine: mutatedLine.trim(),
    diff: `- ${rawLine}\n+ ${mutatedLine}`,
    mutatedContent: nextLines.join(eol),
  };
}
