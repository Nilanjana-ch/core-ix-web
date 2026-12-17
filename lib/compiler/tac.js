export function generateTAC(ast) {
  const out = [];
  let tempN = 0, labelN = 0;
  const loops = []; // { brk, cont }
  const newT = () => `t${++tempN}`;
  const newL = () => `L${++labelN}`;
  const emit = (s) => out.push("    " + s);
  const label = (l) => out.push(`${l}:`);

  function lvalue(n) {
    if (n.type === "Ident") return n.name;
    if (n.type === "Index") {
      const o = expr(n.object);
      const i = expr(n.index);
      return `${o}[${i}]`;
    }
    if (n.type === "Member") return `${expr(n.object)}${n.op}${n.property}`;
    if (n.type === "Unary" && n.op === "*") return `*${expr(n.operand)}`;
    return expr(n);
  }

  function expr(n) {
    if (!n) return "";
    switch (n.type) {
      case "Literal": return n.value;
      case "Ident": return n.name;
      case "Member": return `${expr(n.object)}${n.op}${n.property}`;
      case "Binary": {
        const l = expr(n.left), r = expr(n.right), t = newT();
        emit(`${t} = ${l} ${n.op} ${r}`);
        return t;
      }
      case "Unary": {
        if (n.op === "++" || n.op === "--") {
          const v = lvalue(n.operand);
          emit(`${v} = ${v} ${n.op[0]} 1`);
          return v;
        }
        const o = expr(n.operand), t = newT();
        emit(`${t} = ${n.op} ${o}`);
        return t;
      }
      case "Postfix": {
        const v = lvalue(n.operand), t = newT();
        emit(`${t} = ${v}`);
        emit(`${v} = ${v} ${n.op[0]} 1`);
        return t;
      }
      case "Assign": {
        const r = expr(n.right);
        const lv = lvalue(n.left);
        if (n.op === "=") emit(`${lv} = ${r}`);
        else {
          const t = newT();
          emit(`${t} = ${lv} ${n.op.slice(0, -1)} ${r}`);
          emit(`${lv} = ${t}`);
        }
        return lv;
      }
      case "Index": {
        const o = expr(n.object), i = expr(n.index), t = newT();
        emit(`${t} = ${o}[${i}]`);
        return t;
      }
      case "Call": {
        const args = n.args.map(expr);
        args.forEach((a) => emit(`param ${a}`));
        const callee = n.callee.type === "Ident" ? n.callee.name : expr(n.callee);
        const t = newT();
        emit(`${t} = call ${callee}, ${args.length}`);
        return t;
      }
      case "Ternary": {
        const c = expr(n.cond), t = newT(), Le = newL(), Ld = newL();
        emit(`ifFalse ${c} goto ${Le}`);
        emit(`${t} = ${expr(n.thenExpr)}`);
        emit(`goto ${Ld}`);
        label(Le);
        emit(`${t} = ${expr(n.elseExpr)}`);
        label(Ld);
        return t;
      }
      case "Cast": {
        const o = expr(n.operand), t = newT();
        emit(`${t} = (${n.varType}) ${o}`);
        return t;
      }
      case "New": {
        const args = n.args.map(expr), dims = n.dims.map(expr), t = newT();
        args.forEach((a) => emit(`param ${a}`));
        emit(`${t} = new ${n.varType}${dims.map((d) => `[${d}]`).join("")}`);
        return t;
      }
      case "Comma": { let last = ""; n.exprs.forEach((e) => { last = expr(e); }); return last; }
      case "Sizeof": return `sizeof(${n.varType})`;
      default: return "?";
    }
  }

  function stmt(n) {
    if (!n) return;
    switch (n.type) {
      case "Class": n.members.forEach(stmt); return;
      case "Function": {
        if (!n.body) return;
        out.push(`func ${n.name}(${n.params.map((p) => p.name).filter(Boolean).join(", ")}):`);
        n.body.body.forEach(stmt);
        out.push("endfunc");
        out.push("");
        return;
      }
      case "Block": n.body.forEach(stmt); return;
      case "DeclStmt":
        for (const d of n.decls) {
          if (!d.init) continue;
          if (d.init.type === "InitList") {
            d.init.items.forEach((it, i) => emit(`${d.name}[${i}] = ${expr(it)}`));
          } else emit(`${d.name} = ${expr(d.init)}`);
        }
        return;
      case "ExprStmt": expr(n.expr); return;
      case "If": {
        const c = expr(n.cond), Lelse = newL();
        emit(`ifFalse ${c} goto ${Lelse}`);
        stmt(n.thenBranch);
        if (n.elseBranch) {
          const Lend = newL();
          emit(`goto ${Lend}`);
          label(Lelse);
          stmt(n.elseBranch);
          label(Lend);
        } else label(Lelse);
        return;
      }
      case "While": {
        const Ls = newL(), Le = newL();
        label(Ls);
        const c = expr(n.cond);
        emit(`ifFalse ${c} goto ${Le}`);
        loops.push({ brk: Le, cont: Ls });
        stmt(n.body);
        loops.pop();
        emit(`goto ${Ls}`);
        label(Le);
        return;
      }
      case "DoWhile": {
        const Ls = newL(), Lc = newL(), Le = newL();
        label(Ls);
        loops.push({ brk: Le, cont: Lc });
        stmt(n.body);
        loops.pop();
        label(Lc);
        const c = expr(n.cond);
        emit(`if ${c} goto ${Ls}`);
        label(Le);
        return;
      }
      case "For": {
        const Ls = newL(), Lc = newL(), Le = newL();
        stmt(n.init);
        label(Ls);
        if (n.cond) {
          const c = expr(n.cond);
          emit(`ifFalse ${c} goto ${Le}`);
        }
        loops.push({ brk: Le, cont: Lc });
        stmt(n.body);
        loops.pop();
        label(Lc);
        if (n.update) expr(n.update);
        emit(`goto ${Ls}`);
        label(Le);
        return;
      }
      case "ForEach": {
        const it = expr(n.iter), Ls = newL(), Le = newL();
        label(Ls);
        emit(`${n.name} = next(${it})`);
        emit(`ifFalse hasNext(${it}) goto ${Le}`);
        loops.push({ brk: Le, cont: Ls });
        stmt(n.body);
        loops.pop();
        emit(`goto ${Ls}`);
        label(Le);
        return;
      }
      case "Return": n.value ? emit(`return ${expr(n.value)}`) : emit("return"); return;
      case "Break": if (loops.length) emit(`goto ${loops[loops.length - 1].brk}`); return;
      case "Continue": {
        for (let i = loops.length - 1; i >= 0; i--) {
          if (loops[i].cont) { emit(`goto ${loops[i].cont}`); break; }
        }
        return;
      }
      case "Switch": {
        const v = expr(n.expr), Lend = newL();
        const labels = new Map();
        let defaultLabel = Lend;
        for (const s of n.body.body) {
          if (s.type === "Case") {
            const l = newL();
            labels.set(s, l);
            const c = expr(s.test), t = newT();
            emit(`${t} = ${v} == ${c}`);
            emit(`if ${t} goto ${l}`);
          } else if (s.type === "Default") {
            const l = newL();
            labels.set(s, l);
            defaultLabel = l;
          }
        }
        emit(`goto ${defaultLabel}`);
        loops.push({ brk: Lend, cont: null });
        for (const s of n.body.body) {
          if (labels.has(s)) label(labels.get(s));
          else stmt(s);
        }
        loops.pop();
        label(Lend);
        return;
      }
      case "Try": stmt(n.block); n.catches.forEach(stmt); stmt(n.finally); return;
      case "Throw": emit(`throw ${expr(n.value)}`); return;
      default: return;
    }
  }

  for (const it of ast.items) stmt(it);
  // global statement thakle (e.g. global init) shegulo upore na, direct function-er baire
  return out.join("\n").trim() || "(no executable statements)";
}