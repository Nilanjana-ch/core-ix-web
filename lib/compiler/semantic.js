import { SymbolTable } from "./symbolTable.js";

const C_NAMES = new Set(["stdin", "stdout", "stderr", "true", "false", "NULL", "EOF"]);
const CPP_NAMES = new Set([...C_NAMES, "this", "std", "cout", "cin", "cerr", "clog", "endl", "nullptr", "string", "vector"]);
const JAVA_NAMES = new Set(["this", "super", "length", "null"]);

// Type-ke 6 ta category-te nama: int, char, float, bool, string, void, unknown
function norm(text) {
  if (!text) return "unknown";
  let s = String(text).replace(/\b(const|unsigned|signed|final|struct|enum)\b/g, "").replace(/\s+/g, " ").trim();
  if (s === "") return "int";
  if (/\[\]/.test(s)) return "unknown";
  if (/[*&]/.test(s)) return /^char\s*\*$/.test(s) ? "string" : "unknown";
  if (/^(int|short|long|long long|long int|short int|byte|size_t)$/.test(s)) return "int";
  if (s === "char") return "char";
  if (/^(float|double|long double)$/.test(s)) return "float";
  if (/^(bool|boolean)$/.test(s)) return "bool";
  if (/^(String|string|std::string)$/.test(s)) return "string";
  if (s === "void") return "void";
  return "unknown";
}

function elemOf(text, isArray) {
  if (isArray || /(\[\]|\*)$/.test(text)) return norm(text.replace(/(\[\]|\*)$/, ""));
  return "unknown";
}

class Analyzer {
  constructor(lang) {
    this.lang = lang;
    this.java = lang === "java";
    this.table = new SymbolTable();
    this.diags = [];
    this.fn = null;
    this.loop = 0;
    this.switchDepth = 0;
    this.suppress = 0; // class member/base class thakle undeclared check off
  }

  error(line, message) { this.diags.push({ line, severity: "error", message }); }
  warn(line, message) { this.diags.push({ line, severity: "warning", message }); }

  run(ast) {
    this.hoist(ast.items);
    for (const it of ast.items) this.visit(it);
    return { table: this.table, diags: this.diags.sort((a, b) => a.line - b.line) };
  }

  // Function, class, typedef age declare (use-er por declare hole-o kaj kore)
  hoist(items) {
    for (const it of items) {
      if (it.type === "Function") this.declareFunction(it);
      else if (it.type === "Class" && it.name) {
        const prev = this.table.declare({ name: it.name, kind: it.kind, type: it.kind, line: it.line, norm: "unknown", elem: "unknown" });
        if (prev) this.error(it.line, `Redeclaration of ${it.kind} '${it.name}' (first declared at line ${prev.line})`);
      } else if (it.type === "Typedef" && it.name) {
        this.table.declare({ name: it.name, kind: "typedef", type: "typedef", line: it.line, norm: "unknown", elem: "unknown" });
      }
    }
  }

  declareFunction(f) {
    const variadic = f.params.some((p) => p.name === "...");
    const sym = {
      name: f.name, kind: "function", type: f.returnType, line: f.line,
      key: `${f.name}/${f.params.length}`, params: f.params.length, variadic,
      hasBody: !!f.body, norm: "unknown", elem: "unknown",
    };
    const prev = this.table.declare(sym);
    if (prev && prev.hasBody && f.body && this.lang === "c") {
      this.error(f.line, `Redefinition of function '${f.name}' (first defined at line ${prev.line})`);
    }
  }

  ignorable(name) {
    if (this.java) return /^[A-Z]/.test(name) || JAVA_NAMES.has(name);
    const set = this.lang === "cpp" ? CPP_NAMES : C_NAMES;
    return set.has(name) || /^[A-Z_][A-Z0-9_]*$/.test(name) || name.startsWith("__");
  }

