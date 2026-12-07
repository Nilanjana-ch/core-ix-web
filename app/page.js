"use client";
import { useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import PhaseTabs from "../components/PhaseTabs";
import { tokenize, formatLexResult } from "../lib/compiler/lexer";
import { parse, formatSyntaxResult } from "../lib/compiler/parser";
import { analyze, formatSemanticResult } from "../lib/compiler/semantic";
import { generateTAC, formatTACResult } from "../lib/compiler/tac";
import { optimize, formatOptimizeResult } from "../lib/compiler/optimizer";
import { generateCode, formatCodegenResult } from "../lib/compiler/codegen";

const TEMPLATES = {
  c: `#include <stdio.h>\n\nint main() {\n    printf("Hello, C!\\n");\n    return 0;\n}\n`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, C++!" << endl;\n    return 0;\n}\n`,
  java: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, Java!");\n    }\n}\n`,
};

export default function Home() {
  const [language, setLanguage] = useState("c");
  const [code, setCode] = useState(TEMPLATES.c);
  const [stdin, setStdin] = useState("");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [phases, setPhases] = useState(null);
  const [statuses, setStatuses] = useState(null)
  const [results, setResults] = useState(null);

  const editorRef = useRef(null);
  const monacoRef = useRef(null);

  function onMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;
  }

  function showMarkers(items) {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel();
    const lineCount = model.getLineCount();

    const markers = items.map((it) => {
      const line = Math.min(Math.max(it.line || 1, 1), lineCount);
      const startColumn = it.col || 1;
      return {
        severity: it.severity === "warning" ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
        message: it.message,
        startLineNumber: line,
        endLineNumber: line,
        startColumn: it.col ? startColumn : 1,
        endColumn: it.col ? startColumn + 1 : model.getLineMaxColumn(line),
      };
    });
    monaco.editor.setModelMarkers(model, "compiler", markers);
  }

  function clearMarkers() {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (editor && monaco) monaco.editor.setModelMarkers(editor.getModel(), "compiler", []);
  }

  function changeLanguage(lang) {
    setLanguage(lang);
    setCode(TEMPLATES[lang]);
    clearMarkers();
  }

  async function run() {
    setLoading(true);
    setOutput("Running...");

    // ---------- Compiler phases ----------
    const lexResult = tokenize(code);
    const parseResult = parse(lexResult.tokens);

    const hasFrontErrors = lexResult.errors.length > 0 || parseResult.errors.length > 0;
    const semResult = hasFrontErrors ? null : analyze(parseResult.ast, { language });

    const hasErrors = !semResult || semResult.errors.length > 0;
    const tacResult = hasErrors ? null : generateTAC(parseResult.ast);
    const optResult = tacResult ? optimize(tacResult.code) : null;
    const genResult = optResult ? generateCode(optResult.code) : null;

    setPhases({
      lexical: formatLexResult(lexResult),
      syntax: formatSyntaxResult(parseResult),
      semantic: semResult
        ? formatSemanticResult(semResult)
        : "Semantic analysis skipped: fix the lexical/syntax errors first.",
      tac: tacResult
        ? formatTACResult(tacResult)
        : "Intermediate code generation skipped: fix the errors in the previous phases first.",
      optimize: optResult
        ? formatOptimizeResult(tacResult.code, optResult)
        : "Optimization skipped: fix the errors in the previous phases first.",
      codegen: genResult
        ? formatCodegenResult(genResult)
        : "Code generation skipped: fix the errors in the previous phases first.",
    });

    setStatuses({
      lexical: lexResult.errors.length ? "error" : "ok",
      syntax: parseResult.errors.length ? "error" : "ok",
      semantic: semResult
        ? semResult.errors.length ? "error" : semResult.warnings.length ? "warn" : "ok"
        : "skipped",
      tac: tacResult ? "ok" : "skipped",
      optimize: optResult ? "ok" : "skipped",
      codegen: genResult ? "ok" : "skipped",
    });
    setResults({
      lex: lexResult,
      parse: parseResult,
      sem: semResult,
      tac: tacResult,
      opt: optResult,
      gen: genResult,
    });

    // editor-e error/warning mark
    showMarkers([
      ...lexResult.errors,
      ...parseResult.errors,
      ...(semResult ? semResult.errors : []),
      ...(semResult ? semResult.warnings : []),
    ]);

    // ---------- Real run (Judge0) ----------
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code, stdin }),
      });
      const d = await res.json();
      if (d.error) {
        setOutput(d.error);
      } else {
        let text = d.compileOutput || d.stderr || d.stdout || "";
        if (d.status && d.status.includes("NZEC") && !d.stderr) {
          text += `\n(Program finished. main returned exit code ${d.exitCode})`;
        }
        setOutput(text.trim() || `(${d.status})`);
      }
    } catch {
      setOutput("Request failed. Please check your connection and try again.");
    }
    setLoading(false);
  }

    return (
    <main style={{ padding: 16, maxWidth: 1280, margin: "0 auto" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 40, height: 40, borderRadius: 12,
              background: "var(--grad)", display: "grid", placeItems: "center",
              fontWeight: 800, color: "#07101c", fontSize: 18,
              boxShadow: "0 6px 20px rgba(139,92,246,0.4)",
            }}
          >
            {"</>"}
          </div>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>
              Core<span style={{ background: "var(--grad)", WebkitBackgroundClip: "text", color: "transparent" }}>IX</span>
              <span style={{ color: "var(--muted)", fontWeight: 500 }}> Compiler Lab</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>C · C++ · Java &nbsp;|&nbsp; 6 compiler phases</div>
          </div>
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", border: "1px solid var(--border)", padding: "6px 12px", borderRadius: 999 }}>
          <span className="live-dot" />Live
        </div>
      </header>

      <div className="toolbar">
        <div className="lang-pills">
          {[
            ["c", "C"],
            ["cpp", "C++"],
            ["java", "Java"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={`lang-pill ${language === id ? "active" : ""}`}
              onClick={() => changeLanguage(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="btn-run" onClick={run} disabled={loading}>
          {loading ? (<><span className="spinner" /> Running...</>) : "▶ Run"}
        </button>
      </div>

      <div className="workspace">
        <div className="card">
          <div className="card-title">
            main.{language === "cpp" ? "cpp" : language}
          </div>
          <Editor
            height="52vh"
            language={language}
            theme="vs-dark"
            value={code}
            onMount={onMount}
            onChange={(v) => {
              setCode(v || "");
              clearMarkers();
            }}
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              padding: { top: 12 },
              scrollBeyondLastLine: false,
              fontFamily: "var(--font-mono), monospace",
            }}
          />
        </div>

        <div className="side">
          <div className="card">
            <div className="card-title">Input (stdin)</div>
            <textarea
              className="io-box"
              rows={5}
              placeholder="Enter program input here..."
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
            />
          </div>
          <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <div className="card-title">Output</div>
            <pre
              className={`out-box ${/error|fail/i.test(output) ? "err" : ""}`}
            >
              {output || "Output will appear here after you run your code"}
            </pre>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-title">Compiler Phases</div>
        <div style={{ padding: 12 }}>
<PhaseTabs results={results} statuses={statuses} loading={loading} />        </div>
      </div>
    </main>
  );
}