"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import CodeEditor from "../components/codeeditor";
import PhaseTabs from "../components/PhaseTabs";

const SAMPLES = {
  c: [
    {
      id: "hello",
      name: "Hello World",
      code: `#include <stdio.h>\n\nint main() {\n    printf("Hello, World!\\n");\n    return 0;\n}\n`,
    },
    {
      id: "loop",
      name: "Loop & Sum",
      code: `#include <stdio.h>\n\nint main() {\n    int sum = 0;\n    for (int i = 1; i <= 5; i++) {\n        sum = sum + i;\n    }\n    printf("Sum = %d\\n", sum);\n    return 0;\n}\n`,
    },
    {
      id: "func",
      name: "Condition & Logic",
      code: `#include <stdio.h>\n\nint main() {\n    int a = 15, b = 25;\n    if (a < b) {\n        printf("%d is smaller\\n", a);\n    } else {\n        printf("%d is smaller\\n", b);\n    }\n    return 0;\n}\n`,
    },
  ],
  cpp: [
    {
      id: "hello",
      name: "Hello World",
      code: `#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, World!" << endl;\n    return 0;\n}\n`,
    },
    {
      id: "loop",
      name: "Loop & Arithmetic",
      code: `#include <iostream>\nusing namespace std;\n\nint main() {\n    int total = 0;\n    for (int i = 1; i <= 5; i++) {\n        total += i * 2;\n    }\n    cout << "Total: " << total << endl;\n    return 0;\n}\n`,
    },
  ],
  java: [
    {
      id: "hello",
      name: "Hello World",
      code: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, World!");\n    }\n}\n`,
    },
    {
      id: "loop",
      name: "Loop & Sum",
      code: `public class Main {\n    public static void main(String[] args) {\n        int sum = 0;\n        for (int i = 1; i <= 5; i++) {\n            sum += i;\n        }\n        System.out.println("Sum: " + sum);\n    }\n}\n`,
    },
  ],
};

const LANGUAGES = [
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "java", label: "Java" },
];