  // ---------- statements ----------
  visit(n) {
    if (!n) return;
    switch (n.type) {
      case "Class": return this.visitClass(n);
      case "Function": return this.visitFunction(n);
      case "Block":
        this.table.enter(`block@${n.line}`, n.line);
        n.body.forEach((s) => this.visit(s));
        this.table.exit();
        return;
      case "DeclStmt": return n.decls.forEach((d) => this.visitVarDecl(d, true));
      case "ExprStmt": this.expr(n.expr); return;
      case "If":
        this.cond(n.cond, "if", n.line);
        this.visit(n.thenBranch);
        this.visit(n.elseBranch);
        return;
      case "While":
        this.cond(n.cond, "while", n.line);
        this.loop++; this.visit(n.body); this.loop--;
        return;
      case "DoWhile":
        this.loop++; this.visit(n.body); this.loop--;
        this.cond(n.cond, "do-while", n.line);
        return;
      case "For":
        this.table.enter(`for@${n.line}`, n.line);
        this.visit(n.init);
        if (n.cond) this.cond(n.cond, "for", n.line);
        if (n.update) this.expr(n.update);
        this.loop++; this.visit(n.body); this.loop--;
        this.table.exit();
        return;
      case "ForEach": {
        this.table.enter(`foreach@${n.line}`, n.line);
        this.expr(n.iter);
        const isInfer = /^(auto|var)$/.test(n.varType);
        this.table.declare({ name: n.name, kind: "variable", type: n.varType, line: n.line, norm: isInfer ? "unknown" : norm(n.varType), elem: "unknown" });
        this.loop++; this.visit(n.body); this.loop--;
        this.table.exit();
        return;
      }
      case "Return": return this.visitReturn(n);
      case "Break":
        if (!this.loop && !this.switchDepth) this.error(n.line, "'break' used outside of a loop or switch");
        return;
      case "Continue":
        if (!this.loop) this.error(n.line, "'continue' used outside of a loop");
        return;
      case "Switch":
        this.expr(n.expr);
        this.switchDepth++;
        this.table.enter(`switch@${n.line}`, n.line);
        n.body.body.forEach((s) => this.visit(s));
        this.table.exit();
        this.switchDepth--;
        return;
      case "Case": this.expr(n.test); return;
      case "Try":
        this.visit(n.block);
        n.catches.forEach((c) => this.visit(c));
        this.visit(n.finally);
        return;
      case "Throw": this.expr(n.value); return;
      default: return; // Directive, Empty, Typedef, Default
    }
  }

  visitClass(c) {
    // enum constant gulo enclosing scope-e
    if (c.kind === "enum") {
      for (const m of c.members) {
        if (m.type !== "EnumConst") continue;
        const prev = this.table.declare({ name: m.name, kind: "enumerator", type: "int", line: m.line, norm: "int", elem: "unknown" });
        if (prev) this.error(m.line, `Redeclaration of enumerator '${m.name}' (first declared at line ${prev.line})`);
      }
    }
    this.table.enter(c.name || "anonymous", c.line);
    const hasBase = c.bases.length > 0;
    if (hasBase) this.suppress++;

    // member gulo hoist
    for (const m of c.members) {
      if (m.type === "Function") this.declareFunction(m);
      else if (m.type === "Class" && m.name) this.table.declare({ name: m.name, kind: m.kind, type: m.kind, line: m.line, norm: "unknown", elem: "unknown" });
      else if (m.type === "DeclStmt") m.decls.forEach((d) => this.declareVar(d, "field"));
    }
    for (const m of c.members) {
      if (m.type === "Function") this.visitFunction(m);
      else if (m.type === "Class") this.visitClass(m);
      else if (m.type === "DeclStmt") m.decls.forEach((d) => this.visitVarDecl(d, false));
    }
    if (hasBase) this.suppress--;
    this.table.exit();
  }

  visitFunction(f) {
    this.table.enter(f.name, f.line);
    const qualified = f.name.includes("::");
    if (qualified) this.suppress++;
    const prevFn = this.fn;
    this.fn = { name: f.name, ret: norm(f.returnType), retText: f.returnType };

    for (const p of f.params) {
      if (!p.name || p.name === "...") continue;
      const isArr = /\[\]$/.test(p.varType);
      const prev = this.table.declare({
        name: p.name, kind: "parameter", type: p.varType, line: p.line,
        norm: norm(p.varType), elem: elemOf(p.varType, isArr),
        isConst: /\b(const|final)\b/.test(p.varType),
      });
      if (prev) this.error(p.line, `Duplicate parameter name '${p.name}' in function '${f.name}'`);
    }
    if (f.body) f.body.body.forEach((s) => this.visit(s));

    this.fn = prevFn;
    if (qualified) this.suppress--;
    this.table.exit();
  }

