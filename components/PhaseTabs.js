"use client";
import { useState, useEffect } from "react";

const PHASES = [
  { key: "tokens", label: "1. Lexical" },
  { key: "parse", label: "2. Syntax" },
  { key: "ast", label: "3. AST" },
  { key: "symbols", label: "4. Symbol Table" },
  { key: "semantic", label: "5. Semantic" },
  { key: "tac", label: "6. TAC" },
  { key: "optimize", label: "7. Optimization" },
  { key: "assembly", label: "8. Assembly" },
];

const STAGES = [
  { id: "lexical", label: "Lexical", sub: "tokens", keys: ["tokens"], okMsg: "No lexical errors." },
  { id: "syntax", label: "Syntax", sub: "AST", keys: ["parse", "ast"], subs: ["Parse", "AST"], okMsg: "No syntax errors." },
  { id: "semantic", label: "Semantic", sub: "symbols", keys: ["symbols", "semantic"], subs: ["Symbols", "Semantic"], okMsg: "No semantic errors." },
  { id: "ir", label: "Intermediate", sub: "TAC", keys: ["tac"], okMsg: "Three-address code generated." },
  { id: "opt", label: "Optimization", sub: "fold & prune", keys: ["optimize"], okMsg: "Optimization complete." },
  { id: "gen", label: "Code Gen", sub: "assembly", keys: ["assembly"], okMsg: "Assembly generated." },
];

function findErrorPhase(data) {
  if (!data) return null;
  if (typeof data.tokens === "string" && data.tokens.includes("Lexical error")) return "tokens";
  if (typeof data.parse === "string" && data.parse.includes("Syntax error")) return "parse";
  if (typeof data.semantic === "string" && data.semantic.includes("Semantic error")) return "semantic";
  return null;
}

function getPhaseState(key, data, errorPhase) {
  if (!data || !data[key]) return "idle";
  if (errorPhase === key) return "error";
  if (errorPhase) {
    const errIdx = PHASES.findIndex((p) => p.key === errorPhase);
    const curIdx = PHASES.findIndex((p) => p.key === key);
    if (curIdx > errIdx) return "skipped";
  }
  return "pass";
}

function getStageState(stage, data, errorPhase) {
  const states = stage.keys.map((k) => getPhaseState(k, data, errorPhase));
  if (states.includes("error")) return "error";
  if (states.every((s) => s === "idle")) return "idle";
  if (states.includes("pass")) return "ok";
  return "skipped";
}

const toText = (c) => (typeof c === "string" ? c : JSON.stringify(c, null, 2));
const isErrLine = (t) =>
  /error|invalid|failed|undeclared|mismatch/i.test(t) && !/^no\s/i.test(t.trim());

function typeStyle(type = "") {
  const t = String(type).toUpperCase();
  let c = "#94a3b8";
  if (t.includes("PREPROCESSOR")) c = "#fb923c";
  else if (t.includes("KEYWORD")) c = "#a78bfa";
  else if (t.includes("IDENTIFIER")) c = "#22d3ee";
  else if (t.includes("STRING") || t.includes("CHAR")) c = "#6ee7b7";
  else if (t.includes("INT") || t.includes("FLOAT") || t.includes("NUM")) c = "#fbbf24";
  else if (t.includes("OPERATOR")) c = "#f472b6";
  return { color: c, borderColor: `${c}66`, background: `${c}1a` };
}

function kindClass(kind = "") {
  const k = String(kind).toLowerCase();
  if (k.includes("func")) return "kind-function";
  if (k.includes("param")) return "kind-parameter";
  if (k.includes("class")) return "kind-class";
  if (k.includes("macro")) return "kind-macro";
  return "kind-variable";
}

function lineClass(line, mode) {
  const t = line.trim();
  if (t.startsWith(";") || t.startsWith("//")) return "c-comment";
  if (/^[A-Za-z_]\w*:$/.test(t) && !/^L\d+:$/.test(t)) return "c-func";
  if (t.endsWith(":") || t.startsWith(".") || t.startsWith("===")) return "c-label";
  if (/^(jmp|je|jne|jg|jl|jge|jle|call|ret|goto|if)\b/i.test(t)) return "c-jump";
  if ((mode === "tac" || mode === "opt") && /^(t\d+|[a-zA-Z_]\w*)\s*=/.test(t)) return "c-op";
  return "";
}

function CodeBlock({ content, mode = "default" }) {
  const lines = toText(content).split("\n").filter((l) => l.trim() !== "");
  return (
    <div className="code">
      {lines.map((line, i) => (
        <div className="code-row" key={i}>
          <span className="code-no">{i + 1}</span>
          <span
            className={`code-txt ${lineClass(line, mode)}`}
            style={isErrLine(line) ? { color: "var(--err)" } : undefined}
          >
            {line}
          </span>
        </div>
      ))}
    </div>
  );
}

