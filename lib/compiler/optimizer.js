// lib/compiler/optimizer.js
// Phase 5: Optimization
// Input: TAC instruction list (tac.js theke) -> Output: { code, stats }

import { formatTAC } from "./tac.js";

const BINARY = new Set(["+", "-", "*", "/", "%", "<", ">", "<=", ">=", "==", "!=", "&", "|", "^", "<<", ">>"]);
const UNARY = new Set(["u-", "u!", "u~"]);
// jei instruction e "result" ekta variable define kore na
const NO_DEF = new Set(["label", "goto", "ifFalse", "ifTrue", "[]=", "*=", "param", "return", "func", "endfunc", "class", "endclass"]);
// side effect nai, tai result unused hole delete kora jay
const PURE = new Set([...BINARY, ...UNARY, "=", "cast", "=[]"]);
const BOUNDARY = new Set(["label", "func", "endfunc", "class", "endclass"]);

const isNum = (s) => typeof s === "string" && /^-?\d+(\.\d+)?$/.test(s);
const isIdent = (s) => typeof s === "string" && /^[A-Za-z_]\w*$/.test(s);
const isInt32 = (n) => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647;

function fmt(r, isFloat) {
  if (!Number.isFinite(r)) return null;
  if (isFloat) {
    const s = String(parseFloat(r.toPrecision(12)));
    return s.includes(".") || s.includes("e") ? s : s + ".0";
  }
  return String(r);
}

// duto constant er operation compute kore (na parle null)
function fold(op, a, b) {
  const isFloat = a.includes(".") || b.includes(".");
  const x = Number(a);
  const y = Number(b);
  switch (op) {
    case "+": return fmt(x + y, isFloat);
    case "-": return fmt(x - y, isFloat);
    case "*": return fmt(x * y, isFloat);
    case "/":
      if (y === 0) return null; // zero diye bhag fold kori na
      return fmt(isFloat ? x / y : Math.trunc(x / y), isFloat);
    case "%":
      if (y === 0 || isFloat) return null;
      return fmt(x % y, false);
    case "<": return x < y ? "1" : "0";
    case ">": return x > y ? "1" : "0";
    case "<=": return x <= y ? "1" : "0";
    case ">=": return x >= y ? "1" : "0";
    case "==": return x === y ? "1" : "0";
    case "!=": return x !== y ? "1" : "0";
    case "&": case "|": case "^": case "<<": case ">>": {
      if (isFloat || !isInt32(x) || !isInt32(y)) return null;
      if ((op === "<<" || op === ">>") && (y < 0 || y > 31)) return null;
      const r = op === "&" ? x & y : op === "|" ? x | y : op === "^" ? x ^ y : op === "<<" ? x << y : x >> y;
      return String(r);
    }
    default: return null;
  }
}

function foldUnary(op, a) {
  const x = Number(a);
  if (op === "u-") return fmt(-x, a.includes("."));
  if (op === "u!") return x === 0 ? "1" : "0";
  if (op === "u~") return a.includes(".") || !isInt32(x) ? null : String(~x);
  return null;
}

// x+0, x*1 ityadi: ekta operand return kore (ba null)
function simplify(op, a, b) {
  if (op === "+") { if (b === "0") return a; if (a === "0") return b; }
  if (op === "-" && b === "0") return a;
  if (op === "*") {
    if (b === "1") return a;
    if (a === "1") return b;
    if (a === "0" || b === "0") return "0";
  }
  if (op === "/" && b === "1") return a;
  return null;
}

// kon kon field e propagation chalano jabe
function operandKeys(op) {
  if (BINARY.has(op)) return ["arg1", "arg2"];
  if (op === "[]=") return ["arg2", "result"];
  if (op === "=[]") return ["arg2"];
  if (op === "*=") return ["result"];
  if (op === "=" || op === "cast" || op === "param" || op === "return" ||
      op === "ifFalse" || op === "ifTrue" || UNARY.has(op)) return ["arg1"];
  return [];
}

// cin >> x er param x reference, tai oikhane constant boshano jabe na
function feedsInput(code, i) {
  for (let j = i + 1; j < code.length; j++) {
    if (code[j].op === "call") return /cin$/.test(String(code[j].arg1));
  }
  return false;
}

// ---------- Pass 1: folding + propagation ----------
function foldAndPropagate(code, stats) {
  const out = [];
  const known = new Map(); // variable -> constant ba onno variable

  const invalidate = (name) => {
    known.delete(name);
    for (const [k, v] of known) if (v === name) known.delete(k);
  };

  for (let i = 0; i < code.length; i++) {
    let ins = { ...code[i] };

    // block er shuru/shesh: ager knowledge fele dei (loop er jonno dorkar)
    if (BOUNDARY.has(ins.op)) {
      known.clear();
      out.push(ins);
      continue;
    }

    // 1. propagation: operand er jaygay known value boshai
    if (!(ins.op === "param" && feedsInput(code, i))) {
      for (const key of operandKeys(ins.op)) {
        const v = known.get(ins[key]);
        if (v !== undefined) { ins[key] = v; stats.propagated++; }
      }
    }

    // 2. folding / simplification
    if (BINARY.has(ins.op)) {
      if (isNum(ins.arg1) && isNum(ins.arg2)) {
        const r = fold(ins.op, ins.arg1, ins.arg2);
        if (r !== null) { ins = { op: "=", arg1: r, result: ins.result }; stats.folded++; }
      } else {
        const s = simplify(ins.op, ins.arg1, ins.arg2);
        if (s !== null) { ins = { op: "=", arg1: s, result: ins.result }; stats.simplified++; }
      }
    } else if (UNARY.has(ins.op) && isNum(ins.arg1)) {
      const r = foldUnary(ins.op, ins.arg1);
      if (r !== null) { ins = { op: "=", arg1: r, result: ins.result }; stats.folded++; }
    }

    // 3. condition constant hole branch fold
    if ((ins.op === "ifFalse" || ins.op === "ifTrue") && isNum(ins.arg1)) {
      const truthy = Number(ins.arg1) !== 0;
      const jumps = ins.op === "ifFalse" ? !truthy : truthy;
      stats.branches++;
      if (jumps) {
        out.push({ op: "goto", result: ins.result });
        known.clear();
      }
      continue; // jump na hole instruction ta delete
    }

    out.push(ins);

    // 4. jump hole knowledge shesh
    if (ins.op === "goto" || ins.op === "ifFalse" || ins.op === "ifTrue") {
      known.clear();
      continue;
    }
    // call/pointer store e kono variable bodle jete pare
    if (ins.op === "call" || ins.op === "*=" || ins.op === "[]=") known.clear();

    // 5. notun definition record kori
    const def = NO_DEF.has(ins.op) ? null : ins.result;
    if (def && isIdent(def)) {
      invalidate(def);
      if (ins.op === "=" && (isNum(ins.arg1) || isIdent(ins.arg1)) && ins.arg1 !== def) {
        known.set(def, ins.arg1);
      }
    }
  }
  return out;
}