  declareVar(d, kind) {
    const isArr = d.isArray || /\[\]$/.test(d.varType);
    const sym = {
      name: d.name, kind, type: d.varType + (d.isArray && !/\[\]$/.test(d.varType) ? "[]" : ""),
      line: d.line, norm: isArr ? "unknown" : norm(d.varType), elem: elemOf(d.varType, isArr),
      isConst: /\b(const|final)\b/.test(d.varType),
    };
    const prev = this.table.declare(sym);
    if (prev) {
      this.error(d.line, `Redeclaration of '${d.name}' in the same scope (first declared at line ${prev.line})`);
    }
    return sym;
  }

  visitVarDecl(d, declare) {
    let initType = null;
    if (d.init) {
      if (d.init.type === "InitList") this.expr(d.init);
      else initType = this.expr(d.init);
    }
    let sym = null;
    if (declare) sym = this.declareVar(d, "variable");
    const isArr = d.isArray || /\[\]$/.test(d.varType);
    if (initType !== null && !isArr) {
      if (/^(auto|var)$/.test(d.varType)) {
        if (sym) { sym.norm = initType; sym.type = `${d.varType} (${initType})`; }
      } else {
        this.assignCheck(d.line, norm(d.varType), initType, d.varType);
      }
    }
  }

  visitReturn(n) {
    const t = n.value ? this.expr(n.value) : "void";
    const fn = this.fn;
    if (!fn || fn.ret === "unknown") return;
    if (fn.ret === "void") {
      if (n.value) this.error(n.line, `Function '${fn.name}' is void but returns a value`);
      return;
    }
    if (!n.value) {
      this.error(n.line, `Function '${fn.name}' must return a value of type '${fn.retText}'`);
      return;
    }
    this.assignCheck(n.line, fn.ret, t, fn.retText);
  }

  cond(e, kw, line) {
    const t = this.expr(e);
    if (this.java && t !== "bool" && t !== "unknown") {
      this.error(line, `Condition of '${kw}' must be boolean, but found '${t}'`);
    }
  }

  // ---------- type compatibility ----------
  assignCheck(line, tn, sn, tText) {
    if (tn === "unknown" || sn === "unknown") return;
    if (sn === "void") return this.error(line, "Cannot use the result of a void function as a value");
    if (tn === sn) return;
    if (tn === "string" || sn === "string") {
      return this.error(line, `Type mismatch: cannot convert '${sn}' to '${tn}' (declared type '${tText}')`);
    }
    if (tn === "bool") {
      if (this.java) this.error(line, `Type mismatch: '${sn}' cannot be converted to boolean`);
      return;
    }
    if (sn === "bool") {
      if (this.java) this.error(line, `Type mismatch: boolean cannot be converted to '${tn}'`);
      return;
    }
    if ((tn === "int" || tn === "char") && sn === "float") {
      if (this.java) this.error(line, `Type mismatch: possible lossy conversion from floating-point to '${tn}'`);
      else this.warn(line, `Implicit conversion from floating-point to '${tn}' may lose precision`);
    }
  }

  // ---------- expressions: type (norm) ferot dey ----------
  ident(n) {
    const s = this.table.lookup(n.name);
    if (s) return s.norm;
    if (this.ignorable(n.name) || this.suppress > 0) return "unknown";
    const closed = this.table.findClosed(n.name);
    if (closed) {
      this.error(n.line, `Scope violation: '${n.name}' is used outside the block where it was declared (declared at line ${closed.line} in scope '${closed.scope}')`);
    } else {
      this.error(n.line, `Undeclared variable '${n.name}' (used before declaration)`);
    }
    return "unknown";
  }