function LexicalView({ content }) {
  const text = toText(content);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const rows = [];
  let totalText = "";

  lines.forEach((line) => {
    if (line.startsWith("LINE:COL")) return;
    if (line.toLowerCase().startsWith("total tokens")) {
      totalText = line.split(":")[1]?.trim() || "";
      return;
    }
    if (line.toLowerCase().includes("error")) return;
    const match = line.match(/^(\d+):(\d+)\s+(\S+)\s+(.+)$/);
    if (match) rows.push({ line: match[1], col: match[2], type: match[3], lexeme: match[4] });
  });

  if (rows.length === 0) return <CodeBlock content={text} />;

  return (
    <>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th style={{ width: 44 }}>#</th>
              <th>Line</th>
              <th>Col</th>
              <th>Type</th>
              <th>Lexeme</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="dim">{i + 1}</td>
                <td style={{ fontWeight: 600 }}>{r.line}</td>
                <td style={{ fontWeight: 600 }}>{r.col}</td>
                <td>
                  <span className="chip" style={typeStyle(r.type)}>{r.type}</span>
                </td>
                <td className="mono">{r.lexeme}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="chips" style={{ marginTop: 8 }}>
        <span className="stat big">{totalText || rows.length} tokens</span>
      </div>
    </>
  );
}

function AstView({ content }) {
  const lines = toText(content).split("\n").filter((l) => l.trim() !== "");
  return (
    <div className="ast">
      {lines.map((line, i) => {
        const spaces = (line.match(/^(\s*)/) || ["", ""])[1].length;
        const clean = line.trim();
        const isNode = clean.endsWith(":") || /^[A-Z][A-Za-z0-9_]+/.test(clean);
        return (
          <div key={i} className="ast-leaf" style={{ paddingLeft: 15 + spaces * 8 }}>
            <span className={isNode ? "ast-type" : undefined}>{clean}</span>
          </div>
        );
      })}
    </div>
  );
}

