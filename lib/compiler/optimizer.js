function evalOp(op, a, b) {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "*") return a * b;
  if (op === "/") return b !== 0 ? Math.trunc(a / b) : null;
  if (op === "%") return b !== 0 ? a % b : null;
  return null;
}

function isPureEffectFree(stmt) {
  return !/\bcall\b|\bparam\b|\barg\b|\breturn\b|\bgoto\b|\bif\b|:$/.test(stmt);
}

function collectUsedVars(lines) {
  const used = new Set();
  for (const raw of lines) {
    const t = raw.trim();
    if (!t || t.startsWith("func ") || t === "endfunc" || t.startsWith("===")) continue;

    if (/^return\b/.test(t)) {
      const expr = t.replace(/^return\b/, "");
      for (const m of expr.matchAll(/\b([a-zA-Z_]\w*)\b/g)) used.add(m[1]);
      continue;
    }

    const eqIdx = t.indexOf("=");
    if (eqIdx !== -1 && !/^[!=<>]=/.test(t.slice(eqIdx))) {
      const rhs = t.slice(eqIdx + 1);
      for (const m of rhs.matchAll(/\b([a-zA-Z_]\w*)\b/g)) used.add(m[1]);
    } else {
      for (const m of t.matchAll(/\b([a-zA-Z_]\w*)\b/g)) used.add(m[1]);
    }
  }
  return used;
}

export function optimizeTAC(tacText = "") {
  const rawLines = (tacText || "")
    .split("\n")
    .map((l) => l.replace(/\r$/, ""))
    .filter((l) => !l.trim().startsWith("==="));

  const beforeBody = rawLines
    .map((l) => l.trim())
    .filter((t) => t && !t.startsWith("func ") && t !== "endfunc");

  if (!beforeBody.length) {
    return {
      before: rawLines.join("\n"),
      after: rawLines.join("\n"),
      beforeCount: 0,
      afterCount: 0,
      details: [],
    };
  }

  const consts = new Map();
  const details = [];
  const pass1 = [];

  for (const raw of rawLines) {
    const line = raw.trimEnd();
    const t = line.trim();

    if (!t) continue;
    if (t.startsWith("func ") || t === "endfunc") {
      consts.clear();
      pass1.push(line);
      continue;
    }

    const pad = line.match(/^\s*/)?.[0] ?? "";
    const bin = t.match(
      /^([a-zA-Z_]\w*)\s*=\s*([a-zA-Z_]\w*|-?\d+)\s*([+\-*/%])\s*([a-zA-Z_]\w*|-?\d+)$/
    );

    if (bin) {
      let [, dst, l, op, r] = bin;
      let prop = false;
      if (consts.has(l)) { l = String(consts.get(l)); prop = true; }
      if (consts.has(r)) { r = String(consts.get(r)); prop = true; }

      const ln = /^-?\d+$/.test(l) ? Number(l) : null;
      const rn = /^-?\d+$/.test(r) ? Number(r) : null;

      if (ln !== null && rn !== null) {
        const val = evalOp(op, ln, rn);
        if (val !== null) {
          consts.set(dst, val);
          details.push(`Constant folding: ${t} -> ${dst} = ${val}`);
          pass1.push(`${pad}${dst} = ${val}`);
          continue;
        }
      }
      if ((op === "+" || op === "-") && rn === 0) {
        consts.delete(dst);
        details.push(`Algebraic simplification: ${t} -> ${dst} = ${l}`);
        pass1.push(`${pad}${dst} = ${l}`);
        continue;
      }
      if ((op === "*" || op === "/") && rn === 1) {
        consts.delete(dst);
        details.push(`Algebraic simplification: ${t} -> ${dst} = ${l}`);
        pass1.push(`${pad}${dst} = ${l}`);
        continue;
      }
      if (op === "*" && (ln === 0 || rn === 0)) {
        consts.set(dst, 0);
        details.push(`Strength reduction: ${t} -> ${dst} = 0`);
        pass1.push(`${pad}${dst} = 0`);
        continue;
      }

      consts.delete(dst);
      const nextExpr = `${dst} = ${l} ${op} ${r}`;
      if (prop) details.push(`Constant propagation: ${t} -> ${nextExpr}`);
      pass1.push(`${pad}${nextExpr}`);
      continue;
    }

    const eq = t.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (eq && !t.includes("call ")) {
      const [, dst, rhsRaw] = eq;
      const rhs = rhsRaw.trim();
      if (/^-?\d+$/.test(rhs)) {
        consts.set(dst, Number(rhs));
      } else if (consts.has(rhs)) {
        const val = consts.get(rhs);
        consts.set(dst, val);
        details.push(`Constant propagation: ${t} -> ${dst} = ${val}`);
        pass1.push(`${pad}${dst} = ${val}`);
        continue;
      } else {
        consts.delete(dst);
      }
    }

    pass1.push(line);
  }

  const used = collectUsedVars(pass1);
  const afterLines = [];
  let pruned = 0;

  for (const line of pass1) {
    const t = line.trim();
    const tempAssign = t.match(/^(t\d+)\s*=\s*(.+)$/);
    if (tempAssign && isPureEffectFree(t) && !used.has(tempAssign[1])) {
      pruned++;
      continue;
    }
    afterLines.push(line);
  }

  if (pruned > 0) {
    details.push(`Dead code pruning: removed ${pruned} unused temporary instruction(s)`);
  }

  const afterBody = afterLines
    .map((l) => l.trim())
    .filter((t) => t && !t.startsWith("func ") && t !== "endfunc");

  return {
    before: rawLines.join("\n"),
    after: afterLines.join("\n"),
    beforeCount: beforeBody.length,
    afterCount: afterBody.length,
    details,
  };
}