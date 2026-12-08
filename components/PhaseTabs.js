"use client";
import { useState } from "react";
import { formatTAC } from "../lib/compiler/tac";

const PHASES = [
  { id: "lexical", label: "Lexical", sub: "tokens" },
  { id: "syntax", label: "Syntax", sub: "AST" },
  { id: "semantic", label: "Semantic", sub: "symbols" },
  { id: "tac", label: "Intermediate", sub: "TAC" },
  { id: "optimize", label: "Optimization", sub: "fold & prune" },
  { id: "codegen", label: "Code Gen", sub: "assembly" },
];

const ICON = { ok: "✓", error: "✗", warn: "!", skipped: "–" };

const CAT_COLOR = {
  Keyword: "#a78bfa",
  Identifier: "#22d3ee",
  Number: "#fbbf24",
  String: "#34d399",
  Char: "#34d399",
  Operator: "#f472b6",
  Delimiter: "#8b95a7",
  Preprocessor: "#fb923c",
};

const STAT_LABEL = {
  folded: "Constant folding",
  simplified: "Algebraic simplification",
  propagated: "Propagation",
  branches: "Constant branches",
  unreachable: "Unreachable code",
  jumps: "Redundant jumps",
  labels: "Unused labels",
  temps: "Dead temporaries",
};

function Empty({ children }) {
  return (
    <div className="empty">
      <div className="empty-icon">⚙</div>
      {children}
    </div>
  );
}

function Skipped() {
  return <Empty>Skipped. Fix the errors in the earlier phases and run again.</Empty>;
}

function ErrorList({ items, kind }) {
  if (!items.length) return null;
  return (
    <div className={`msg-list ${kind}`}>
      {items.map((e, i) => (
        <div className="msg-row" key={i}>
          <span className="msg-loc">
            Line {e.line}
            {e.col ? `:${e.col}` : ""}
          </span>
          <span>{e.message}</span>
        </div>
      ))}
    </div>
  );
}

function Banner({ ok, children }) {
  return <div className={`banner ${ok ? "ok" : "err"}`}>{children}</div>;
}

function Pipeline({ active, setActive, statuses, loading }) {
  const row1 = PHASES.slice(0, 3);
  const row2 = PHASES.slice(3, 6);

  const renderNode = (p, idx) => {
    const st = statuses ? statuses[p.id] : "idle";
    return (
      <button
        key={p.id}
        className={`pipe-node ${st} ${active === p.id ? "active" : ""}`}
        onClick={() => setActive(p.id)}
      >
        <span className="pipe-num">{st === "idle" ? idx + 1 : ICON[st]}</span>
        <span className="pipe-text">
          <span className="pipe-label">{p.label}</span>
          <span className="pipe-sub">{p.sub}</span>
        </span>
      </button>
    );
  };

  return (
    <div className={`pipe-grid ${loading ? "running" : ""}`}>
      <div className="pipe-row">
        {row1.map((p, i) => (
          <div className="pipe-cell" key={p.id}>
            {renderNode(p, i)}
            {i < 2 && <span className={`pipe-link ${statuses ? statuses[p.id] : "idle"}`} />}
          </div>
        ))}
      </div>
      <div className="pipe-row">
        {row2.map((p, i) => (
          <div className="pipe-cell" key={p.id}>
            {renderNode(p, i + 3)}
            {i < 2 && <span className={`pipe-link ${statuses ? statuses[p.id] : "idle"}`} />}
          </div>
        ))}
      </div>
    </div>
  );
}

