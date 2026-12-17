"use client";
import { useState } from "react";
import Editor from "@monaco-editor/react";

const FILE_NAMES = { c: "main.c", cpp: "main.cpp", java: "Main.java" };

const OPTIONS = {
  fontSize: 14,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  lineHeight: 22,
  minimap: { enabled: false },
  tabSize: 4,
  insertSpaces: true,
  scrollBeyondLastLine: false,
  automaticLayout: true,
  padding: { top: 14, bottom: 14 },
  renderLineHighlight: "line",
  smoothScrolling: true,
  fixedOverflowWidgets: true,
  overviewRulerLanes: 0,
  hideCursorInOverviewRuler: true,
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
};

function defineTheme(monaco) {
  monaco.editor.defineTheme("corex", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "7cb7ff" },
      { token: "string", foreground: "ce9178" },
      { token: "number", foreground: "b5cea8" },
      { token: "comment", foreground: "6b7c8c", fontStyle: "italic" },
    ],
    colors: {
      "editor.background": "#080c0f",
      "editor.foreground": "#e6edf3",
      "editor.lineHighlightBackground": "#0d1317",
      "editor.selectionBackground": "#34d39933",
      "editorLineNumber.foreground": "#556578",
      "editorLineNumber.activeForeground": "#e6edf3",
      "editorCursor.foreground": "#6ee7b7",
      "editorWidget.background": "#11181e",
      "editorWidget.border": "#2a3946",
      "editorIndentGuide.background1": "#1a242d",
    },
  });
}

export default function CodeEditor({ language, value, onChange }) {
  const [pos, setPos] = useState({ line: 1, column: 1 });
  const [copied, setCopied] = useState(false);
  const monacoLang = { c: "c", cpp: "cpp", java: "java" }[language];

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(value ?? "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="card editor-card">
      <div className="card-title">
        <span>{FILE_NAMES[language] ?? "main.c"}</span>
        <button
          type="button"
          onClick={copyCode}
          aria-label="Copy code"
          title={copied ? "Copied" : "Copy"}
          style={{
            background: "none",
            border: "none",
            color: copied ? "var(--accent)" : "var(--muted)",
            cursor: "pointer",
            display: "grid",
            placeItems: "center",
            padding: 2,
          }}
        >
          {copied ? (
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
              <path d="M3 7.5 6.2 11 12 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
              <rect x="5" y="5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10 5V3.5A1.5 1.5 0 0 0 8.5 2h-5A1.5 1.5 0 0 0 2 3.5v5A1.5 1.5 0 0 0 3.5 10H5" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          )}
        </button>
      </div>

      <div className="editor-body">
        <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
          <div style={{ position: "absolute", inset: 0 }}>
            <Editor
              height="100%"
              theme="corex"
              language={monacoLang}
              value={value}
              onChange={(v) => onChange(v ?? "")}
              beforeMount={defineTheme}
              onMount={(editor) => {
                const p = editor.getPosition();
                if (p) setPos({ line: p.lineNumber, column: p.column });
                editor.onDidChangeCursorPosition((e) => {
                  setPos({ line: e.position.lineNumber, column: e.position.column });
                });
              }}
              options={OPTIONS}
            />
          </div>
        </div>
      </div>

      <div className="editor-footer">
        <span>Ln {pos.line}, Col {pos.column}</span>
        <span className="editor-footer-right">
          <span>Spaces: 4</span>
          <span>UTF-8</span>
        </span>
      </div>
    </div>
  );
}