export default function Home() {
  const [language, setLanguage] = useState("c");
  const [sampleId, setSampleId] = useState("hello");
  const [code, setCode] = useState(SAMPLES.c[0].code);
  const [stdin, setStdin] = useState("");
  const [output, setOutput] = useState("");
  const [exitCode, setExitCode] = useState(null);
  const [phases, setPhases] = useState(null);
  const [loading, setLoading] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [elapsed, setElapsed] = useState(null);
  const [langOpen, setLangOpen] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const langRef = useRef(null);
  const sampleRef = useRef(null);
  const workspaceRef = useRef(null);
  const toastTimer = useRef(null);

  const [sideWidth, setSideWidth] = useState(null);
  const [dragging, setDragging] = useState(false);

  const MIN_SIDE = 320;
  const MIN_EDITOR = 320;

  const notify = useCallback((msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  function clampSide(w) {
    const total = workspaceRef.current?.getBoundingClientRect().width ?? 1200;
    const max = Math.max(MIN_SIDE, total - MIN_EDITOR - 12);
    return Math.min(Math.max(w, MIN_SIDE), max);
  }

  function onResizeStart(e) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }

  function onResizeMove(e) {
    if (!dragging) return;
    const rect = workspaceRef.current.getBoundingClientRect();
    setSideWidth(clampSide(rect.right - e.clientX - 6));
  }

  function onResizeEnd(e) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  }

  function onResizeKey(e) {
    const current =
      sideWidth ?? e.currentTarget.parentElement.querySelector(".side-pane").getBoundingClientRect().width;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSideWidth(clampSide(current + 24));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSideWidth(clampSide(current - 24));
    }
  }

  function changeLanguage(lang) {
    setLanguage(lang);
    const first = SAMPLES[lang][0];
    setSampleId(first.id);
    setCode(first.code);
    setLangOpen(false);
    notify(`Switched to ${LANGUAGES.find((l) => l.id === lang)?.label}`);
  }

  function selectSample(sample) {
    setSampleId(sample.id);
    setCode(sample.code);
    setSampleOpen(false);
    notify(`Loaded "${sample.name}"`);
  }

  const runCode = useCallback(async () => {
    setLoading(true);
    setPanelOpen(true);
    setOutput("Running...");
    setExitCode(null);
    const started = performance.now();
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code, stdin }),
      });
      const data = await res.json();
      const out = data.output ?? "";
      setOutput(out);
      setPhases(data.phases ?? null);

      const hasErr =
        !res.ok ||
        data.error ||
        /error:/i.test(out) ||
        JSON.stringify(data.phases ?? {}).includes("error");
      setExitCode(hasErr ? 1 : 0);

      const sec = ((performance.now() - started) / 1000).toFixed(2);
      setElapsed(performance.now() - started);
      notify(hasErr ? "Compilation finished with errors" : `Compiled & ran in ${sec}s`);
    } catch (e) {
      setOutput("Error: " + e.message);
      setExitCode(1);
      setElapsed(performance.now() - started);
      notify("Execution failed");
    }
    setLoading(false);
  }, [language, code, stdin, notify]);

  useEffect(() => {
    function onKey(e) {
      // Ctrl + J
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setPanelOpen((open) => !open);
        return;
      }

      // Ctrl + Enter
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        if (loading) return;
        e.preventDefault();
        runCode();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, runCode]);

  useEffect(() => {
    function onDoc(e) {
      if (!langRef.current?.contains(e.target)) setLangOpen(false);
      if (!sampleRef.current?.contains(e.target)) setSampleOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const isErr = exitCode === 1 && !loading;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo" aria-hidden="true">
            &lt;/&gt;
          </div>
          <div>
            <div className="brand-title">
              CoreIX <span>Compiler Lab</span>
            </div>
            <div className="brand-sub">C · C++ · Java &nbsp;|&nbsp; 8 compiler phases</div>
          </div>
        </div>

        <div className="live-badge">
          <span className="live-dot" />
          Live
        </div>
      </header>

      <div className="toolbar">
        <div className="lang-pills" role="tablist" aria-label="Language">
          {LANGUAGES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={language === item.id}
              className={`lang-pill${language === item.id ? " active" : ""}`}
              onClick={() => changeLanguage(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn-run"
          onClick={runCode}
          disabled={loading}
          aria-keyshortcuts="Control+Enter"
          title="Run (Ctrl + Enter)"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            <path d="M3 1.8v8.4c0 .6.7 1 1.2.6l6.2-4.2c.5-.3.5-.9 0-1.2L4.2 1.2C3.7.8 3 1.2 3 1.8Z" />
          </svg>
          {loading ? "Running" : "Run"}
        </button>
      </div>

      <div
        ref={workspaceRef}
        className="main-grid"
        style={!panelOpen ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}
      >
        <section className="editor-pane" style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <CodeEditor language={language} value={code} onChange={setCode} />
        </section>

        {panelOpen && (
          <aside id="side-panel" className="right-column">
            <PhaseTabs data={phases} busy={loading} onNotify={notify} />

            <div className="io-grid">
              <div className="card">
                <div className="card-title">
                  <span>Input (stdin)</span>
                  <button
                    type="button"
                    onClick={() => setStdin("")}
                    disabled={!stdin}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--muted)",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: stdin ? "pointer" : "default",
                      opacity: stdin ? 1 : 0.35,
                    }}
                  >
                    Clear
                  </button>
                </div>
                <textarea
                  className="io-box"
                  value={stdin}
                  onChange={(e) => setStdin(e.target.value)}
                  placeholder="Enter program input here..."
                  spellCheck={false}
                  aria-label="Input (stdin)"
                />
              </div>

              <div className="card">
                <div className="card-title">
                  <span>Output</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {exitCode != null && !loading && (
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          color: exitCode === 0 ? "var(--ok)" : "var(--err)",
                        }}
                      >
                        Exit {exitCode}
                      </span>
                    )}
                    {elapsed != null && !loading && (
                      <span className="mono dim" style={{ fontSize: 11 }}>
                        {(elapsed / 1000).toFixed(2)}s
                      </span>
                    )}
                    <span className={`out-status-dot${isErr ? " err" : ""}`} />
                  </span>
                </div>
                <pre className={`out-box${isErr ? " err" : ""}`}>
                  {output || <span className="dim">No output yet.</span>}
                  {loading && <span className="cursor-block" />}
                </pre>
              </div>
            </div>
          </aside>
        )}
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: 20,
            right: 22,
            zIndex: 50,
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "#0d1317",
            border: "1px solid var(--accent-border)",
            boxShadow: "0 12px 30px rgba(0,0,0,0.65)",
            color: "var(--text)",
            fontSize: 12.5,
            fontWeight: 600,
            padding: "8px 14px",
            borderRadius: 10,
          }}
        >
          <span className="live-dot" />
          {toast}
        </div>
      )}
    </main>
  );
}