// lib/compiler/semantic.js
// Phase 3: Semantic Analysis
// Input: AST (parser theke) -> Output: { errors, warnings, symbols }

import { SymbolTable } from "./symbolTable.js";

// ---------- type info ----------
const RANK = new Map([
  ["char", 1], ["short", 1], ["int", 2], ["long", 3], ["float", 4], ["double", 5],
]);

const LIB_TYPES = new Set([
  "Scanner", "ArrayList", "List", "Map", "HashMap", "HashSet", "Set", "Random",
  "Object", "Integer", "Double", "Boolean", "Character", "Long", "StringBuilder",
  "FILE", "size_t", "ostream", "istream", "stream", "vector", "map", "set",
  "queue", "stack", "pair", "deque", "ifstream", "ofstream", "exception",
]);

const NAMESPACES = new Set([
  "std", "System", "Math", "Arrays", "Integer", "Double", "Boolean", "Character",
  "String", "Collections", "Scanner", "List", "ArrayList", "Map", "HashMap", "Objects",
]);

const BUILTIN_VARS = new Map([
  ["cout", "stream"], ["cin", "stream"], ["cerr", "stream"], ["endl", "stream"],
  ["NULL", "null"], ["EOF", "int"], ["INT_MAX", "int"], ["INT_MIN", "int"],
  ["RAND_MAX", "int"], ["M_PI", "double"],
  ["stdin", "unknown"], ["stdout", "unknown"], ["stderr", "unknown"],
]);

const BUILTIN_FUNCS = new Map(
  Object.entries({
    printf: "int", scanf: "int", puts: "int", putchar: "int", getchar: "int",
    gets: "char*", fgets: "char*", fprintf: "int", sprintf: "int", sscanf: "int",
    strlen: "int", strcpy: "char*", strncpy: "char*", strcat: "char*",
    strcmp: "int", strncmp: "int", memset: "void*", memcpy: "void*",
    malloc: "void*", calloc: "void*", realloc: "void*", free: "void", exit: "void",
    abs: "int", labs: "long", sqrt: "double", pow: "double", sin: "double",
    cos: "double", tan: "double", floor: "double", ceil: "double", fabs: "double",
    log: "double", exp: "double", rand: "int", srand: "void", atoi: "int",
    atof: "double", toupper: "int", tolower: "int", isdigit: "int", isalpha: "int",
    time: "long", fopen: "unknown", fclose: "int",
    min: "unknown", max: "unknown", swap: "void", sort: "void", getline: "unknown",
  })
);

// "unsigned int" -> "int", "long long" -> "long", "boolean" -> "bool", "String" -> "string"
function normalizeType(raw) {
  if (!raw) return "unknown";
  const name = raw.replace(/&/g, "").trim();
  const m = name.match(/^(.*?)((?:\*|\[\])*)$/);
  let base = m[1].trim().replace(/^std::/, "");
  const suffix = m[2];
  const parts = base.split(/\s+/).filter((p) => p !== "unsigned" && p !== "signed" && p !== "");
  let b;
  if (parts.includes("double")) b = "double";
  else if (parts.includes("float")) b = "float";
  else if (parts.includes("long")) b = "long";
  else if (parts.includes("short")) b = "short";
  else if (parts.length === 0) b = "int";
  else b = parts.join(" ");
  if (b === "boolean") b = "bool";
  if (b === "String") b = "string";
  return b + suffix;
}

const baseOf = (t) => t.replace(/(\*|\[\])+$/, "");
const stripOne = (t) => t.replace(/(\*|\[\])$/, "");
const isPtr = (t) => /(\*|\[\])$/.test(t);
const isNumeric = (t) => RANK.has(t);
const isIntegral = (t) => RANK.has(t) && RANK.get(t) <= 3;
const isFloaty = (t) => t === "float" || t === "double";
const isPrimitive = (t) => RANK.has(t) || t === "bool";

function promote(a, b) {
  const n = (t) => (t === "double" ? 5 : t === "float" ? 4 : t === "long" ? 3 : 2);
  const r = Math.max(n(a), n(b));
  return r === 5 ? "double" : r === 4 ? "float" : r === 3 ? "long" : "int";
}

