const TYPE_KW = new Set(["int","float","double","char","short","long","void","bool","boolean","byte","auto"]);
const SKIP_MODS = new Set(["static","public","private","protected","abstract","virtual","inline","extern","register","volatile","explicit","constexpr","mutable","synchronized","native","transient"]);
const TYPE_MODS = new Set(["const","final","unsigned","signed"]);
const ASSIGN_OPS = new Set(["=","+=","-=","*=","/=","%=","&=","|=","^=","<<=",">>=",">>>="]);
const BIN_PREC = {
  "||":1,"&&":2,"|":3,"^":4,"&":5,"==":6,"!=":6,"<":7,">":7,"<=":7,">=":7,
  "instanceof":7,"<<":8,">>":8,">>>":8,"+":9,"-":9,"*":10,"/":10,"%":10,
};

class ParseError extends Error {
  constructor(message, tok) { super(message); this.tok = tok; }
}
class Backtrack extends Error {}

class Parser {
  constructor(tokens, language) {
    const last = tokens[tokens.length - 1];
    this.t = [...tokens, { type: "EOF", lexeme: "<EOF>", line: last ? last.line : 1, col: last ? last.col + last.lexeme.length : 1 }];
    this.pos = 0;
    this.lang = language;
    this.errors = [];
  }

  // ---------- token helpers ----------
  get tok() { return this.t[this.pos]; }
  at(i) { return this.t[Math.min(i, this.t.length - 1)]; }
  peek(n = 1) { return this.at(this.pos + n); }
  prev() { return this.t[Math.max(this.pos - 1, 0)]; }
  prevEnd() { const p = this.prev(); return { line: p.line, col: p.col + p.lexeme.length }; }
  atEOF() { return this.tok.type === "EOF"; }
  is(lex) { return this.tok.lexeme === lex && this.tok.type !== "EOF"; }
  next() { const k = this.tok; if (!this.atEOF()) this.pos++; return k; }
  accept(lex) { if (this.is(lex)) { this.next(); return true; } return false; }
  describe(k) { return k.type === "EOF" ? "end of file" : `'${k.lexeme}'`; }
  isMod(k) {
    return (k.type === "KEYWORD" || k.type === "IDENTIFIER") &&
      (SKIP_MODS.has(k.lexeme) || TYPE_MODS.has(k.lexeme));
  }

  expect(lex, ctx = "") {
    if (this.is(lex)) return this.next();
    const where = lex === ";" && this.pos > 0 ? this.prevEnd() : this.tok;
    throw new ParseError(`Expected '${lex}'${ctx} but found ${this.describe(this.tok)}`, where);
  }

  report(e) { this.errors.push({ line: e.tok.line, col: e.tok.col, message: e.message }); }
  errAt(pos, message) { this.errors.push({ line: pos.line, col: pos.col, message }); }

  // panic-mode recovery: ';' ba '}' porjonto token skip
  sync() {
    while (!this.atEOF()) {
      if (this.is(";")) { this.next(); return; }
      if (this.is("}")) return;
      this.next();
    }
  }