function SymbolsView({ content }) {
  const text = toText(content);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const dataLines = lines.filter(
    (l) => !/^[-=]+$/.test(l) && !/^(name|symbol|identifier)\s+/i.test(l)
  );
  const rows = dataLines
    .map((l) => l.split(/\s{2,}|\t|\|/).map((c) => c.trim()).filter(Boolean))
    .filter((cols) => cols.length >= 2 && cols.length <= 6);

  if (rows.length >= 1 && !text.toLowerCase().includes("no symbols")) {
    return (
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Kind</th>
              {rows[0].length > 2 && <th>Scope / Info</th>}
              {rows[0].length > 3 && <th>Line / Offset</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((cols, i) => (
              <tr key={i}>
                <td className="mono" style={{ fontWeight: 600 }}>{cols[0]}</td>
                <td>
                  <span className={`chip ${kindClass(cols[1])}`}>{cols[1]}</span>
                </td>
                {cols.length > 2 && <td className="dim">{cols[2]}</td>}
                {cols.length > 3 && <td className="dim">{cols[3]}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return <CodeBlock content={text} />;
}

function OptimizationView({ content }) {
  if (typeof content === "string") return <CodeBlock content={content} mode="opt" />;

  const opt = content || {};
  const hasOpt = Array.isArray(opt.details) && opt.details.length > 0;

  return (
    <>
      <div className="chips">
        <span className="stat big">
          {opt.beforeCount ?? 0} → {opt.afterCount ?? 0} instructions
        </span>
        <span className="stat">
          {hasOpt ? `${opt.details.length} optimization(s)` : "No optimization opportunity"}
        </span>
      </div>

      <div className="compare">
        <div>
          <div className="sub-title">Before</div>
          <CodeBlock content={opt.before || ""} mode="tac" />
        </div>
        <div>
          <div className="sub-title">After</div>
          <CodeBlock content={opt.after || ""} mode="opt" />
        </div>
      </div>

      {hasOpt && (
        <>
          <div className="sub-title">Optimization Details</div>
          <div className="code">
            {opt.details.map((d, i) => (
              <div className="code-row" key={i}>
                <span className="code-no">{i + 1}</span>
                <span className="code-txt" style={{ color: "var(--ok)" }}>{d}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function AssemblyView({ content }) {
  const text = toText(content);
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  const funcCount = lines.filter((l) => /^[a-zA-Z_]\w*:\s*$/.test(l.trim())).length;
  const strCount = lines.filter((l) => /\.(?:string|ascii)|DB\s+"/i.test(l)).length;
  const instCount = lines.filter((l) => {
    const t = l.trim();
    return t && !t.startsWith(";") && !t.startsWith(".") && !t.startsWith("===") && !t.endsWith(":");
  }).length;

  return (
    <>
      <div className="chips">
        <span className="stat big">{instCount} assembly instructions</span>
        <span className="stat">{funcCount} function(s)</span>
        <span className="stat">{strCount} string(s)</span>
      </div>
      <CodeBlock content={text} mode="asm" />
    </>
  );
}

export default function PhaseTabs({ data, busy = false, onNotify }) {
  const [active, setActive] = useState("tokens");
  const [copied, setCopied] = useState(false);
  const errorPhase = findErrorPhase(data);

  useEffect(() => {
    if (!data) return;
    setActive(findErrorPhase(data) ?? "tokens");
  }, [data]);

  const content = data?.[active];
  const activeLabel = PHASES.find((p) => p.key === active)?.label ?? "";
  const activeStage = STAGES.find((s) => s.keys.includes(active)) || STAGES[0];
  const activeStageState = getStageState(activeStage, data, errorPhase);

  async function copyPhaseOutput() {
    if (!content) return;
    const raw = typeof content === "string" ? content : JSON.stringify(content, null, 2);
    await navigator.clipboard.writeText(raw);
    setCopied(true);
    onNotify?.(`Copied ${activeLabel} output`);
    setTimeout(() => setCopied(false), 1800);
  }

  const errorLines =
    errorPhase === active
      ? toText(content)
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l && isErrLine(l))
      : [];

  let banner = null;
  if (busy) {
    banner = <div className="banner ok">Running...</div>;
  } else if (errorPhase === active) {
    banner = <div className="banner err">{activeStage.label} error detected.</div>;
  } else if (content && activeStageState === "ok") {
    banner = <div className="banner ok">{activeStage.okMsg}</div>;
  }

  return (
    <section className="card phases-card" aria-label="Compiler phases">
      <div className="card-title">
        <span>Compiler Phases</span>
        {content && (
          <button
            type="button"
            onClick={copyPhaseOutput}
            title="Copy current phase output"
            style={{
              background: "none",
              border: "none",
              color: "#e2e8f0",
              fontSize: 13.5,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            {copied ? "✓ Copied" : "Copy"}
          </button>
        )}
      </div>

      <div className="phases-body">
        <div className="pipe-grid" role="tablist" aria-label="Compiler phases">
          {[STAGES.slice(0, 3), STAGES.slice(3, 6)].map((row, r) => (
            <div className="pipe-row" key={r}>
              {row.map((s, i) => {
                const idx = r * 3 + i;
                const state = getStageState(s, data, errorPhase);
                const isActive = s.id === activeStage.id;
                const noOpt =
                  s.id === "opt" &&
                  content !== undefined &&
                  data?.optimize &&
                  typeof data.optimize === "object" &&
                  !(Array.isArray(data.optimize.details) && data.optimize.details.length > 0);

                let mark = idx + 1;
                if (state === "ok" && !noOpt) mark = "✓";
                else if (state === "error") mark = "!";

                const cls = [
                  "pipe-node",
                  state === "ok" ? "ok" : state === "error" ? "error" : state === "skipped" ? "skipped" : "",
                  isActive ? "active" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <div className="pipe-cell" key={s.id}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={cls}
                      onClick={() => setActive(s.keys.includes(active) ? active : s.keys[0])}
                    >
                      <span className="pipe-num">{mark}</span>
                      <span className="pipe-text">
                        <span className="pipe-label">{s.label}</span>
                        <span className="pipe-sub">{s.sub}</span>
                      </span>
                    </button>
                    {i < 2 && (
                      <span
                        className={`pipe-link ${state === "ok" ? "ok" : state === "error" ? "error" : ""}`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {banner}

        {errorLines.length > 0 && (
          <div className="msg-list err">
            {errorLines.map((l, i) => (
              <div className="msg-row" key={i}>
                <span className="msg-loc">{(l.match(/\d+:\d+/) || ["—"])[0]}</span>
                <span>{l}</span>
              </div>
            ))}
          </div>
        )}

        <div className="phase-body" key={active} role="tabpanel" aria-label={activeLabel}>
          {!content ? (
            <div className="empty">
              <div className="empty-icon">▶</div>
              No output yet. Click <strong>Run</strong> (Ctrl + Enter).
            </div>
          ) : (
            <>
              {activeStage.subs && (
                <div className="mini-btns">
                  {activeStage.keys.map((k, i) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setActive(k)}
                      style={
                        active === k
                          ? { color: "var(--accent)", borderColor: "var(--accent-border)" }
                          : undefined
                      }
                    >
                      {activeStage.subs[i]}
                    </button>
                  ))}
                </div>
              )}

              {active === "tokens" ? (
                <LexicalView content={content} />
              ) : active === "parse" ? (
                <CodeBlock content={content} />
              ) : active === "ast" ? (
                <AstView content={content} />
              ) : active === "symbols" ? (
                <SymbolsView content={content} />
              ) : active === "semantic" ? (
                <CodeBlock content={content} />
              ) : active === "tac" ? (
                <CodeBlock content={content} mode="tac" />
              ) : active === "optimize" ? (
                <OptimizationView content={content} />
              ) : (
                <AssemblyView content={content} />
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}