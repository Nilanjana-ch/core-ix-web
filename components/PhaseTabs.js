"use client";
import { useState } from "react";

const PHASES = [
  { id: "lexical", label: "1. Lexical" },
  { id: "syntax", label: "2. Syntax" },
  { id: "semantic", label: "3. Semantic" },
  { id: "tac", label: "4. Intermediate" },
  { id: "optimize", label: "5. Optimization" },
  { id: "codegen", label: "6. Code Gen" },
];

const BADGE = {
  ok: { icon: "✓", color: "#22c55e" },
  error: { icon: "✗", color: "#ef4444" },
  warn: { icon: "⚠", color: "#eab308" },
  skipped: { icon: "–", color: "#888" },
};

export default function PhaseTabs({ phases, statuses }) {
  const [active, setActive] = useState("lexical");
  const content = phases ? phases[active] : null;

  return (
    <div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {PHASES.map((p) => {
          const badge = statuses ? BADGE[statuses[p.id]] : null;
          return (
            <button
              key={p.id}
              onClick={() => setActive(p.id)}
              style={{
                padding: "8px 12px",
                border: "1px solid #444",
                borderBottom: active === p.id ? "2px solid #2563eb" : "1px solid #444",
                background: active === p.id ? "#2563eb" : "#222",
                color: "#fff",
                cursor: "pointer",
                display: "flex",
                gap: 6,
                alignItems: "center",
              }}
            >
              {p.label}
              {badge && (
                <span style={{ color: badge.color, fontWeight: "bold" }}>{badge.icon}</span>
              )}
            </button>
          );
        })}
      </div>

      <pre
        style={{
          background: "#111",
          color: "#ddd",
          padding: 12,
          minHeight: 200,
          maxHeight: 420,
          overflow: "auto",
          border: "1px solid #444",
          margin: 0,
          fontSize: 13,
        }}
      >
        {content || "Run chalale ekhane result dekhabe"}
      </pre>
    </div>
  );
}