// ---------- Pass 2: unreachable code ----------
function removeUnreachable(code, stats) {
  const out = [];
  let reachable = true;
  for (const ins of code) {
    if (BOUNDARY.has(ins.op)) reachable = true;
    if (!reachable) { stats.unreachable++; continue; }
    out.push(ins);
    if (ins.op === "goto" || ins.op === "return") reachable = false;
  }
  return out;
}

// ---------- Pass 3: goto L; L: ----------
function removeRedundantJumps(code, stats) {
  const out = [];
  for (let i = 0; i < code.length; i++) {
    const ins = code[i];
    if (ins.op === "goto") {
      let j = i + 1;
      let redundant = false;
      while (j < code.length && code[j].op === "label") {
        if (code[j].result === ins.result) { redundant = true; break; }
        j++;
      }
      if (redundant) { stats.jumps++; continue; }
    }
    out.push(ins);
  }
  return out;
}

// ---------- Pass 4: jei label e keu jump kore na ----------
function removeUnusedLabels(code, stats) {
  const used = new Set();
  for (const i of code) {
    if (i.op === "goto" || i.op === "ifFalse" || i.op === "ifTrue") used.add(i.result);
  }
  return code.filter((i) => {
    if (i.op === "label" && !used.has(i.result)) { stats.labels++; return false; }
    return true;
  });
}

// ---------- Pass 5: jei temp kono kaje lage na ----------
function removeDeadTemps(code, stats) {
  const seg = []; // prottek instruction kon function e (temp name function-e reset hoy)
  let s = 0;
  code.forEach((ins, idx) => {
    if (ins.op === "func") s++;
    seg[idx] = s;
  });
  const used = Array.from({ length: s + 1 }, () => new Set());
  const add = (sid, text) => {
    if (typeof text !== "string") return;
    for (const m of text.match(/[A-Za-z_]\w*/g) || []) used[sid].add(m);
  };
  code.forEach((ins, idx) => {
    add(seg[idx], ins.arg1);
    add(seg[idx], ins.arg2);
    if (ins.op === "[]=" || ins.op === "*=") add(seg[idx], ins.result);
  });
  return code.filter((ins, idx) => {
    if (PURE.has(ins.op) && /^t\d+$/.test(ins.result || "") && !used[seg[idx]].has(ins.result)) {
      stats.temps++;
      return false;
    }
    return true;
  });
}

// ============================================================
export function optimize(code) {
  const stats = {
    folded: 0, simplified: 0, propagated: 0, branches: 0,
    unreachable: 0, jumps: 0, labels: 0, temps: 0,
  };
  let cur = code.map((i) => ({ ...i }));

  // kono change na hoa porjonto bar bar chalai (max 20 round)
  for (let round = 0; round < 20; round++) {
    const before = JSON.stringify(cur);
    cur = foldAndPropagate(cur, stats);
    cur = removeUnreachable(cur, stats);
    cur = removeRedundantJumps(cur, stats);
    cur = removeUnusedLabels(cur, stats);
    cur = removeDeadTemps(cur, stats);
    if (JSON.stringify(cur) === before) break;
  }
  return { code: cur, stats };
}

// UI er jonno text format
export function formatOptimizeResult(before, { code, stats }) {
  const line = "-".repeat(40);
  const total = Object.values(stats).reduce((a, b) => a + b, 0);

  let out = `BEFORE OPTIMIZATION (${before.length} instructions)\n${line}\n`;
  out += before.length ? formatTAC(before) : "(empty)";
  out += `\n\nAFTER OPTIMIZATION (${code.length} instructions)\n${line}\n`;
  out += code.length ? formatTAC(code) : "(empty)";

  out += "\n\nOPTIMIZATIONS APPLIED\n" + line + "\n";
  if (total === 0) {
    out += "No optimization opportunity found.";
  } else {
    out +=
      `Constant folding            : ${stats.folded}\n` +
      `Algebraic simplification    : ${stats.simplified}\n` +
      `Constant/copy propagation   : ${stats.propagated}\n` +
      `Constant branches removed   : ${stats.branches}\n` +
      `Unreachable code removed    : ${stats.unreachable}\n` +
      `Redundant jumps removed     : ${stats.jumps}\n` +
      `Unused labels removed       : ${stats.labels}\n` +
      `Dead temporaries removed    : ${stats.temps}\n` +
      `\nInstructions: ${before.length} -> ${code.length}`;
  }
  return out;
}