function LexicalView({ r }) {
  const tokens = r.lex.tokens.filter((t) => t.type !== "EOF");
  return (
    <div>
      <Banner ok={r.lex.errors.length === 0}>
        {r.lex.errors.length === 0
          ? `${tokens.length} tokens, no lexical errors`
          : `${r.lex.errors.length} lexical error(s)`}
      </Banner>
      <ErrorList items={r.lex.errors} kind="err" />
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>#</th>
              <th>Line</th>
              <th>Col</th>
              <th>Category</th>
              <th>Type</th>
              <th>Lexeme</th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((t, i) => (
              <tr key={i}>
                <td className="dim">{i + 1}</td>
                <td>{t.line}</td>
                <td>{t.col}</td>
                <td>
                  <span
                    className="chip"
                    style={{
                      color: CAT_COLOR[t.category] || "#e5e9f0",
                      borderColor: (CAT_COLOR[t.category] || "#8b95a7") + "66",
                    }}
                  >
                    {t.category}
                  </span>
                </td>
                <td className="dim">{t.type}</td>
                <td className="mono">{t.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SemanticView({ r }) {
  if (!r.sem) return <Skipped />;
  const { errors, warnings, symbols } = r.sem;
  return (
    <div>
      <Banner ok={errors.length === 0}>
        {errors.length === 0
          ? `No semantic errors${warnings.length ? `, ${warnings.length} warning(s)` : ""}`
          : `${errors.length} semantic error(s), ${warnings.length} warning(s)`}
      </Banner>
      <ErrorList items={errors} kind="err" />
      <ErrorList items={warnings} kind="warn" />
      <div className="sub-title">Symbol Table ({symbols.length})</div>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Name</th>
              <th>Kind</th>
              <th>Type</th>
              <th>Scope</th>
              <th>Level</th>
              <th>Line</th>
            </tr>
          </thead>
          <tbody>
            {symbols.length === 0 && (
              <tr>
                <td colSpan={6} className="dim">
                  (no symbols declared)
                </td>
              </tr>
            )}
            {symbols.map((s, i) => (
              <tr key={i}>
                <td className="mono">{s.name}</td>
                <td>
                  <span className={`chip kind-${s.kind}`}>{s.kind}</span>
                </td>
                <td className="mono">{s.type}</td>
                <td className="dim">{s.scope}</td>
                <td>L{s.level}</td>
                <td>{s.line}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const isNode = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v) && typeof v.type === "string";

function AstNode({ node, label, depth, mode }) {
  const simple = [];
  const kids = [];
  for (const [k, v] of Object.entries(node)) {
    if (k === "type" || k === "line") continue;
    if (isNode(v)) kids.push([k, v]);
    else if (Array.isArray(v)) {
      if (!v.length) continue;
      if (v.every(isNode)) kids.push([k, v]);
      else simple.push(`${k}: [${v.join(", ")}]`);
    } else if (v !== null && v !== undefined) simple.push(`${k}: ${v}`);
  }

  const head = (
    <>
      {label && <span className="ast-key">{label}</span>}
      <span className="ast-type">{node.type}</span>
      {simple.length > 0 && <span className="ast-props">{simple.join(" · ")}</span>}
      <span className="ast-line">L{node.line}</span>
    </>
  );

  if (!kids.length) return <div className="ast-leaf">{head}</div>;

  const open = mode === "all" ? true : mode === "none" ? false : depth < 3;
  return (
    <details className="ast-node" open={open}>
      <summary>{head}</summary>
      <div className="ast-children">
        {kids.map(([k, v]) =>
          Array.isArray(v) ? (
            <div key={k}>
              <div className="ast-group">
                {k} [{v.length}]
              </div>
              {v.map((c, i) => (
                <AstNode key={i} node={c} label="" depth={depth + 1} mode={mode} />
              ))}
            </div>
          ) : (
            <AstNode key={k} node={v} label={k + ": "} depth={depth + 1} mode={mode} />
          )
        )}
      </div>
    </details>
  );
}

function SyntaxView({ r }) {
  const [mode, setMode] = useState("default");
  const [ver, setVer] = useState(0);
  const set = (m) => {
    setMode(m);
    setVer((v) => v + 1);
  };
  if (r.parse.errors.length) {
    return (
      <div>
        <Banner ok={false}>{r.parse.errors.length} syntax error(s). AST cannot be shown.</Banner>
        <ErrorList items={r.parse.errors} kind="err" />
      </div>
    );
  }
  return (
    <div>
      <div className="row-between">
        <Banner ok>No syntax errors. Abstract Syntax Tree:</Banner>
        <div className="mini-btns">
          <button onClick={() => set("all")}>Expand all</button>
          <button onClick={() => set("none")}>Collapse all</button>
        </div>
      </div>
      <div className="ast" key={ver}>
        <AstNode node={r.parse.ast} label="" depth={0} mode={mode} />
      </div>
    </div>
  );
}

function lineClass(l) {
  const t = l.trim();
  if (t.startsWith(";")) return "c-comment";
  if (/^[A-Za-z_]\w*:$/.test(t)) return "c-label";
  if (/^(function|end function|class|end class)\b/.test(t)) return "c-func";
  if (/^(goto|ifFalse|ifTrue|JMP|JE|JNE)\b/.test(t)) return "c-jump";
  return "";
}

function CodeView({ lines, asm }) {
  return (
    <div className="code">
      {lines.map((l, i) => {
        const cls = lineClass(l);
        let body = l || " ";
        if (asm && !cls) {
          const m = l.match(/^(\s*)([A-Z]+)(.*)$/);
          if (m) {
            body = (
              <>
                {m[1]}
                <span className="c-op">{m[2]}</span>
                {m[3]}
              </>
            );
          }
        }
        return (
          <div className="code-row" key={i}>
            <span className="code-no">{i + 1}</span>
            <span className={`code-txt ${cls}`}>{body}</span>
          </div>
        );
      })}
    </div>
  );
}

function TacView({ r }) {
  if (!r.tac) return <Skipped />;
  const lines = r.tac.code.length ? formatTAC(r.tac.code).split("\n") : ["(no executable statements)"];
  return (
    <div>
      <div className="chips">
        <span className="stat">{r.tac.code.length} instructions</span>
        <span className="stat">{r.tac.totalTemps} temporaries</span>
        <span className="stat">{r.tac.labelCount} labels</span>
      </div>
      <CodeView lines={lines} />
    </div>
  );
}

function OptView({ r }) {
  if (!r.opt || !r.tac) return <Skipped />;
  const before = r.tac.code;
  const after = r.opt.code;
  const applied = Object.entries(r.opt.stats).filter(([, v]) => v > 0);
  const saved = before.length - after.length;
  return (
    <div>
      <div className="chips">
        <span className="stat big">
          {before.length} → {after.length} instructions
          {saved > 0 ? ` (−${saved})` : ""}
        </span>
        {applied.length === 0 && <span className="stat">No optimization opportunity</span>}
        {applied.map(([k, v]) => (
          <span className="stat" key={k}>
            {STAT_LABEL[k]}: {v}
          </span>
        ))}
      </div>
      <div className="compare">
        <div>
          <div className="sub-title">Before</div>
          <CodeView lines={before.length ? formatTAC(before).split("\n") : ["(empty)"]} />
        </div>
        <div>
          <div className="sub-title">After</div>
          <CodeView lines={after.length ? formatTAC(after).split("\n") : ["(empty)"]} />
        </div>
      </div>
    </div>
  );
}

function CodegenView({ r }) {
  if (!r.gen) return <Skipped />;
  const { lines, data, stats } = r.gen;
  const all = [];
  if (data.length) {
    all.push("; ---- .data ----");
    data.forEach((d) => all.push("    " + d));
    all.push("");
  }
  all.push("; ---- .text ----");
  lines.forEach((l) => all.push(l));
  return (
    <div>
      <div className="chips">
        <span className="stat">{stats.instructions} assembly instructions</span>
        <span className="stat">{stats.functions} function(s)</span>
        <span className="stat">{stats.strings} string(s)</span>
        <span className="stat dim">x86-style, demonstration only</span>
      </div>
      <CodeView lines={all} asm />
    </div>
  );
}

export default function PhaseTabs({ results, statuses, loading }) {
  const [active, setActive] = useState("lexical");

  let body;
  if (!results) {
    body = <Empty>Click Run to inspect your code across all 6 compiler phases.</Empty>;
  } else if (active === "lexical") body = <LexicalView r={results} />;
  else if (active === "syntax") body = <SyntaxView r={results} />;
  else if (active === "semantic") body = <SemanticView r={results} />;
  else if (active === "tac") body = <TacView r={results} />;
  else if (active === "optimize") body = <OptView r={results} />;
  else body = <CodegenView r={results} />;

  return (
    <div className="phase-container">
      <Pipeline active={active} setActive={setActive} statuses={statuses} loading={loading} />
      <div className="phase-body" key={active}>
        {body}
      </div>
    </div>
  );
}