  // ---------- program / top level ----------
  parseProgram() {
    const items = [];
    while (!this.atEOF()) {
      const start = this.pos;
      try {
        const it = this.parseTopLevel();
        if (it) items.push(it);
      } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        this.report(e);
        this.sync();
        if (this.pos === start) this.next();
      }
    }
    return { type: "Program", line: 1, items };
  }

  parseTopLevel() {
    const k = this.tok;
    if (k.type === "PREPROCESSOR") { this.next(); return { type: "Directive", text: k.lexeme, line: k.line }; }
    if (this.is("using") || this.is("import") || this.is("package")) {
      const words = [];
      while (!this.atEOF() && !this.is(";")) words.push(this.next().lexeme);
      this.expect(";");
      return { type: "Directive", text: words.join(" "), line: k.line };
    }
    if (this.is("typedef")) return this.parseTypedef();
    return this.parseMember(null);
  }

  parseTypedef() {
    const line = this.next().line;
    let depth = 0, lastIdent = "";
    while (!this.atEOF()) {
      if (this.is("{")) depth++;
      if (this.is("}")) depth--;
      if (this.is(";") && depth <= 0) break;
      if (depth === 0 && this.tok.type === "IDENTIFIER") lastIdent = this.tok.lexeme;
      this.next();
    }
    this.expect(";");
    return { type: "Typedef", name: lastIdent, line };
  }

  // class / struct / enum / function / variable (top-level ar class-er vitore)
  parseMember(className) {
    if ((this.is("public") || this.is("private") || this.is("protected")) && this.peek().lexeme === ":") {
      this.next(); this.next();
      return null;
    }
    if (this.is(";")) { this.next(); return null; }

    let j = this.pos;
    while (this.isMod(this.at(j))) j++;
    const kw = this.at(j).lexeme;
    if (["class", "struct", "interface", "enum", "union"].includes(kw)) {
      const a = this.at(j + 1), b = this.at(j + 2);
      const isDef = a.lexeme === "{" ||
        (a.type === "IDENTIFIER" && ["{", ":", "extends", "implements", "<"].includes(b.lexeme));
      if (isDef) return this.parseClass();
    }

    const line = this.tok.line;
    if (this.is("~") && this.peek().type === "IDENTIFIER" && this.peek(2).lexeme === "(") {
      this.next();
      const name = "~" + this.next().lexeme;
      return this.parseFunctionRest("(destructor)", name, line);
    }

    const type = this.parseTypeStrict();
    if (this.is("(")) return this.parseFunctionRest("(constructor)", type, line); // Name(...) { }
    if (this.tok.type !== "IDENTIFIER") {
      throw new ParseError(
        `Expected a name after type '${type}' but found ${this.describe(this.tok)}`,
        this.atEOF() ? this.prevEnd() : this.tok
      );
    }
    const name = this.qualified();
    if (this.is("(")) return this.parseFunctionRest(type, name, line);
    const decls = this.parseDeclarators(type, name, line, false);
    this.expect(";");
    return { type: "DeclStmt", decls, line };
  }

  parseClass() {
    const line = this.tok.line;
    while (this.isMod(this.tok)) this.next();
    const kind = this.next().lexeme;
    let name = "";
    if (this.tok.type === "IDENTIFIER") name = this.next().lexeme;
    if (this.is("<")) { try { this.skipGenerics(); } catch (e) { if (!(e instanceof Backtrack)) throw e; } }
    const bases = [];
    while (!this.is("{") && !this.atEOF() && !this.is(";")) {
      const k = this.next();
      if (k.type === "IDENTIFIER") bases.push(k.lexeme);
    }
    this.expect("{", ` to start the ${kind} body`);
    const members = [];

    if (kind === "enum") {
      while (!this.is("}") && !this.atEOF() && !this.is(";")) {
        if (this.tok.type === "IDENTIFIER") {
          const k = this.next();
          members.push({ type: "EnumConst", name: k.lexeme, line: k.line });
          if (this.accept("=")) this.parseAssign();
          else if (this.is("(")) this.parseArgs();
        }
        if (!this.accept(",")) break;
      }
      this.accept(";");
    }

    while (!this.is("}") && !this.atEOF()) {
      const start = this.pos;
      try {
        const m = this.parseMember(name);
        if (m) members.push(m);
      } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        this.report(e);
        this.sync();
        if (this.pos === start) this.next();
      }
    }
    if (this.is("}")) this.next();
    else this.errAt(this.tok, `Unexpected end of file: missing '}' to close ${kind} '${name}'`);

    if (this.lang !== "java") {
      if (this.is(";")) this.next();
      else if (this.tok.type === "IDENTIFIER" || this.is("*")) {
        while (!this.is(";") && !this.atEOF()) this.next();
        this.accept(";");
      } else this.errAt(this.prevEnd(), `Expected ';' after ${kind} definition`);
    }
    return { type: "Class", kind, name, bases, members, line };
  }

  parseFunctionRest(returnType, name, line) {
    this.expect("(");
    const params = [];
    if (!this.is(")")) {
      do {
        if (this.is("...")) { this.next(); params.push({ type: "Param", name: "...", varType: "...", line }); continue; }
        let pt = this.parseTypeStrict();
        if (this.is("...")) { this.next(); pt += "..."; }
        let pname = "";
        if (this.tok.type === "IDENTIFIER") pname = this.next().lexeme;
        while (this.is("[")) {
          this.next();
          if (!this.is("]")) this.parseAssign();
          this.expect("]");
          pt += "[]";
        }
        if (this.accept("=")) this.parseAssign();
        if (!(pt === "void" && !pname)) params.push({ type: "Param", name: pname, varType: pt, line });
      } while (this.accept(","));
    }
    this.expect(")");
    while (this.is("const") || this.is("override") || this.is("noexcept") || this.is("final")) this.next();
    if (this.is("throws")) {
      this.next();
      do { this.qualified(); } while (this.accept(","));
    }
    if (this.is("=")) { while (!this.is(";") && !this.atEOF()) this.next(); } // = 0 / = default
    if (this.is(":")) { while (!this.is("{") && !this.atEOF()) this.next(); } // ctor init list
    let body = null;
    if (this.is("{")) body = this.parseBlock();
    else this.expect(";");
    return { type: "Function", name, returnType, params, body, line };
  }

  parseDeclarators(type, name, line, local) {
    const decls = [];
    let curName = name, curLine = line, curType = type;
    while (true) {
      let isArray = false;
      while (this.is("[")) {
        this.next();
        if (!this.is("]")) this.parseAssign();
        this.expect("]");
        isArray = true;
      }
      let init = null;
      if (this.accept("=")) {
        init = this.is("{") ? this.parseInitList() : this.parseAssign();
      } else if (local && this.is("(")) {
        const args = this.parseArgs();
        init = { type: "Call", callee: { type: "Ident", name: curType, line: curLine }, args, line: curLine };
      }
      decls.push({ type: "VarDecl", name: curName, varType: curType, isArray, init, line: curLine });
      if (!this.accept(",")) break;
      curType = type.replace(/[*&]+$/, "");
      while (this.is("*") || this.is("&")) curType += this.next().lexeme;
      if (this.tok.type !== "IDENTIFIER") {
        throw new ParseError(`Expected a variable name after ',' but found ${this.describe(this.tok)}`, this.tok);
      }
      curLine = this.tok.line;
      curName = this.next().lexeme;
    }
    return decls;
  }

  // ---------- types ----------
  qualified() {
    let s = this.next().lexeme;
    while ((this.is("::") || this.is(".")) && this.peek().type === "IDENTIFIER") {
      s += this.next().lexeme;
      s += this.next().lexeme;
    }
    return s;
  }

  skipGenerics() {
    let depth = 0, text = "";
    do {
      const k = this.tok;
      if (k.lexeme === "<") depth++;
      else if (k.lexeme === ">") depth--;
      else if (k.lexeme === ">>") depth -= 2;
      else if (
        k.type === "IDENTIFIER" || k.type === "INTEGER" || TYPE_KW.has(k.lexeme) ||
        [",", "::", ".", "*", "&", "?", "[", "]", "extends", "super"].includes(k.lexeme)
      ) { /* allowed */ } else throw new Backtrack();
      text += k.lexeme;
      this.next();
    } while (depth > 0);
    return text;
  }

  // Backtrack throw kore jodi type na hoy
  parseType(allowArrays = true) {
    const words = [];
    while (this.isMod(this.tok)) {
      const l = this.next().lexeme;
      if (TYPE_MODS.has(l)) words.push(l);
    }
    const k = this.tok;
    const hasSign = words.includes("unsigned") || words.includes("signed");
    if (TYPE_KW.has(k.lexeme)) {
      while (TYPE_KW.has(this.tok.lexeme)) words.push(this.next().lexeme);
    } else if (hasSign) {
      words.push("int");
    } else if (["struct", "enum", "union"].includes(k.lexeme)) {
      this.next();
      if (this.tok.type !== "IDENTIFIER") throw new Backtrack();
      words.push(k.lexeme, this.qualified());
    } else if (k.type === "IDENTIFIER") {
      let n = this.qualified();
      if (this.is("<")) n += this.skipGenerics();
      words.push(n);
    } else {
      throw new Backtrack();
    }
    let text = words.join(" ");
    while (this.is("*") || this.is("&") || this.is("&&")) text += this.next().lexeme;
    while (allowArrays && this.is("[") && this.peek().lexeme === "]") { this.next(); this.next(); text += "[]"; }
    return text;
  }

  parseTypeStrict(allowArrays = true) {
    try {
      return this.parseType(allowArrays);
    } catch (e) {
      if (e instanceof Backtrack) {
        throw new ParseError(`Expected a type but found ${this.describe(this.tok)}`, this.atEOF() ? this.prevEnd() : this.tok);
      }
      throw e;
    }
  }

  startsWithBuiltinType() {
    let j = this.pos;
    while (this.isMod(this.at(j))) j++;
    const signed = this.t.slice(this.pos, j).some((m) => m.lexeme === "unsigned" || m.lexeme === "signed");
    return TYPE_KW.has(this.at(j).lexeme) || signed;
  }

  // ---------- statements ----------
  parseBlock() {
    const open = this.expect("{");
    const body = [];
    while (!this.is("}")) {
      if (this.atEOF()) {
        this.errAt(this.tok, `Unexpected end of file: missing '}' to match '{' at line ${open.line}`);
        return { type: "Block", line: open.line, body };
      }
      const start = this.pos;
      try {
        const s = this.parseStatement();
        if (s) body.push(s);
      } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        this.report(e);
        this.sync();
        if (this.pos === start) this.next();
      }
    }
    this.next();
    return { type: "Block", line: open.line, body };
  }

  tryLocalDeclaration(requireSemi = true) {
    const save = this.pos;
    const builtin = this.startsWithBuiltinType();
    let type, name, line;
    try {
      type = this.parseType();
      if (this.tok.type !== "IDENTIFIER") {
        if (builtin) throw new ParseError(`Expected a variable name after '${type}' but found ${this.describe(this.tok)}`, this.tok);
        throw new Backtrack();
      }
      if (!builtin && !["=", ";", ",", "[", "("].includes(this.peek().lexeme)) throw new Backtrack();
    } catch (e) {
      if (e instanceof Backtrack) { this.pos = save; return null; }
      throw e;
    }
    line = this.tok.line;
    name = this.next().lexeme;
    const decls = this.parseDeclarators(type, name, line, true);
    if (requireSemi) this.expect(";");
    return { type: "DeclStmt", decls, line };
  }

  parseStatement() {
    const k = this.tok;
    const line = k.line;
    if (k.type === "PREPROCESSOR") { this.next(); return { type: "Directive", text: k.lexeme, line }; }

    switch (k.lexeme) {
      case "{": return this.parseBlock();
      case ";": this.next(); return { type: "Empty", line };
      case "if": {
        this.next(); this.expect("(");
        const cond = this.parseExpression();
        this.expect(")");
        const thenBranch = this.parseStatement();
        const elseBranch = this.accept("else") ? this.parseStatement() : null;
        return { type: "If", cond, thenBranch, elseBranch, line };
      }
      case "while": {
        this.next(); this.expect("(");
        const cond = this.parseExpression();
        this.expect(")");
        return { type: "While", cond, body: this.parseStatement(), line };
      }
      case "do": {
        this.next();
        const body = this.parseStatement();
        this.expect("while"); this.expect("(");
        const cond = this.parseExpression();
        this.expect(")"); this.expect(";");
        return { type: "DoWhile", body, cond, line };
      }
      case "for": return this.parseFor();
      case "return": {
        this.next();
        const value = this.is(";") ? null : this.parseExpression();
        this.expect(";");
        return { type: "Return", value, line };
      }
      case "break": this.next(); this.expect(";"); return { type: "Break", line };
      case "continue": this.next(); this.expect(";"); return { type: "Continue", line };
      case "switch": {
        this.next(); this.expect("(");
        const expr = this.parseExpression();
        this.expect(")");
        return { type: "Switch", expr, body: this.parseBlock(), line };
      }
      case "case": {
        this.next();
        const test = this.parseTernary();
        this.expect(":");
        return { type: "Case", test, line };
      }
      case "default": this.next(); this.expect(":"); return { type: "Default", line };
      case "try": return this.parseTry();
      case "throw": {
        this.next();
        const value = this.parseExpression();
        this.expect(";");
        return { type: "Throw", value, line };
      }
    }

    const maybeDecl =
      k.type === "IDENTIFIER" || TYPE_KW.has(k.lexeme) || this.isMod(k) ||
      ["struct", "enum", "union"].includes(k.lexeme);
    if (maybeDecl) {
      const decl = this.tryLocalDeclaration();
      if (decl) return decl;
    }
    const expr = this.parseExpression();
    this.expect(";");
    return { type: "ExprStmt", expr, line };
  }

  parseFor() {
    const line = this.next().line;
    this.expect("(");
    const save = this.pos;
    try {
      const t = this.parseType();
      if (this.tok.type === "IDENTIFIER" && this.peek().lexeme === ":") {
        const name = this.next().lexeme;
        this.next();
        const iter = this.parseExpression();
        this.expect(")");
        const body = this.parseStatement();
        return { type: "ForEach", varType: t, name, iter, body, line };
      }
    } catch (e) {
      if (!(e instanceof Backtrack)) throw e;
    }
    this.pos = save;

    let init = null;
    if (this.is(";")) this.next();
    else {
      init = this.tryLocalDeclaration(true);
      if (!init) {
        init = { type: "ExprStmt", expr: this.parseExpression(), line };
        this.expect(";");
      }
    }
    let cond = null;
    if (!this.is(";")) cond = this.parseExpression();
    this.expect(";");
    let update = null;
    if (!this.is(")")) update = this.parseExpression();
    this.expect(")");
    const body = this.parseStatement();
    return { type: "For", init, cond, update, body, line };
  }

  parseTry() {
    const line = this.next().line;
    const block = this.parseBlock();
    const catches = [];
    while (this.is("catch")) {
      this.next();
      this.expect("(");
      let depth = 1;
      while (depth > 0 && !this.atEOF()) {
        if (this.is("(")) depth++;
        if (this.is(")")) depth--;
        this.next();
      }
      catches.push(this.parseBlock());
    }
    const fin = this.accept("finally") ? this.parseBlock() : null;
    return { type: "Try", block, catches, finally: fin, line };
  }

  // ---------- expressions ----------
  parseExpression() {
    const e = this.parseAssign();
    if (this.is(",")) {
      const exprs = [e];
      while (this.accept(",")) exprs.push(this.parseAssign());
      return { type: "Comma", exprs, line: e.line };
    }
    return e;
  }

  parseAssign() {
    const left = this.parseTernary();
    if (this.tok.type === "OPERATOR" && ASSIGN_OPS.has(this.tok.lexeme)) {
      const op = this.next();
      const right = this.parseAssign();
      return { type: "Assign", op: op.lexeme, left, right, line: op.line };
    }
    return left;
  }

  parseTernary() {
    const cond = this.parseBinary(1);
    if (this.is("?")) {
      const line = this.next().line;
      const a = this.parseAssign();
      this.expect(":");
      const b = this.parseAssign();
      return { type: "Ternary", cond, thenExpr: a, elseExpr: b, line };
    }
    return cond;
  }

  parseBinary(minPrec) {
    let left = this.parseUnary();
    while (true) {
      const k = this.tok;
      const isOp = k.type === "OPERATOR" || k.lexeme === "instanceof";
      const prec = isOp ? BIN_PREC[k.lexeme] : undefined;
      if (prec === undefined || prec < minPrec) break;
      this.next();
      const right = this.parseBinary(prec + 1);
      left = { type: "Binary", op: k.lexeme, left, right, line: k.line };
    }
    return left;
  }

  parseUnary() {
    const k = this.tok;
    if (k.type === "OPERATOR" && ["!", "~", "-", "+", "*", "&"].includes(k.lexeme)) {
      this.next();
      return { type: "Unary", op: k.lexeme, operand: this.parseUnary(), line: k.line };
    }
    if (k.lexeme === "++" || k.lexeme === "--") {
      this.next();
      return { type: "Unary", op: k.lexeme, operand: this.parseUnary(), line: k.line };
    }
    if (k.lexeme === "sizeof") {
      this.next();
      if (this.is("(")) {
        const save = this.pos;
        this.next();
        try {
          const t = this.parseType();
          if (this.is(")")) { this.next(); return { type: "Sizeof", varType: t, line: k.line }; }
        } catch (e) {
          if (!(e instanceof Backtrack)) throw e;
        }
        this.pos = save;
      }
      return { type: "Unary", op: "sizeof", operand: this.parseUnary(), line: k.line };
    }
    if (k.lexeme === "delete") {
      this.next();
      if (this.is("[")) { this.next(); this.expect("]"); }
      return { type: "Unary", op: "delete", operand: this.parseUnary(), line: k.line };
    }
    if (k.lexeme === "new") return this.parseNew();
    if (this.is("(") && (TYPE_KW.has(this.peek().lexeme) || TYPE_MODS.has(this.peek().lexeme))) {
      const save = this.pos;
      this.next();
      try {
        const t = this.parseType();
        if (this.is(")")) {
          this.next();
          return { type: "Cast", varType: t, operand: this.parseUnary(), line: k.line };
        }
      } catch (e) {
        if (!(e instanceof Backtrack)) throw e;
      }
      this.pos = save;
    }
    return this.parsePostfix();
  }

  parseNew() {
    const line = this.next().line;
    const t = this.parseTypeStrict(false);
    const node = { type: "New", varType: t, args: [], dims: [], init: null, line };
    if (this.is("[")) {
      while (this.is("[")) {
        this.next();
        if (!this.is("]")) node.dims.push(this.parseExpression());
        this.expect("]");
      }
      if (this.is("{")) node.init = this.parseInitList();
    } else if (this.is("(")) {
      node.args = this.parseArgs();
    }
    return node;
  }

  parseInitList() {
    const line = this.expect("{").line;
    const items = [];
    while (!this.is("}") && !this.atEOF()) {
      items.push(this.is("{") ? this.parseInitList() : this.parseAssign());
      if (!this.accept(",")) break;
    }
    this.expect("}");
    return { type: "InitList", items, line };
  }

  parseArgs() {
    this.expect("(");
    const args = [];
    if (!this.is(")")) {
      do { args.push(this.parseAssign()); } while (this.accept(","));
    }
    this.expect(")");
    return args;
  }

  parsePostfix() {
    let e = this.parsePrimary();
    while (true) {
      const k = this.tok;
      if (k.lexeme === "(" && k.type !== "EOF") {
        e = { type: "Call", callee: e, args: this.parseArgs(), line: k.line };
      } else if (k.lexeme === "[") {
        this.next();
        const index = this.parseExpression();
        this.expect("]");
        e = { type: "Index", object: e, index, line: k.line };
      } else if (k.lexeme === "." || k.lexeme === "->" || k.lexeme === "::") {
        this.next();
        if (this.tok.type !== "IDENTIFIER" && this.tok.type !== "KEYWORD") {
          throw new ParseError(`Expected a member name after '${k.lexeme}' but found ${this.describe(this.tok)}`, this.tok);
        }
        const prop = this.next();
        e = { type: "Member", object: e, op: k.lexeme, property: prop.lexeme, line: k.line };
      } else if (k.lexeme === "++" || k.lexeme === "--") {
        this.next();
        e = { type: "Postfix", op: k.lexeme, operand: e, line: k.line };
      } else break;
    }
    return e;
  }

  parsePrimary() {
    const k = this.tok;
    switch (k.type) {
      case "INTEGER": this.next(); return { type: "Literal", kind: "int", value: k.lexeme, line: k.line };
      case "FLOAT": this.next(); return { type: "Literal", kind: "float", value: k.lexeme, line: k.line };
      case "STRING": this.next(); return { type: "Literal", kind: "string", value: k.lexeme, line: k.line };
      case "CHAR": this.next(); return { type: "Literal", kind: "char", value: k.lexeme, line: k.line };
      case "IDENTIFIER": this.next(); return { type: "Ident", name: k.lexeme, line: k.line };
      case "KEYWORD":
        if (k.lexeme === "true" || k.lexeme === "false") { this.next(); return { type: "Literal", kind: "bool", value: k.lexeme, line: k.line }; }
        if (k.lexeme === "null") { this.next(); return { type: "Literal", kind: "null", value: "null", line: k.line }; }
        if (k.lexeme === "this" || k.lexeme === "super") { this.next(); return { type: "Ident", name: k.lexeme, line: k.line }; }
        break;
      default:
        if (k.lexeme === "(") {
          this.next();
          const e = this.parseExpression();
          this.expect(")");
          return e; // AST-te parentheses thake na
        }
        if (k.lexeme === "{") return this.parseInitList();
    }
    throw new ParseError(`Unexpected ${this.describe(k)} in expression`, k.type === "EOF" ? this.prevEnd() : k);
  }
}

