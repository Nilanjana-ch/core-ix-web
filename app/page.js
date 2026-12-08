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

const COMPILER_BADGE = {
  c: "C (GCC)",
  cpp: "C++ (G++)",
  java: "Java (OpenJDK)",
};

export default function Home() {
  const [language, setLanguage] = useState("c");
  const [code, setCode] = useState(TEMPLATES.c);
  const [stdin, setStdin] = useState("");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [phases, setPhases] = useState(null);
  const [statuses, setStatuses] = useState(null);
  const [results, setResults] = useState(null);

  const editorRef = useRef(null);
  const monacoRef = useRef(null);

  function onMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;

    monaco.editor.defineTheme("coreix-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#080c0f",
        "editorGutter.background": "#080c0f",
        "editorLineNumber.foreground": "#475569",
        "editorLineNumber.activeForeground": "#94a3b8",
        "editor.lineHighlightBackground": "#0f171e",
      },
    });
    monaco.editor.setTheme("coreix-dark");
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

    showMarkers([
      ...lexResult.errors,
      ...parseResult.errors,
      ...(semResult ? semResult.errors : []),
      ...(semResult ? semResult.warnings : []),
    ]);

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

  const hasOutError = /error|fail/i.test(output);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">{"</>"}</div>
          <div>
            <div className="brand-title">
              CoreIX <span>Compiler Lab</span>
            </div>
            <div className="brand-sub">C · C++ · Java &nbsp;|&nbsp; 6 compiler phases</div>
          </div>
        </div>
        <div className="live-badge">
          <span className="live-dot" />
          Live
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
          {loading ? "Running..." : "▶ Run"}
        </button>
      </div>

      <div className="main-grid">
        <div className="card editor-card">
          <div className="card-title">
            <span>main.{language === "cpp" ? "cpp" : language}</span>
          </div>
          <div className="editor-body">
            <Editor
              height="100%"
              language={language}
              theme="coreix-dark"
              value={code}
              onMount={onMount}
              onChange={(v) => {
                setCode(v || "");
                clearMarkers();
              }}
              options={{
                fontSize: 14,
                minimap: { enabled: false },
                padding: { top: 14 },
                scrollBeyondLastLine: false,
                fontFamily: "var(--font-mono), monospace",
                renderLineHighlight: "line",
              }}
            />
          </div>
          <div className="editor-footer">
            <span>Minimal editor telemetry</span>
            <div className="editor-footer-right">
              <span>UTF-8</span>
              <span>{COMPILER_BADGE[language]}</span>
            </div>
          </div>
        </div>

        <div className="right-column">
          <div className="card phases-card">
            <div className="card-title">
              <span>Compiler Phases</span>
            </div>
            <div className="phases-body">
              <PhaseTabs results={results} statuses={statuses} loading={loading} />
            </div>
          </div>

          <div className="io-grid">
            <div className="card">
              <div className="card-title">
                <span>Input (stdin)</span>
              </div>
              <textarea
                className="io-box"
                placeholder="Enter program input here..."
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
              />
            </div>

            <div className="card">
              <div className="card-title">
                <span>Output</span>
                <span className={`out-status-dot ${hasOutError ? "err" : ""}`} />
              </div>
              <pre className={`out-box ${hasOutError ? "err" : ""}`}>
                {output || "Output will appear here after you run your code"}
                {output && !loading && <span className="cursor-block" />}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}