// lib/compiler/codegen.js
// Phase 6: Code Generation
// Input: optimized TAC instruction list -> Output: { lines, stats }
// Target: x86-style assembly (shudhu dekhanor jonno, real assemble hoy na)

import { instrToString } from "./tac.js";

const ARITH = { "+": "ADD", "-": "SUB", "*": "IMUL", "&": "AND", "|": "OR", "^": "XOR" };
const SETCC = { "<": "SETL", ">": "SETG", "<=": "SETLE", ">=": "SETGE", "==": "SETE", "!=": "SETNE" };

export function generateCode(tac) {
  const text = [];
  const strings = new Map(); // string literal -> data label
  let instrCount = 0;
  let funcCount = 0;
  let lastWasRet = false;

  // string literal hole data section er label e convert kori
  function opnd(x) {
    if (typeof x === "string" && x.startsWith('"')) {
      if (!strings.has(x)) strings.set(x, `str${strings.size}`);
      return `OFFSET ${strings.get(x)}`;
    }
    return String(x);
  }

  function ins(s) {
    text.push("    " + s);
    instrCount++;
  }

  function epilogue() {
    ins("POP EBP");
    ins("RET");
  }

  for (const t of tac) {
    const a = opnd(t.arg1);
    const b = opnd(t.arg2);
    const r = t.result;

    // ---------- structure ----------
    if (t.op === "func") {
      funcCount++;
      text.push(`${r}:`);
      if (t.arg1) {
        const names = t.arg1.split(", ");
        text.push(`    ; parameters: ${names.map((n, i) => `${n} = [EBP+${8 + i * 4}]`).join(", ")}`);
      }
      ins("PUSH EBP");
      ins("MOV EBP, ESP");
      lastWasRet = false;
      continue;
    }
    if (t.op === "endfunc") {
      if (!lastWasRet) epilogue();
      text.push("");
      continue;
    }
    if (t.op === "class") { text.push(`; ===== class ${r} =====`); continue; }
    if (t.op === "endclass") { text.push(`; ===== end class ${r} =====`); text.push(""); continue; }
    if (t.op === "label") {
      text.push(`${r}:`);
      lastWasRet = false;
      continue;
    }

    // original TAC line comment hishebe
    text.push(`    ; ${instrToString(t)}`);
    lastWasRet = false;

    switch (t.op) {
      case "=":
        ins(`MOV EAX, ${a}`);
        ins(`MOV ${r}, EAX`);
        break;

      case "goto":
        ins(`JMP ${r}`);
        break;
      case "ifFalse":
        ins(`MOV EAX, ${a}`);
        ins("CMP EAX, 0");
        ins(`JE ${r}`);
        break;
      case "ifTrue":
        ins(`MOV EAX, ${a}`);
        ins("CMP EAX, 0");
        ins(`JNE ${r}`);
        break;

      case "param":
        ins(`PUSH ${a}`);
        break;
      case "call": {
        ins(`CALL ${t.arg1}`);
        if (t.arg2 > 0) ins(`ADD ESP, ${t.arg2 * 4}`);
        if (r) ins(`MOV ${r}, EAX`);
        break;
      }
      case "return":
        if (t.arg1 !== null && t.arg1 !== undefined) ins(`MOV EAX, ${a}`);
        epilogue();
        lastWasRet = true;
        break;

      case "cast":
        ins(`MOV EAX, ${a}`);
        ins(`CVT EAX, (${t.type})`);
        ins(`MOV ${r}, EAX`);
        break;

      // array / pointer
      case "=[]":
        ins(`MOV ECX, ${b}`);
        ins(`MOV EAX, [${t.arg1} + ECX*4]`);
        ins(`MOV ${r}, EAX`);
        break;
      case "[]=":
        ins(`MOV ECX, ${b}`);
        ins(`MOV EAX, ${r}`);
        ins(`MOV [${t.arg1} + ECX*4], EAX`);
        break;
      case "*=":
        ins(`MOV EAX, ${r}`);
        ins(`MOV EBX, ${a}`);
        ins("MOV [EBX], EAX");
        break;
      case "alloc":
        ins(`ALLOC ${r}${t.arg1}`);
        break;
      case "new":
        ins(`CALL __new_${t.arg1}`);
        if (t.arg2 > 0) ins(`ADD ESP, ${t.arg2 * 4}`);
        ins(`MOV ${r}, EAX`);
        break;
      case "newarray":
        ins(`CALL __newarray_${t.arg1}`);
        ins(`MOV ${r}, EAX`);
        break;
      case "length":
        ins(`MOV EAX, LENGTH(${t.arg1})`);
        ins(`MOV ${r}, EAX`);
        break;

      default: {
        // unary: u- u! u~ u& u*
        if (t.op.length === 2 && t.op[0] === "u") {
          const u = t.op[1];
          if (u === "&") {
            ins(`LEA EAX, [${t.arg1}]`);
          } else if (u === "*") {
            ins(`MOV EBX, ${a}`);
            ins("MOV EAX, [EBX]");
          } else {
            ins(`MOV EAX, ${a}`);
            if (u === "-") ins("NEG EAX");
            else if (u === "~") ins("NOT EAX");
            else if (u === "!") {
              ins("CMP EAX, 0");
              ins("SETE AL");
              ins("MOVZX EAX, AL");
            }
          }
          ins(`MOV ${r}, EAX`);
          break;
        }

        // binary
        if (ARITH[t.op]) {
          ins(`MOV EAX, ${a}`);
          ins(`${ARITH[t.op]} EAX, ${b}`);
          ins(`MOV ${r}, EAX`);
        } else if (t.op === "/" || t.op === "%") {
          ins(`MOV EAX, ${a}`);
          ins("CDQ");
          ins(`MOV EBX, ${b}`);
          ins("IDIV EBX");
          ins(`MOV ${r}, ${t.op === "/" ? "EAX" : "EDX"}`);
        } else if (t.op === "<<" || t.op === ">>") {
          ins(`MOV EAX, ${a}`);
          ins(`MOV ECX, ${b}`);
          ins(`${t.op === "<<" ? "SHL" : "SAR"} EAX, CL`);
          ins(`MOV ${r}, EAX`);
        } else if (SETCC[t.op]) {
          ins(`MOV EAX, ${a}`);
          ins(`CMP EAX, ${b}`);
          ins(`${SETCC[t.op]} AL`);
          ins("MOVZX EAX, AL");
          ins(`MOV ${r}, EAX`);
        } else {
          ins(`; unsupported op '${t.op}'`);
        }
      }
    }
  }

  // data section: string literal gulo
  const data = [];
  for (const [lit, label] of strings) data.push(`${label}: DB ${lit}, 0`);

  return {
    lines: text,
    data,
    stats: { instructions: instrCount, functions: funcCount, strings: strings.size },
  };
}

// UI er jonno text format
export function formatCodegenResult({ lines, data, stats }) {
  if (lines.length === 0) return "GENERATED ASSEMBLY (x86-style)\n\n(no executable code)";

  let out = "GENERATED ASSEMBLY (x86-style, for demonstration)\n";
  out += "-".repeat(48) + "\n";
  if (data.length) {
    out += ".data\n" + data.map((d) => "    " + d).join("\n") + "\n\n";
  }
  out += ".text\n" + lines.join("\n").trimEnd();
  out +=
    `\n\nAssembly instructions: ${stats.instructions} | ` +
    `Functions: ${stats.functions} | String literals: ${stats.strings}`;
  return out;
}