// value ke target type e assign kora jabe kina
function checkAssign(target, value, lang) {
  if (target === "unknown" || value === "unknown" || target === value) return { ok: true };

  const tp = isPtr(target);
  const vp = isPtr(value);
  if (tp && vp) {
    const tb = baseOf(target);
    const vb = baseOf(value);
    if (tb === vb || tb === "void" || vb === "void") return { ok: true };
    return { ok: false, reason: "incompatible pointer types" };
  }
  if (tp) {
    if (value === "string" || value === "null" || value === "int") return { ok: true };
    return { ok: false };
  }
  if (vp) {
    if (target === "string" || (lang !== "java" && (target === "bool" || target === "long"))) {
      return { ok: true };
    }
    return { ok: false };
  }

  const tN = RANK.has(target);
  const vN = RANK.has(value);
  if (tN && vN) {
    if (lang === "java") {
      if (RANK.get(value) > RANK.get(target) && RANK.get(value) >= 3) {
        return { ok: false, reason: "possible lossy conversion" };
      }
      return { ok: true };
    }
    if (isFloaty(value) && RANK.get(target) <= 3) {
      return {
        ok: true,
        warning: `implicit conversion from '${value}' to '${target}' loses the fractional part`,
      };
    }
    return { ok: true };
  }
  if (target === "bool") return lang !== "java" && vN ? { ok: true } : { ok: false };
  if (value === "bool" && tN) return lang !== "java" ? { ok: true } : { ok: false };
  if (value === "null") return { ok: !isPrimitive(target) };

  const tPrim = isPrimitive(target);
  const vPrim = isPrimitive(value);
  const special = ["string", "void"];
  if (!tPrim && !vPrim && !special.includes(target) && !special.includes(value)) {
    return { ok: true }; // user class type (inheritance dhore lenient)
  }
  return { ok: false };
}