  expr(n) {
    if (!n) return "unknown";
    switch (n.type) {
      case "Literal":
        return { int: "int", float: "float", string: "string", char: "char", bool: "bool" }[n.kind] || "unknown";
      case "Ident": return this.ident(n);
      case "Member":
        if (n.op !== "::") this.expr(n.object);
        return "unknown";
      case "Index": {
        this.expr(n.index);
        if (n.object.type === "Ident") {
          const s = this.table.lookup(n.object.name);
          if (!s) { this.ident(n.object); return "unknown"; }
          return s.elem;
        }
        this.expr(n.object);
        return "unknown";
      }
      case "Call": return this.call(n);
      case "Binary": return this.binary(n);
      case "Unary": return this.unary(n);
      case "Postfix": return this.incdec(n);
      case "Assign": return this.assign(n);
      case "Ternary": {
        this.cond(n.cond, "?:", n.line);
        const a = this.expr(n.thenExpr), b = this.expr(n.elseExpr);
        if (a === b) return a;
        if ((a === "int" || a === "float") && (b === "int" || b === "float")) return "float";
        return "unknown";
      }
      case "Cast": this.expr(n.operand); return norm(n.varType);
      case "Sizeof": return "int";
      case "New": n.args.forEach((a) => this.expr(a)); n.dims.forEach((a) => this.expr(a)); if (n.init) this.expr(n.init); return "unknown";
      case "InitList": n.items.forEach((a) => this.expr(a)); return "unknown";
      case "Comma": { let t = "unknown"; n.exprs.forEach((e) => { t = this.expr(e); }); return t; }
      default: return "unknown";
    }
  }

  call(n) {
    n.args.forEach((a) => this.expr(a));
    if (n.callee.type === "Ident") {
      const fns = this.table.lookupFunctions(n.callee.name);
      if (fns.length === 1) {
        const f = fns[0];
        if (!f.variadic && (f.params > 0 || this.lang !== "c") && n.args.length !== f.params) {
          this.error(n.line, `Function '${f.name}' expects ${f.params} argument(s) but ${n.args.length} given`);
        }
        return norm(f.type);
      }
      if (fns.length > 1) {
        const ts = new Set(fns.map((f) => norm(f.type)));
        return ts.size === 1 ? [...ts][0] : "unknown";
      }
      return "unknown";
    }
    this.expr(n.callee);
    return "unknown";
  }

  binary(n) {
    const l = this.expr(n.left), r = this.expr(n.right), op = n.op;
    const isNum = (t) => t === "int" || t === "char" || t === "float";

    if (["+", "-", "*", "/", "%"].includes(op)) {
      if (op === "+" && (l === "string" || r === "string")) return this.lang === "c" ? "unknown" : "string";
      if ((l === "string" || r === "string") && this.lang !== "c") {
        this.error(n.line, `Invalid operands to '${op}': '${l}' and '${r}'`);
        return "unknown";
      }
      if (this.java && (l === "bool" || r === "bool")) {
        this.error(n.line, `Operator '${op}' cannot be applied to boolean operand`);
        return "unknown";
      }
      if (op === "%" && (l === "float" || r === "float")) {
        this.error(n.line, "Invalid operands to '%': both operands must be integers");
      }
      if (l === "unknown" || r === "unknown") return "unknown";
      return l === "float" || r === "float" ? "float" : "int";
    }
    if (["<", ">", "<=", ">="].includes(op)) {
      if (this.lang !== "c" && (l === "string" || r === "string") && (isNum(l) || isNum(r))) {
        this.error(n.line, `Invalid comparison '${op}' between '${l}' and '${r}'`);
      }
      if (this.java && (l === "bool" || r === "bool")) this.error(n.line, `Operator '${op}' cannot be applied to boolean`);
      return "bool";
    }
    if (op === "==" || op === "!=") {
      if (this.lang !== "c" && ((l === "string" && (isNum(r) || r === "bool")) || (r === "string" && (isNum(l) || l === "bool")))) {
        this.error(n.line, `Cannot compare '${l}' with '${r}' using '${op}'`);
      }
      return "bool";
    }
    if (op === "&&" || op === "||") {
      if (this.java && ((l !== "bool" && l !== "unknown") || (r !== "bool" && r !== "unknown"))) {
        this.error(n.line, `Operator '${op}' requires boolean operands (found '${l}' and '${r}')`);
      }
      return "bool";
    }
    if (op === "instanceof") return "bool";
    // bitwise / shift
    if (l === "float" || ((op === "&" || op === "|" || op === "^") && r === "float")) {
      this.error(n.line, `Invalid operands to '${op}': floating-point operand`);
    }
    return l === "unknown" || r === "unknown" ? "unknown" : "int";
  }