// ---------- public API ----------
export function parseProgram(tokens, language = "c") {
  const p = new Parser(tokens, language);
  const ast = p.parseProgram();
  return { ast, errors: p.errors };
}

const isNode = (v) => v && typeof v === "object" && !Array.isArray(v) && typeof v.type === "string";

function label(n) {
  const parts = [];
  for (const [k, v] of Object.entries(n)) {
    if (k === "type" || k === "line") continue;
    if (v === null || v === undefined || typeof v === "object") continue;
    if (v === false) continue;
    parts.push(`${k}=${v}`);
  }
  return `${n.type}${parts.length ? " (" + parts.join(", ") + ")" : ""}  @${n.line ?? "?"}`;
}

function walk(n, depth, key, lines) {
  lines.push("  ".repeat(depth) + (key ? key + ": " : "") + label(n));
  for (const [k, v] of Object.entries(n)) {
    if (Array.isArray(v)) v.forEach((c) => isNode(c) && walk(c, depth + 1, k, lines));
    else if (isNode(v)) walk(v, depth + 1, k, lines);
  }
}

export function printAST(ast) {
  const lines = [];
  walk(ast, 0, "", lines);
  return lines.join("\n");
}

function countNodes(n, counts = {}) {
  counts[n.type] = (counts[n.type] || 0) + 1;
  for (const v of Object.values(n)) {
    if (Array.isArray(v)) v.forEach((c) => isNode(c) && countNodes(c, counts));
    else if (isNode(v)) countNodes(v, counts);
  }
  return counts;
}

export function formatSyntax({ ast, errors }) {
  const lines = ["Method: recursive descent parser (top-down) + panic-mode error recovery", ""];
  if (errors.length === 0) {
    const c = countNodes(ast);
    lines.push("No syntax errors.");
    lines.push("");
    lines.push(`Classes/structs/enums : ${c.Class || 0}`);
    lines.push(`Functions             : ${c.Function || 0}`);
    lines.push(`Variable declarations : ${c.VarDecl || 0}`);
    lines.push(`if / loops            : ${(c.If || 0)} / ${(c.While || 0) + (c.For || 0) + (c.ForEach || 0) + (c.DoWhile || 0)}`);
    lines.push(`Expressions (binary)  : ${c.Binary || 0}`);
  } else {
    lines.push(`Syntax errors (${errors.length}):`);
    for (const e of errors) lines.push(`  Syntax error at line ${e.line}, col ${e.col}: ${e.message}`);
  }
  return lines.join("\n");
}