// ============================================================
export function analyze(ast, options = {}) {
  const lang = options.language || "c";
  const table = new SymbolTable();
  const errors = [];
  const warnings = [];
  const seen = new Set();

  let currentFn = null;
  let loopDepth = 0;
  let blockCounter = 0;
  const processed = new WeakSet();

  // ---------- reporting ----------
  function err(line, message) {
    const key = `E|${line}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    errors.push({ phase: "semantic", severity: "error", line, message });
  }
  function warn(line, message) {
    const key = `W|${line}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push({ phase: "semantic", severity: "warning", line, message });
  }
  function report(r, line, ctx, tt, vt) {
    if (!r.ok) {
      err(line, `Type mismatch in ${ctx}: cannot convert '${vt}' to '${tt}'${r.reason ? " (" + r.reason + ")" : ""}`);
    } else if (r.warning) {
      warn(line, `${ctx}: ${r.warning}`);
    }
  }

  const boolish = (t) => t === "bool" || (lang !== "java" && (isNumeric(t) || isPtr(t)));

  // ---------- scope helpers ----------
  function leaveScope() {
    const scope = table.current;
    if (scope.kind === "block" || scope.kind === "function") {
      for (const s of scope.symbols.values()) {
        if (s.kind === "variable" && !s.used) {
          warn(s.line, `Variable '${s.name}' is declared but never used`);
        }
      }
    }
    table.exitScope();
  }
  function withScope(name, fn) {
    table.enterScope(name, "block");
    try { fn(); } finally { leaveScope(); }
  }

  // ---------- declarations ----------
  function checkTypeKnown(typeNode, line) {
    const t = normalizeType(typeNode.name);
    const base = baseOf(t);
    if (RANK.has(base) || base === "bool" || base === "void" || base === "string" || LIB_TYPES.has(base)) return;
    const lookupName = base.startsWith("struct ") ? base.slice(7) : base;
    const s = table.lookup(lookupName);
    if (!s || s.kind !== "class") err(line, `Unknown type '${base}'`);
  }

  function declare(info) {
    const rec = table.insert(info);
    if (!rec) {
      const prev = table.lookupCurrent(info.name);
      err(info.line, `Redeclaration of '${info.name}' in the same scope (previously declared at line ${prev.line})`);
    }
    return rec;
  }

  function declareFunction(node) {
    checkTypeKnown(node.returnType, node.line);
    const params = node.params.map((p) => normalizeType(p.paramType.name));
    const ret = normalizeType(node.returnType.name);
    const sig = { params, returnType: ret, isDefinition: node.type === "FunctionDecl", line: node.line };
    const label = `${ret} (${params.join(", ")})`;
    const existing = table.lookupCurrent(node.name);

    if (!existing) {
      table.insert({ name: node.name, kind: "function", type: label, line: node.line, signatures: [sig], used: true });
      return;
    }
    if (existing.kind !== "function") {
      err(node.line, `Redeclaration of '${node.name}' as a function (previously declared at line ${existing.line})`);
      return;
    }
    const same = existing.signatures.find((s) => s.params.join(",") === params.join(","));
    if (same) {
      if (same.isDefinition && sig.isDefinition) {
        err(node.line, `Redefinition of function '${node.name}' (previously defined at line ${same.line})`);
      } else if (sig.isDefinition) {
        same.isDefinition = true;
        same.line = node.line;
      }
      return;
    }
    existing.signatures.push(sig); // overload
    table.addDisplayOnly({ name: node.name, kind: "function", type: label, line: node.line, used: true });
  }

  function declareMacro(node) {
    const m = node.text.match(/^#\s*define\s+([A-Za-z_]\w*)(\(?)\s*(.*)$/);
    if (!m) return;
    const [, name, paren, rest] = m;
    let type = "unknown";
    if (!paren) {
      const v = rest.trim();
      if (/^-?\d+$/.test(v)) type = "int";
      else if (/^-?\d*\.\d+f?$/.test(v)) type = "double";
      else if (/^".*"$/.test(v)) type = "string";
    }
    table.insert({ name, kind: "macro", type, line: node.line, used: true, hasInit: true, isConst: true });
  }

  function visitVarDecl(node) {
    checkTypeKnown(node.varType, node.line);
    const mods = node.varType.modifiers || "";
    const isConst = /\b(const|final)\b/.test(mods);
    const baseType = normalizeType(node.varType.name);

    for (const d of node.declarators) {
      for (const dim of d.dims) {
        if (dim.type === "EmptyDim") continue;
        const dt = ex(dim);
        if (dt !== "unknown" && !isIntegral(dt)) {
          err(dim.line, `Array size must be an integer, found '${dt}'`);
        }
      }
      const type = baseType + "[]".repeat(d.dims.length);
      if (type === "void") err(node.line, `Variable '${d.name}' cannot have type 'void'`);

      declare({ name: d.name, kind: "variable", type, line: node.line, isConst, hasInit: d.init !== null });

      if (d.init) {
        if (d.init.type === "InitList") {
          checkInitList(d.init, type, d.name);
        } else {
          const vt = ex(d.init);
          report(checkAssign(type, vt, lang), node.line, `initialization of '${d.name}'`, type, vt);
        }
      }
    }
  }

  function checkInitList(list, type, name) {
    const elemType = isPtr(type) ? stripOne(type) : null;
    for (const el of list.elements) {
      if (el.type === "InitList") {
        checkInitList(el, elemType || "unknown", name);
      } else {
        const vt = ex(el);
        if (elemType) {
          report(checkAssign(elemType, vt, lang), el.line, `initializer of '${name}'`, elemType, vt);
        }
      }
    }
  }

  // ---------- items (global ba class member) ----------
  function analyzeItems(items, inClass) {
    // pass 1a: class naam, function signature, #define (forward use er jonno)
    for (const item of items) {
      if (item.type === "Preprocessor") declareMacro(item);
      else if (item.type === "ClassDecl" || item.type === "StructDecl") {
        declare({ name: item.name, kind: "class", type: item.name, line: item.line, used: true });
      } else if (item.type === "FunctionDecl" || item.type === "FunctionPrototype") {
        declareFunction(item);
      }
    }
    // pass 1b: class er field gulo (method er age declare hobe)
    if (inClass) {
      for (const item of items) {
        if (item.type === "VarDecl") { visitVarDecl(item); processed.add(item); }
      }
    }
    // pass 2: body analyze
    for (const item of items) {
      if (item.type === "FunctionDecl") visitFunction(item);
      else if (item.type === "ClassDecl" || item.type === "StructDecl") {
        table.enterScope(`class ${item.name}`, "class");
        analyzeItems(item.members, true);
        table.exitScope();
      } else if (item.type === "VarDecl" && !processed.has(item)) {
        visitVarDecl(item);
      }
    }
  }

  function visitFunction(node) {
    table.enterScope(`function ${node.name}`, "function");
    const prev = currentFn;
    currentFn = { name: node.name, returnType: normalizeType(node.returnType.name) };

    for (const p of node.params) {
      checkTypeKnown(p.paramType, p.line);
      const rec = table.insert({
        name: p.name, kind: "parameter", type: normalizeType(p.paramType.name),
        line: p.line, hasInit: true,
      });
      if (!rec) err(p.line, `Duplicate parameter name '${p.name}' in function '${node.name}'`);
    }
    for (const s of node.body.statements) st(s);

    leaveScope();
    currentFn = prev;
  }

  // ---------- statements ----------
  function cond(node, what) {
    const t = ex(node);
    if (t !== "unknown" && !boolish(t)) {
      err(node.line, `Condition of '${what}' must be a boolean expression, found '${t}'`);
    }
  }

  function st(node) {
    if (!node) return;
    switch (node.type) {
      case "VarDecl": visitVarDecl(node); break;
      case "Block":
        withScope(`block ${++blockCounter}`, () => node.statements.forEach(st));
        break;
      case "ExprStmt": ex(node.expression); break;
      case "IfStmt":
        cond(node.condition, "if");
        st(node.thenBranch);
        if (node.elseBranch) st(node.elseBranch);
        break;
      case "WhileStmt":
        cond(node.condition, "while");
        loopDepth++; st(node.body); loopDepth--;
        break;
      case "DoWhileStmt":
        loopDepth++; st(node.body); loopDepth--;
        cond(node.condition, "do-while");
        break;
      case "ForStmt":
        withScope(`for-loop ${++blockCounter}`, () => {
          if (node.init) st(node.init);
          if (node.condition) cond(node.condition, "for");
          if (node.update) ex(node.update);
          loopDepth++; st(node.body); loopDepth--;
        });
        break;
      case "ForEachStmt":
        withScope(`for-each ${++blockCounter}`, () => {
          const it = ex(node.iterable);
          const vt = normalizeType(node.varType.name);
          checkTypeKnown(node.varType, node.line);
          declare({ name: node.name, kind: "variable", type: vt, line: node.line, hasInit: true, used: true });
          if (isPtr(it)) {
            report(checkAssign(vt, stripOne(it), lang), node.line, `for-each variable '${node.name}'`, vt, stripOne(it));
          } else if (isPrimitive(it)) {
            err(node.line, `for-each needs an array or collection, found '${it}'`);
          }
          loopDepth++; st(node.body); loopDepth--;
        });
        break;
      case "ReturnStmt": {
        if (!currentFn) {
          if (node.value) ex(node.value);
          err(node.line, "'return' used outside of a function");
          break;
        }
        const rt = currentFn.returnType;
        if (node.value) {
          const vt = ex(node.value);
          if (rt === "void") err(node.line, `Function '${currentFn.name}' is declared void but returns a value`);
          else report(checkAssign(rt, vt, lang), node.line, `return statement of '${currentFn.name}'`, rt, vt);
        } else if (rt !== "void" && currentFn.name !== "main") {
          err(node.line, `Function '${currentFn.name}' must return a value of type '${rt}'`);
        }
        break;
      }
      case "BreakStmt":
        if (loopDepth === 0) err(node.line, "'break' statement is not inside a loop");
        break;
      case "ContinueStmt":
        if (loopDepth === 0) err(node.line, "'continue' statement is not inside a loop");
        break;
      default: break; // EmptyStmt, Preprocessor, UsingDirective, ImportDecl...
    }
  }

  // ---------- expressions: type return kore ----------
  function lookupIdent(node, markUsed) {
    const name = node.name;
    if (name === "this" || name === "super") return "unknown";
    const sym = table.lookup(name);
    if (sym) {
      if (markUsed) sym.used = true;
      if (sym.kind === "function" || sym.kind === "class") return "unknown";
      return sym.type;
    }
    if (BUILTIN_VARS.has(name)) return BUILTIN_VARS.get(name);
    if (BUILTIN_FUNCS.has(name)) return "unknown";
    const closed = table.findClosed(name);
    if (closed) {
      err(node.line, `Scope violation: '${name}' (declared at line ${closed.line} in ${closed.scope}) is not visible here`);
    } else {
      err(node.line, `Undeclared variable '${name}'`);
    }
    return "unknown";
  }

  function literalType(node) {
    switch (node.kind) {
      case "int": return /[lL]$/.test(node.value) ? "long" : "int";
      case "float": return /[fF]$/.test(node.value) ? "float" : "double";
      case "string": return "string";
      case "char": return "char";
      case "bool": return "bool";
      case "null": return "null";
      default: return "unknown";
    }
  }

  function binary(op, lt, rt, node) {
    const bad = (why) => {
      err(node.line, `Invalid operands to '${op}': '${lt}' and '${rt}'${why ? " (" + why + ")" : ""}`);
      return "unknown";
    };
    const unk = lt === "unknown" || rt === "unknown";

    // logical
    if (op === "&&" || op === "||") {
      for (const t of [lt, rt]) {
        if (t !== "unknown" && !boolish(t)) {
          err(node.line, `Logical operator '${op}' needs boolean operands, found '${t}'`);
          break;
        }
      }
      return "bool";
    }
    // shift (cout << x, cin >> x ba integer shift)
    if (op === "<<" || op === ">>" || op === ">>>") {
      if (lt === "stream") return "stream";
      if (unk) return "unknown";
      if (!isIntegral(lt) || !isIntegral(rt)) return bad("shift needs integer operands");
      return promote(lt, "int");
    }
    // equality
    if (op === "==" || op === "!=") {
      if (unk) return "bool";
      const num = (t) => isNumeric(t) || t === "bool";
      const ok =
        lt === rt ||
        (isNumeric(lt) && isNumeric(rt)) ||
        (lang !== "java" && num(lt) && num(rt)) ||
        ((isPtr(lt) || lt === "null") && (isPtr(rt) || rt === "null" || rt === "int" || rt === "string")) ||
        ((isPtr(rt) || rt === "null") && (isPtr(lt) || lt === "null" || lt === "int" || lt === "string")) ||
        (rt === "null" && !isPrimitive(lt)) ||
        (lt === "null" && !isPrimitive(rt)) ||
        (!isPrimitive(lt) && !isPrimitive(rt) && lt !== "string" && rt !== "string" && lt !== "void" && rt !== "void");
      return ok ? "bool" : (bad("these types cannot be compared"), "bool");
    }
    // relational
    if (op === "<" || op === ">" || op === "<=" || op === ">=") {
      if (unk) return "bool";
      const num = (t) => isNumeric(t) || (lang !== "java" && t === "bool") || isPtr(t);
      const strOk = lang === "cpp" && lt === "string" && rt === "string";
      if (!strOk && !(num(lt) && num(rt))) bad("relational operators need numeric operands");
      return "bool";
    }
    // bitwise
    if (op === "&" || op === "|" || op === "^") {
      if (unk) return "unknown";
      const ib = (t) => isIntegral(t) || t === "bool";
      if (!ib(lt) || !ib(rt)) return bad("bitwise operators need integer operands");
      if (lt === "bool" && rt === "bool") return "bool";
      return promote(lt, rt);
    }
    // arithmetic + - * / %
    if (op === "+" && (lt === "string" || rt === "string")) return "string"; // concatenation
    if (unk) return "unknown";
    const pl = isPtr(lt);
    const pr = isPtr(rt);
    if (pl || pr) {
      if (pl && pr) return op === "-" ? "long" : bad("cannot combine two pointers");
      if (op === "+" || op === "-") {
        const other = pl ? rt : lt;
        if (isIntegral(other)) return pl ? lt : rt;
      }
      return bad("invalid pointer arithmetic");
    }
    const ar = (t) => isNumeric(t) || (lang !== "java" && t === "bool");
    if (!ar(lt) || !ar(rt)) return bad("arithmetic needs numeric operands");
    if (op === "%" && lang !== "java" && (isFloaty(lt) || isFloaty(rt))) {
      return bad("'%' needs integer operands");
    }
    if (op === "/" || op === "%") {
      const rn = node.right || node.value;
      if (rn && rn.type === "Literal" && (rn.kind === "int" || rn.kind === "float") && Number(rn.value) === 0) {
        warn(node.line, "Division by zero");
      }
    }
    return promote(lt, rt);
  }

  function unary(node) {
    const op = node.operator;
    const t = ex(node.operand);
    switch (op) {
      case "!":
        if (t !== "unknown" && !boolish(t)) err(node.line, `Operator '!' needs a boolean operand, found '${t}'`);
        return "bool";
      case "-":
      case "+":
        if (t === "unknown") return "unknown";
        if (!(isNumeric(t) || (lang !== "java" && t === "bool"))) {
          err(node.line, `Operator '${op}' needs a numeric operand, found '${t}'`);
          return "unknown";
        }
        return promote(t, "int");
      case "~":
        if (t === "unknown") return "unknown";
        if (!isIntegral(t)) {
          err(node.line, `Operator '~' needs an integer operand, found '${t}'`);
          return "unknown";
        }
        return promote(t, "int");
      case "++":
      case "--": {
        const o = node.operand;
        const lvalue = ["Identifier", "Index", "Member"].includes(o.type) || (o.type === "UnaryOp" && o.operator === "*");
        if (!lvalue) {
          err(node.line, `Operator '${op}' needs a variable as its operand`);
        } else if (o.type === "Identifier") {
          const s = table.lookup(o.name);
          if (s && s.isConst && s.hasInit) err(node.line, `Cannot modify constant variable '${o.name}'`);
        }
        if (t !== "unknown" && !(isNumeric(t) || isPtr(t))) {
          err(node.line, `Operator '${op}' needs a numeric variable, found '${t}'`);
        }
        return t;
      }
      case "&":
        return t === "unknown" ? "unknown" : t + "*";
      case "*":
        if (t === "unknown") return "unknown";
        if (isPtr(t)) return stripOne(t);
        if (t === "string") return "char";
        err(node.line, `Cannot dereference non-pointer type '${t}'`);
        return "unknown";
      default:
        return "unknown";
    }
  }

  function call(node) {
    const argTypes = node.args.map((a) => ex(a));
    const callee = node.callee;

    if (callee.type !== "Identifier") {
      ex(callee); // obj.method(...), System.out.println(...)
      return "unknown";
    }
    const name = callee.name;
    const sym = table.lookup(name);

    if (sym && sym.kind === "function") {
      sym.used = true;
      const sigs = sym.signatures;
      const byCount = sigs.filter((s) => s.params.length === argTypes.length);
      if (byCount.length === 0) {
        const counts = [...new Set(sigs.map((s) => s.params.length))].join(" or ");
        err(node.line, `Function '${name}' expects ${counts} argument(s) but ${argTypes.length} given`);
        return sigs[0].returnType;
      }
      const good = byCount.find((s) => s.params.every((p, i) => checkAssign(p, argTypes[i], lang).ok));
      if (good) return good.returnType;
      const first = byCount[0];
      const i = first.params.findIndex((p, k) => !checkAssign(p, argTypes[k], lang).ok);
      err(node.line, `Type mismatch in argument ${i + 1} of call to '${name}': expected '${first.params[i]}' but got '${argTypes[i]}'`);
      return first.returnType;
    }
    if (sym && sym.kind === "macro") return "unknown";
    if (sym && sym.kind === "class") return sym.name; // C++ constructor call
    if (sym) {
      err(node.line, `'${name}' is not a function (it is a ${sym.kind} of type '${sym.type}')`);
      return "unknown";
    }
    if (BUILTIN_FUNCS.has(name)) return BUILTIN_FUNCS.get(name);
    err(node.line, `Undeclared function '${name}'`);
    return "unknown";
  }

  function ex(node) {
    if (!node) return "unknown";
    switch (node.type) {
      case "Literal": return literalType(node);
      case "Identifier": return lookupIdent(node, true);
      case "EmptyDim": return "int";

      case "BinaryOp": {
        const lt = ex(node.left);
        const rt = ex(node.right);
        return binary(node.operator, lt, rt, node);
      }
      case "UnaryOp": return unary(node);

      case "Assign": {
        let tt;
        let targetName = null;
        if (node.target.type === "Identifier") {
          targetName = node.target.name;
          tt = lookupIdent(node.target, node.operator !== "=");
          const s = table.lookup(targetName);
          if (s && s.isConst && s.hasInit) err(node.line, `Cannot assign to constant variable '${targetName}'`);
        } else {
          tt = ex(node.target);
        }
        const vt = ex(node.value);
        if (node.operator === "=") {
          report(checkAssign(tt, vt, lang), node.line, `assignment${targetName ? " to '" + targetName + "'" : ""}`, tt, vt);
        } else {
          binary(node.operator.slice(0, -1), tt, vt, node);
        }
        return tt;
      }

      case "Ternary": {
        cond(node.condition, "?:");
        const a = ex(node.thenExpr);
        const b = ex(node.elseExpr);
        if (a === b) return a;
        if (isNumeric(a) && isNumeric(b)) return promote(a, b);
        return "unknown";
      }

      case "Cast": {
        const ot = ex(node.operand);
        const ct = normalizeType(node.castType.name);
        if (ot === "string" && isNumeric(ct)) err(node.line, `Cannot cast 'string' to '${ct}'`);
        return ct;
      }

      case "SizeOf":
        if (node.target.type !== "Type") ex(node.target);
        return "int";

      case "Call": return call(node);

      case "Index": {
        const at = ex(node.array);
        const it = ex(node.index);
        if (it !== "unknown" && !isIntegral(it)) err(node.line, `Array index must be an integer, found '${it}'`);
        if (at === "unknown") return "unknown";
        if (isPtr(at)) return stripOne(at);
        if (at === "string") return "char";
        err(node.line, `Cannot use '[]' on non-array type '${at}'`);
        return "unknown";
      }

      case "Member": {
        const o = node.object;
        if (o.type === "Identifier") {
          const s = table.lookup(o.name);
          if (NAMESPACES.has(o.name) && !s) return "unknown";
          if (s && s.kind === "class") return "unknown";
          if (o.name === "this" || o.name === "super") return "unknown";
        }
        ex(o);
        return "unknown";
      }

      case "NewExpr": {
        for (const a of node.args) ex(a);
        for (const d of node.dims) {
          if (d.type === "EmptyDim") continue;
          const dt = ex(d);
          if (dt !== "unknown" && !isIntegral(dt)) err(d.line, `Array size must be an integer, found '${dt}'`);
        }
        checkTypeKnown({ name: node.className }, node.line);
        const cls = normalizeType(node.className);
        if (node.dims.length > 0) return cls + (lang === "java" ? "[]" : "*").repeat(node.dims.length);
        return lang === "java" ? cls : cls + "*";
      }

      case "InitList":
        node.elements.forEach(ex);
        return "unknown";

      default: return "unknown";
    }
  }

  // ---------- run ----------
  analyzeItems(ast.items, false);

  const byLine = (a, b) => a.line - b.line;
  errors.sort(byLine);
  warnings.sort(byLine);
  return { errors, warnings, symbols: table.all };
}

// ---------- UI er jonno text format ----------
export function formatSemanticResult({ errors, warnings, symbols }) {
  let out = "SYMBOL TABLE\n";
  out +=
    "NAME".padEnd(16) + "KIND".padEnd(11) + "TYPE".padEnd(24) +
    "SCOPE (level)".padEnd(26) + "LINE\n";
  out += "-".repeat(82) + "\n";

  if (symbols.length === 0) {
    out += "(no symbols declared)\n";
  } else {
    for (const s of symbols) {
      out +=
        String(s.name).padEnd(16) + s.kind.padEnd(11) + String(s.type).padEnd(24) +
        `${s.scope} (L${s.level})`.padEnd(26) + s.line + "\n";
    }
  }

  out += "\nSEMANTIC ERRORS:\n";
  out += errors.length
    ? errors.map((e) => `  Line ${e.line}: ${e.message}`).join("\n")
    : "  No semantic errors.";

  if (warnings.length) {
    out += "\n\nWARNINGS:\n";
    out += warnings.map((w) => `  Line ${w.line}: ${w.message}`).join("\n");
  }
  return out;
}