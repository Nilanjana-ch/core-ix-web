// lib/compiler/tac.js
// Phase 4: Intermediate Code Generation (Three Address Code)
// Input: AST (parser theke) -> Output: { code, totalTemps, labelCount }
//
// Prottek instruction: { op, arg1, arg2, result }
//   a + b          -> { op:"+", arg1:"a", arg2:"b", result:"t1" }
//   unary -a       -> { op:"u-", arg1:"a", result:"t1" }
//   ifFalse t goto -> { op:"ifFalse", arg1:"t1", result:"L1" }

export function generateTAC(ast) {
  const code = [];
  let tempCount = 0;   // ekhon function er temp counter (function e reset hoy)
  let totalTemps = 0;  // mot koyta temp banano hoyeche
  let labelCount = 0;
  const loops = [];    // break/continue er label stack

  // ---------- helpers ----------
  function emit(ins) { code.push(ins); }
  function newTemp() { totalTemps++; return `t${++tempCount}`; }
  function newLabel() { return `L${++labelCount}`; }
  function label(name) { emit({ op: "label", result: name }); }
  function jump(name) { emit({ op: "goto", result: name }); }

  // obj.field, std::cout, System.out.println er text
  function memberText(node) {
    const o = node.object;
    let base;
    if (o.type === "Identifier") base = o.name;
    else if (o.type === "Member") base = memberText(o);
    else base = gen(o);
    return `${base}${node.operator}${node.member}`;
  }

  // lvalue = jar value bodlano jay (variable, a[i], obj.x, *p)
  function lvalue(node) {
    if (node.type === "Identifier") {
      return {
        load: () => node.name,
        store: (v) => emit({ op: "=", arg1: v, result: node.name }),
      };
    }
    if (node.type === "Index") {
      const arr = gen(node.array);
      const idx = gen(node.index);
      return {
        load: () => {
          const t = newTemp();
          emit({ op: "=[]", arg1: arr, arg2: idx, result: t });
          return t;
        },
        store: (v) => emit({ op: "[]=", arg1: arr, arg2: idx, result: v }),
      };
    }
    if (node.type === "Member") {
      const name = memberText(node);
      return {
        load: () => name,
        store: (v) => emit({ op: "=", arg1: v, result: name }),
      };
    }
    if (node.type === "UnaryOp" && node.operator === "*") {
      const p = gen(node.operand);
      return {
        load: () => {
          const t = newTemp();
          emit({ op: "u*", arg1: p, result: t });
          return t;
        },
        store: (v) => emit({ op: "*=", arg1: p, result: v }),
      };
    }
    const v = gen(node);
    return { load: () => v, store: () => {} };
  }

  // cout << a << b  ba  cin >> x  chain detect kori
  function streamItems(node) {
    const op = node.operator;
    if (op !== "<<" && op !== ">>") return null;
    const items = [];
    let cur = node;
    while (cur.type === "BinaryOp" && cur.operator === op) {
      items.unshift(cur.right);
      cur = cur.left;
    }
    let base = null;
    if (cur.type === "Identifier") base = cur.name;
    else if (cur.type === "Member") base = memberText(cur);
    const outs = ["cout", "std::cout", "cerr", "std::cerr"];
    if ((op === "<<" && outs.includes(base)) || (op === ">>" && (base === "cin" || base === "std::cin"))) {
      return { stream: base, items };
    }
    return null;
  }

  // a && b, a || b: short-circuit (b shudhu dorkar hole evaluate hoy)
  function genLogical(node) {
    const a = gen(node.left);
    const r = newTemp();
    const end = newLabel();
    emit({ op: "=", arg1: a, result: r });
    emit({ op: node.operator === "&&" ? "ifFalse" : "ifTrue", arg1: r, result: end });
    const b = gen(node.right);
    emit({ op: "=", arg1: b, result: r });
    label(end);
    return r;
  }

  function genIncDec(node, position) {
    const lv = lvalue(node.operand);
    const cur = lv.load();
    let old = cur;
    if (position === "postfix") {
      old = newTemp();
      emit({ op: "=", arg1: cur, result: old }); // purano value save
    }
    const t = newTemp();
    emit({ op: node.operator === "++" ? "+" : "-", arg1: cur, arg2: "1", result: t });
    lv.store(t);
    return position === "postfix" ? old : t;
  }

  function genCall(node, wantResult) {
    const args = node.args.map(gen);
    let name;
    if (node.callee.type === "Identifier") name = node.callee.name;
    else if (node.callee.type === "Member") name = memberText(node.callee);
    else name = gen(node.callee);
    args.forEach((a) => emit({ op: "param", arg1: a }));
    const result = wantResult ? newTemp() : null;
    emit({ op: "call", arg1: name, arg2: args.length, result });
    return result;
  }

  // result use hobe na (ExprStmt, for update): extra temp banai na
  function genDiscard(node) {
    if (node.type === "Call") { genCall(node, false); return; }
    if (node.type === "UnaryOp" && (node.operator === "++" || node.operator === "--")) {
      genIncDec(node, "prefix");
      return;
    }
    gen(node);
  }

  function initList(prefix, list) {
    list.elements.forEach((el, i) => {
      const target = `${prefix}[${i}]`;
      if (el.type === "InitList") initList(target, el);
      else emit({ op: "=", arg1: gen(el), result: target });
    });
  }

  // ---------- expression: operand (variable/constant/temp) return kore ----------
  function gen(node) {
    switch (node.type) {
      case "Literal":
        return node.value;
      case "Identifier":
        return node.name;

      case "BinaryOp": {
        const stream = streamItems(node);
        if (stream) {
          const args = stream.items.map(gen);
          args.forEach((a) => emit({ op: "param", arg1: a }));
          emit({ op: "call", arg1: stream.stream, arg2: args.length, result: null });
          return stream.stream;
        }
        if (node.operator === "&&" || node.operator === "||") return genLogical(node);
        const a = gen(node.left);
        const b = gen(node.right);
        const t = newTemp();
        emit({ op: node.operator, arg1: a, arg2: b, result: t });
        return t;
      }

      case "UnaryOp": {
        const op = node.operator;
        if (op === "++" || op === "--") return genIncDec(node, node.position || "prefix");
        if (op === "+") return gen(node.operand);
        const a = gen(node.operand);
        const t = newTemp();
        emit({ op: "u" + op, arg1: a, result: t });
        return t;
      }

      case "Assign": {
        const lv = lvalue(node.target);
        if (node.operator === "=") {
          const v = gen(node.value);
          lv.store(v);
          return v;
        }
        // compound: x += 5  ->  t = x + 5; x = t
        const cur = lv.load();
        const v = gen(node.value);
        const t = newTemp();
        emit({ op: node.operator.slice(0, -1), arg1: cur, arg2: v, result: t });
        lv.store(t);
        return t;
      }

      case "Ternary": {
        const c = gen(node.condition);
        const r = newTemp();
        const Lelse = newLabel();
        const Lend = newLabel();
        emit({ op: "ifFalse", arg1: c, result: Lelse });
        emit({ op: "=", arg1: gen(node.thenExpr), result: r });
        jump(Lend);
        label(Lelse);
        emit({ op: "=", arg1: gen(node.elseExpr), result: r });
        label(Lend);
        return r;
      }

      case "Cast": {
        const a = gen(node.operand);
        const t = newTemp();
        emit({ op: "cast", type: node.castType.name, arg1: a, result: t });
        return t;
      }

      case "SizeOf":
        return `sizeof(${node.target.type === "Type" ? node.target.name : gen(node.target)})`;

      case "Call":
        return genCall(node, true);

      case "Index":
        return lvalue(node).load();

      case "Member":
        return memberText(node);

      case "NewExpr": {
        const t = newTemp();
        if (node.dims.length > 0) {
          const dims = node.dims.map((d) => (d.type === "EmptyDim" ? "" : gen(d)));
          emit({ op: "newarray", arg1: node.className + dims.map((d) => `[${d}]`).join(""), result: t });
        } else {
          const args = node.args.map(gen);
          args.forEach((a) => emit({ op: "param", arg1: a }));
          emit({ op: "new", arg1: node.className, arg2: args.length, result: t });
        }
        return t;
      }

      default:
        return "?";
    }
  }

  // ---------- statements ----------
  function st(node) {
    if (!node) return;
    switch (node.type) {
      case "Block":
        node.statements.forEach(st);
        break;

      case "VarDecl":
        for (const d of node.declarators) {
          if (d.dims.length > 0) {
            const dims = d.dims.map((dm) => (dm.type === "EmptyDim" ? "" : gen(dm)));
            emit({ op: "alloc", result: d.name, arg1: dims.map((x) => `[${x}]`).join("") });
          }
          if (d.init) {
            if (d.init.type === "InitList") initList(d.name, d.init);
            else emit({ op: "=", arg1: gen(d.init), result: d.name });
          }
        }
        break;

      case "ExprStmt":
        genDiscard(node.expression);
        break;

      case "IfStmt": {
        const c = gen(node.condition);
        const Lelse = newLabel();
        emit({ op: "ifFalse", arg1: c, result: Lelse });
        st(node.thenBranch);
        if (node.elseBranch) {
          const Lend = newLabel();
          jump(Lend);
          label(Lelse);
          st(node.elseBranch);
          label(Lend);
        } else {
          label(Lelse);
        }
        break;
      }

      case "WhileStmt": {
        const Ls = newLabel();
        const Le = newLabel();
        label(Ls);
        const c = gen(node.condition);
        emit({ op: "ifFalse", arg1: c, result: Le });
        loops.push({ brk: Le, cont: Ls });
        st(node.body);
        loops.pop();
        jump(Ls);
        label(Le);
        break;
      }

      case "DoWhileStmt": {
        const Ls = newLabel();
        const Lc = newLabel();
        const Le = newLabel();
        label(Ls);
        loops.push({ brk: Le, cont: Lc });
        st(node.body);
        loops.pop();
        label(Lc);
        const c = gen(node.condition);
        emit({ op: "ifTrue", arg1: c, result: Ls });
        label(Le);
        break;
      }

      case "ForStmt": {
        if (node.init) st(node.init);
        const Ls = newLabel();
        const Lc = newLabel();
        const Le = newLabel();
        label(Ls);
        if (node.condition) {
          const c = gen(node.condition);
          emit({ op: "ifFalse", arg1: c, result: Le });
        }
        loops.push({ brk: Le, cont: Lc });
        st(node.body);
        loops.pop();
        label(Lc);
        if (node.update) genDiscard(node.update);
        jump(Ls);
        label(Le);
        break;
      }

      case "ForEachStmt": {
        const arr = gen(node.iterable);
        const i = newTemp();
        const n = newTemp();
        emit({ op: "=", arg1: "0", result: i });
        emit({ op: "length", arg1: arr, result: n });
        const Ls = newLabel();
        const Lc = newLabel();
        const Le = newLabel();
        label(Ls);
        const c = newTemp();
        emit({ op: "<", arg1: i, arg2: n, result: c });
        emit({ op: "ifFalse", arg1: c, result: Le });
        emit({ op: "=[]", arg1: arr, arg2: i, result: node.name });
        loops.push({ brk: Le, cont: Lc });
        st(node.body);
        loops.pop();
        label(Lc);
        const t = newTemp();
        emit({ op: "+", arg1: i, arg2: "1", result: t });
        emit({ op: "=", arg1: t, result: i });
        jump(Ls);
        label(Le);
        break;
      }

      case "ReturnStmt":
        emit({ op: "return", arg1: node.value ? gen(node.value) : null });
        break;

      case "BreakStmt":
        if (loops.length) jump(loops[loops.length - 1].brk);
        break;

      case "ContinueStmt":
        if (loops.length) jump(loops[loops.length - 1].cont);
        break;

      case "FunctionDecl": {
        const saved = tempCount;
        tempCount = 0; // prottek function e t1 theke shuru
        emit({ op: "func", result: node.name, arg1: node.params.map((p) => p.name).join(", ") });
        node.body.statements.forEach(st);
        emit({ op: "endfunc", result: node.name });
        tempCount = saved;
        break;
      }

      case "ClassDecl":
      case "StructDecl":
        emit({ op: "class", result: node.name });
        node.members.forEach(st);
        emit({ op: "endclass", result: node.name });
        break;

      default:
        break; // Preprocessor, UsingDirective, FunctionPrototype, EmptyStmt...
    }
  }

  ast.items.forEach(st);
  return { code, totalTemps, labelCount };
}