  unary(n) {
    const t = this.expr(n.operand);
    switch (n.op) {
      case "!":
        if (this.java && t !== "bool" && t !== "unknown") this.error(n.line, `Operator '!' requires a boolean operand (found '${t}')`);
        return "bool";
      case "-": case "+": case "~":
        if (t === "string" && this.lang !== "c") this.error(n.line, `Operator '${n.op}' cannot be applied to '${t}'`);
        return t === "bool" || t === "char" ? "int" : t;
      case "++": case "--": return this.incdecCheck(n, t);
      case "sizeof": return "int";
      default: return "unknown"; // * & delete
    }
  }

  incdec(n) { return this.incdecCheck(n, this.expr(n.operand)); }

  incdecCheck(n, t) {
    if (!["Ident", "Index", "Member"].includes(n.operand.type)) {
      this.error(n.line, `Operand of '${n.op}' must be a variable`);
    } else if (t === "string" || (this.java && t === "bool")) {
      this.error(n.line, `Operator '${n.op}' cannot be applied to '${t}'`);
    }
    this.constCheck(n.operand, n.line);
    return t;
  }

  constCheck(target, line) {
    if (target.type !== "Ident") return;
    const s = this.table.lookup(target.name);
    if (s && s.isConst && (s.kind === "variable" || s.kind === "parameter")) {
      this.error(line, `Cannot assign to '${target.name}': it is declared const/final`);
    }
  }

  assign(n) {
    const okLeft =
      ["Ident", "Index", "Member"].includes(n.left.type) || (n.left.type === "Unary" && n.left.op === "*");
    if (!okLeft) this.error(n.line, "Invalid assignment: left side is not a variable");
    const tn = this.expr(n.left);
    const rn = this.expr(n.right);
    this.constCheck(n.left, n.line);
    if (n.op === "=") {
      const txt = n.left.type === "Ident" ? (this.table.lookup(n.left.name)?.type ?? tn) : tn;
      this.assignCheck(n.line, tn, rn, txt);
    } else if (n.op === "%=" && (tn === "float" || rn === "float")) {
      this.error(n.line, "Invalid operands to '%=': both operands must be integers");
    } else if (n.op !== "+=" && (tn === "string" || rn === "string") && this.lang !== "c") {
      this.error(n.line, `Operator '${n.op}' cannot be applied to '${tn}' and '${rn}'`);
    }
    return tn;
  }
}

export function analyze(ast, language = "c") {
  return new Analyzer(language).run(ast);
}

// ---------- real compiler (gcc/g++/javac) er output parse ----------
export function parseCompilerDiagnostics(stderr = "") {
  const out = [];
  const re = /^([^\s:]+\.(?:c|cpp|java)):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.*)$/;
  for (const raw of stderr.split("\n")) {
    const line = raw.replace(/\r$/, "");
    const m = line.match(re);
    if (m) {
      out.push({
        line: Number(m[2]), col: m[3] ? Number(m[3]) : null,
        severity: m[4] === "fatal error" ? "error" : m[4], message: m[5],
      });
    } else if (/undefined reference/.test(line)) {
      out.push({ line: null, col: null, severity: "error", message: line.trim() });
    }
  }
  return out.filter((d) => d.severity !== "note");
}

export function formatSemantic(own, compilerDiags, syntaxOk) {
  const lines = [];
  lines.push("== Our semantic analyzer ==");
  lines.push("Checks: undeclared variable, redeclaration, scope violation, type mismatch,");
  lines.push("        invalid assignment/operands, argument count, return type, condition type");
  if (!syntaxOk) {
    lines.push("");
    lines.push("Skipped: fix the syntax errors first (see 2. Syntax tab).");
  } else if (own.length === 0) {
    lines.push("");
    lines.push("No semantic errors found.");
  } else {
    lines.push("");
    for (const d of own) {
      lines.push(`  ${d.severity === "error" ? "Semantic error" : "Warning"} at line ${d.line}: ${d.message}`);
    }
  }
  lines.push("");
  lines.push("== Real compiler diagnostics (gcc / g++ / javac) ==");
  if (!compilerDiags || compilerDiags.length === 0) {
    lines.push("No errors or warnings from the real compiler.");
  } else {
    for (const d of compilerDiags) {
      const pos = d.line ? `line ${d.line}${d.col ? ":" + d.col : ""}` : "link";
      lines.push(`  ${d.severity.toUpperCase()} at ${pos}: ${d.message}`);
    }
  }
  return lines.join("\n");
}