// ---------- instruction ke text e convert ----------
export function instrToString(i) {
  switch (i.op) {
    case "label": return `${i.result}:`;
    case "goto": return `goto ${i.result}`;
    case "ifFalse": return `ifFalse ${i.arg1} goto ${i.result}`;
    case "ifTrue": return `ifTrue ${i.arg1} goto ${i.result}`;
    case "param": return `param ${i.arg1}`;
    case "call": return `${i.result ? i.result + " = " : ""}call ${i.arg1}, ${i.arg2}`;
    case "return": return i.arg1 !== null && i.arg1 !== undefined ? `return ${i.arg1}` : "return";
    case "=": return `${i.result} = ${i.arg1}`;
    case "cast": return `${i.result} = (${i.type}) ${i.arg1}`;
    case "=[]": return `${i.result} = ${i.arg1}[${i.arg2}]`;
    case "[]=": return `${i.arg1}[${i.arg2}] = ${i.result}`;
    case "*=": return `*${i.arg1} = ${i.result}`;
    case "alloc": return `alloc ${i.result}${i.arg1}`;
    case "new": return `${i.result} = new ${i.arg1}, ${i.arg2}`;
    case "newarray": return `${i.result} = new ${i.arg1}`;
    case "length": return `${i.result} = length(${i.arg1})`;
    case "func": return `function ${i.result}(${i.arg1}):`;
    case "endfunc": return `end function ${i.result}`;
    case "class": return `class ${i.result}:`;
    case "endclass": return `end class ${i.result}`;
    default:
      if (i.op.length === 2 && i.op[0] === "u") return `${i.result} = ${i.op[1]}${i.arg1}`; // unary
      return `${i.result} = ${i.arg1} ${i.op} ${i.arg2}`; // binary
  }
}

// UI er jonno: indent diye text
export function formatTAC(code) {
  let depth = 0;
  const lines = [];
  for (const ins of code) {
    if (ins.op === "endfunc" || ins.op === "endclass") depth = Math.max(0, depth - 1);
    const pad = ins.op === "label" ? Math.max(0, depth * 4 - 2) : depth * 4;
    lines.push(" ".repeat(pad) + instrToString(ins));
    if (ins.op === "func" || ins.op === "class") depth++;
  }
  return lines.join("\n");
}

export function formatTACResult({ code, totalTemps, labelCount }) {
  if (code.length === 0) return "THREE ADDRESS CODE\n\n(no executable statements)";
  return (
    "THREE ADDRESS CODE\n" +
    "------------------\n" +
    formatTAC(code) +
    `\n\nInstructions: ${code.length} | Temporaries: ${totalTemps} | Labels: ${labelCount}`
  );
}