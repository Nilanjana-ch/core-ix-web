import { makeNode, printAST } from "./ast.js";

const TYPE_KEYWORDS = new Set([
  "int", "float", "double", "char", "void", "long", "short",
  "unsigned", "signed", "bool", "boolean", "String",
]);
const MODIFIERS = new Set(["const", "static", "final", "public", "private", "protected"]);
const UNSUPPORTED = new Set(["switch", "case", "default", "try", "catch", "throw"]);
const STMT_START = new Set([
  ...TYPE_KEYWORDS, ...MODIFIERS,
  "if", "while", "for", "do", "return", "break", "continue", "class", "struct",
]);
const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="]);

const BINARY_LEVELS = [
  ["||"], ["&&"], ["|"], ["^"], ["&"],
  ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>", ">>>"],
  ["+", "-"], ["*", "/", "%"],
];

class ParseError extends Error {
  constructor(message, line, col) {
    super(message);
    this.line = line;
    this.col = col;
  }
}

export function parse(tokens) {
  let pos = 0;
  const errors = [];
  const seen = new Set();

  const peek = (o = 0) => tokens[Math.min(pos + o, tokens.length - 1)];
  const next = () => {
    const t = tokens[pos];
    if (t.type !== "EOF") pos++;
    return t;
  };
  const isVal = (v, o = 0) => {
    const t = peek(o);
    return (t.type === "OPERATOR" || t.type === "DELIMITER" || t.type === "KEYWORD") && t.value === v;
  };
  const match = (v) => {
    if (isVal(v)) { next(); return true; }
    return false;
  };
  const describe = (t) => (t.type === "EOF" ? "end of file" : `'${t.value}'`);
  const fail = (message, tok) => {
    throw new ParseError(message, tok.line, tok.col);
  };

  function expect(v, context = "") {
    if (isVal(v)) return next();
    const found = peek();
    let line = found.line;
    let col = found.col;
    if (v === ";" && pos > 0) {
      const prev = tokens[pos - 1];
      line = prev.line;
      col = prev.col + String(prev.value).length;
    }
    throw new ParseError(
      `Expected '${v}'${context ? " " + context : ""} but found ${describe(found)}`,
      line,
      col
    );
  }

  function expectId(context) {
    if (peek().type === "ID") return next().value;
    fail(`Expected identifier ${context} but found ${describe(peek())}`, peek());
  }

  function addError(e) {
    const key = `${e.line}:${e.col}:${e.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    errors.push({ phase: "syntax", message: e.message, line: e.line, col: e.col });
  }

  function recover(e, before) {
    if (!(e instanceof ParseError)) throw e;
    addError(e);
    if (pos === before && peek().type !== "EOF") next();
    while (peek().type !== "EOF") {
      if (isVal(";")) { next(); return; }
      if (isVal("}") || isVal("{")) return;
      if (peek().type === "KEYWORD" && STMT_START.has(peek().value)) return;
      next();
    }
  }

  function looksLikeUserType() {
    if (peek().type !== "ID") return false;
    let i = 1;
    while (isVal("::", i) && peek(i + 1).type === "ID") i += 2;
    return peek(i).type === "ID";
  }

  function isTypeStart() {
    const t = peek();
    if (t.type === "KEYWORD") {
      if (TYPE_KEYWORDS.has(t.value) || MODIFIERS.has(t.value)) return true;
      if (t.value === "struct" && peek(1).type === "ID") return true;
      return false;
    }
    return looksLikeUserType();
  }

  function parseType() {
    const start = peek();
    const mods = [];
    while (peek().type === "KEYWORD" && MODIFIERS.has(peek().value)) mods.push(next().value);

    let name;
    if (isVal("struct")) {
      next();
      name = "struct " + expectId("after 'struct'");
    } else if (peek().type === "KEYWORD" && TYPE_KEYWORDS.has(peek().value)) {
      const parts = [];
      while (peek().type === "KEYWORD" && TYPE_KEYWORDS.has(peek().value)) parts.push(next().value);
      name = parts.join(" ");
    } else if (peek().type === "ID") {
      name = next().value;
      while (isVal("::") && peek(1).type === "ID") { next(); name += "::" + next().value; }
    } else {
      fail(`Expected a type but found ${describe(peek())}`, peek());
    }

    while (true) {
      if (isVal("*")) { next(); name += "*"; }
      else if (isVal("&")) { next(); name += "&"; }
      else if (isVal("[") && isVal("]", 1)) { next(); next(); name += "[]"; }
      else break;
    }
    return makeNode("Type", start.line, { name, modifiers: mods.length ? mods.join(" ") : null });
  }

  function parseDirective() {
    const kw = next();
    const parts = [];
    while (!isVal(";") && peek().type !== "EOF") parts.push(next().value);
    expect(";", `after '${kw.value}' directive`);
    const nodeType =
      kw.value === "using" ? "UsingDirective" : kw.value === "import" ? "ImportDecl" : "PackageDecl";
    const text = kw.value === "using" ? parts.join(" ") : parts.join("");
    return makeNode(nodeType, kw.line, { text });
  }

  function parseExternalDecl() {
    const start = peek();
    if (start.type === "PREPROCESSOR") {
      next();
      return makeNode("Preprocessor", start.line, { text: start.value });
    }
    if (isVal(";")) { next(); return makeNode("EmptyStmt", start.line); }
    if (isVal("using") || isVal("import") || isVal("package")) return parseDirective();

    let i = 0;
    while (peek(i).type === "KEYWORD" && MODIFIERS.has(peek(i).value)) i++;
    if (isVal("class", i) || (isVal("struct", i) && peek(i + 1).type === "ID" && isVal("{", i + 2))) {
      return parseClass();
    }

    const type = parseType();
    const name = expectId("after type");
    if (isVal("(")) return parseFunctionRest(type, name, start.line);
    const declarators = parseDeclaratorsRest(name, start.line);
    expect(";", "after declaration");
    return makeNode("VarDecl", start.line, { varType: type, declarators });
  }

  function parseClass() {
    const start = peek();
    const mods = [];
    while (peek().type === "KEYWORD" && MODIFIERS.has(peek().value)) mods.push(next().value);
    const kind = next().value;
    const name = expectId(`after '${kind}'`);
    let extendsName = null;
    const implementsList = [];
    if (match("extends")) extendsName = expectId("after 'extends'");
    if (match("implements")) {
      do { implementsList.push(expectId("after 'implements'")); } while (match(","));
    }
    expect("{", `to start ${kind} body`);

    const members = [];
    while (!isVal("}") && peek().type !== "EOF") {
      if (peek().type === "KEYWORD" && MODIFIERS.has(peek().value) && isVal(":", 1)) {
        next(); next();
        continue;
      }
      const before = pos;
      try { members.push(parseExternalDecl()); }
      catch (e) { recover(e, before); }
    }
    expect("}", `to close ${kind} body`);
    match(";");
    return makeNode(kind === "class" ? "ClassDecl" : "StructDecl", start.line, {
      name,
      modifiers: mods.length ? mods.join(" ") : null,
      extendsName,
      implementsList,
      members,
    });
  }

  function parseFunctionRest(returnType, name, line) {
    expect("(");
    const params = [];
    if (!isVal(")")) {
      if (isVal("void") && isVal(")", 1)) next();
      else do { params.push(parseParam()); } while (match(","));
    }
    expect(")", "after parameters");
    if (match("throws")) {
      do { expectId("after 'throws'"); } while (match(","));
    }
    if (match(";")) return makeNode("FunctionPrototype", line, { name, returnType, params });
    const body = parseBlock();
    return makeNode("FunctionDecl", line, { name, returnType, params, body });
  }

  function parseParam() {
    const start = peek();
    const paramType = parseType();
    const name = expectId("for parameter name");
    while (isVal("[")) {
      next();
      if (!isVal("]")) parseExpression();
      expect("]", "after array size");
      paramType.name += "[]";
    }
    return makeNode("Param", start.line, { name, paramType });
  }

  function parseDeclaratorsRest(firstName, line) {
    const decls = [];
    let name = firstName;
    while (true) {
      const dims = [];
      while (isVal("[")) {
        const b = next();
        dims.push(isVal("]") ? makeNode("EmptyDim", b.line) : parseExpression());
        expect("]", "after array size");
      }
      let init = null;
      if (match("=")) init = isVal("{") ? parseInitList() : parseAssignment();
      decls.push(makeNode("Declarator", line, { name, dims, init }));
      if (match(",")) {
        while (isVal("*")) next();
        name = expectId("after ','");
        continue;
      }
      break;
    }
    return decls;
  }

  function parseInitList() {
    const t = expect("{");
    const elements = [];
    if (!isVal("}")) {
      do {
        if (isVal("}")) break;
        elements.push(isVal("{") ? parseInitList() : parseAssignment());
      } while (match(","));
    }
    expect("}", "to close initializer list");
    return makeNode("InitList", t.line, { elements });
  }

  function parseBlock() {
    const open = expect("{");
    const statements = [];
    while (!isVal("}") && peek().type !== "EOF") {
      const before = pos;
      try { statements.push(parseStatement()); }
      catch (e) { recover(e, before); }
    }
    expect("}", "to close block");
    return makeNode("Block", open.line, { statements });
  }

  function parseStatement() {
    const t = peek();
    if (isVal("{")) return parseBlock();
    if (isVal(";")) { next(); return makeNode("EmptyStmt", t.line); }

    if (t.type === "KEYWORD") {
      if (UNSUPPORTED.has(t.value)) fail(`'${t.value}' is not supported by this compiler's subset`, t);
      switch (t.value) {
        case "if": return parseIf();
        case "while": return parseWhile();
        case "do": return parseDoWhile();
        case "for": return parseFor();
        case "return": return parseReturn();
        case "break":
          next(); expect(";", "after 'break'");
          return makeNode("BreakStmt", t.line);
        case "continue":
          next(); expect(";", "after 'continue'");
          return makeNode("ContinueStmt", t.line);
      }
    }

    if (isTypeStart()) {
      const type = parseType();
      const name = expectId("after type");
      const declarators = parseDeclaratorsRest(name, t.line);
      expect(";", "after declaration");
      return makeNode("VarDecl", t.line, { varType: type, declarators });
    }

    const expression = parseExpression();
    expect(";", "after expression");
    return makeNode("ExprStmt", t.line, { expression });
  }

  function parseIf() {
    const t = next();
    expect("(", "after 'if'");
    const condition = parseExpression();
    expect(")", "after condition");
    const thenBranch = parseStatement();
    let elseBranch = null;
    if (match("else")) elseBranch = parseStatement();
    return makeNode("IfStmt", t.line, { condition, thenBranch, elseBranch });
  }

  function parseWhile() {
    const t = next();
    expect("(", "after 'while'");
    const condition = parseExpression();
    expect(")", "after condition");
    const body = parseStatement();
    return makeNode("WhileStmt", t.line, { condition, body });
  }

  function parseDoWhile() {
    const t = next();
    const body = parseStatement();
    expect("while", "after do-body");
    expect("(", "after 'while'");
    const condition = parseExpression();
    expect(")", "after condition");
    expect(";", "after do-while");
    return makeNode("DoWhileStmt", t.line, { body, condition });
  }

  function parseFor() {
    const t = next();
    expect("(", "after 'for'");
    let init = null;
    if (!isVal(";")) {
      if (isTypeStart()) {
        const start = peek();
        const varType = parseType();
        if (peek().type === "ID" && isVal(":", 1)) {
          const name = next().value;
          next();
          const iterable = parseExpression();
          expect(")", "after for-each header");
          const body = parseStatement();
          return makeNode("ForEachStmt", t.line, { varType, name, iterable, body });
        }
        const name = expectId("after type");
        init = makeNode("VarDecl", start.line, {
          varType,
          declarators: parseDeclaratorsRest(name, start.line),
        });
      } else {
        init = makeNode("ExprStmt", peek().line, { expression: parseExpression() });
      }
    }
    expect(";", "after for-loop initializer");
    const condition = isVal(";") ? null : parseExpression();
    expect(";", "after for-loop condition");
    const update = isVal(")") ? null : parseExpression();
    expect(")", "after for-loop header");
    const body = parseStatement();
    return makeNode("ForStmt", t.line, { init, condition, update, body });
  }

  function parseReturn() {
    const t = next();
    let value = null;
    if (!isVal(";")) value = parseExpression();
    expect(";", "after return");
    return makeNode("ReturnStmt", t.line, { value });
  }

  function parseExpression() {
    return parseAssignment();
  }

  function isAssignable(n) {
    return (
      ["Identifier", "Index", "Member"].includes(n.type) ||
      (n.type === "UnaryOp" && n.operator === "*")
    );
  }

  function parseAssignment() {
    const left = parseTernary();
    const t = peek();
    if (t.type === "OPERATOR" && ASSIGN_OPS.has(t.value)) {
      next();
      if (!isAssignable(left)) {
        fail("Invalid assignment target (left side must be a variable, array element or member)", t);
      }
      const value = parseAssignment();
      return makeNode("Assign", t.line, { operator: t.value, target: left, value });
    }
    return left;
  }

  function parseTernary() {
    const condition = parseBinary(0);
    if (isVal("?")) {
      const t = next();
      const thenExpr = parseAssignment();
      expect(":", "in conditional expression");
      const elseExpr = parseAssignment();
      return makeNode("Ternary", t.line, { condition, thenExpr, elseExpr });
    }
    return condition;
  }

  function parseBinary(level) {
    if (level >= BINARY_LEVELS.length) return parseUnary();
    let left = parseBinary(level + 1);
    while (peek().type === "OPERATOR" && BINARY_LEVELS[level].includes(peek().value)) {
      const op = next();
      const right = parseBinary(level + 1);
      left = makeNode("BinaryOp", op.line, { operator: op.value, left, right });
    }
    return left;
  }

  function parseUnary() {
    const t = peek();
    if (t.type === "OPERATOR" && ["!", "-", "+", "~", "++", "--", "&", "*"].includes(t.value)) {
      next();
      const operand = parseUnary();
      const props = { operator: t.value, operand };
      if (t.value === "++" || t.value === "--") props.position = "prefix";
      return makeNode("UnaryOp", t.line, props);
    }
    if (isVal("sizeof")) {
      next();
      expect("(", "after 'sizeof'");
      const target = isTypeStart() ? parseType() : parseExpression();
      expect(")", "after sizeof operand");
      return makeNode("SizeOf", t.line, { target });
    }
    if (isVal("(") && peek(1).type === "KEYWORD" &&
        (TYPE_KEYWORDS.has(peek(1).value) || peek(1).value === "const")) {
      next();
      const castType = parseType();
      expect(")", "after cast type");
      const operand = parseUnary();
      return makeNode("Cast", t.line, { castType, operand });
    }
    return parsePostfix();
  }

  function parseArgs() {
    expect("(");
    const args = [];
    if (!isVal(")")) {
      do { args.push(parseAssignment()); } while (match(","));
    }
    expect(")", "after arguments");
    return args;
  }

  function parsePostfix() {
    let expr = parsePrimary();
    while (true) {
      const t = peek();
      if (isVal("(")) {
        const args = parseArgs();
        expr = makeNode("Call", t.line, { callee: expr, args });
      } else if (isVal("[")) {
        next();
        const index = parseExpression();
        expect("]", "after array index");
        expr = makeNode("Index", t.line, { array: expr, index });
      } else if (isVal(".") || isVal("->") || isVal("::")) {
        next();
        const m = peek();
        if (m.type !== "ID" && m.type !== "KEYWORD") {
          fail(`Expected member name after '${t.value}' but found ${describe(m)}`, m);
        }
        next();
        expr = makeNode("Member", t.line, { object: expr, operator: t.value, member: m.value });
      } else if (isVal("++") || isVal("--")) {
        next();
        expr = makeNode("UnaryOp", t.line, { operator: t.value, position: "postfix", operand: expr });
      } else {
        break;
      }
    }
    return expr;
  }

  function parseNew() {
    const t = next();
    const n = peek();
    let className;
    if (n.type === "ID" || (n.type === "KEYWORD" && TYPE_KEYWORDS.has(n.value))) {
      className = next().value;
    } else {
      fail(`Expected a type after 'new' but found ${describe(n)}`, n);
    }
    let args = [];
    const dims = [];
    if (isVal("(")) {
      args = parseArgs();
    } else {
      while (isVal("[")) {
        next();
        dims.push(isVal("]") ? makeNode("EmptyDim", t.line) : parseExpression());
        expect("]", "after array size");
      }
    }
    return makeNode("NewExpr", t.line, { className, args, dims });
  }

  function parsePrimary() {
    const t = peek();
    switch (t.type) {
      case "INT_LIT":
        next(); return makeNode("Literal", t.line, { kind: "int", value: t.value });
      case "FLOAT_LIT":
        next(); return makeNode("Literal", t.line, { kind: "float", value: t.value });
      case "STRING":
        next(); return makeNode("Literal", t.line, { kind: "string", value: t.value });
      case "CHAR":
        next(); return makeNode("Literal", t.line, { kind: "char", value: t.value });
      case "ID":
        next(); return makeNode("Identifier", t.line, { name: t.value });
      case "KEYWORD":
        if (t.value === "true" || t.value === "false") {
          next(); return makeNode("Literal", t.line, { kind: "bool", value: t.value });
        }
        if (t.value === "null") {
          next(); return makeNode("Literal", t.line, { kind: "null", value: "null" });
        }
        if (["cout", "cin", "endl", "this", "super"].includes(t.value)) {
          next(); return makeNode("Identifier", t.line, { name: t.value });
        }
        if (t.value === "new") return parseNew();
        break;
      case "DELIMITER":
        if (t.value === "(") {
          next();
          const e = parseExpression();
          expect(")", "to close '('");
          return e;
        }
        break;
    }
    fail(`Unexpected ${describe(t)} in expression`, t);
  }

  const items = [];
  while (peek().type !== "EOF") {
    const before = pos;
    try { items.push(parseExternalDecl()); }
    catch (e) { recover(e, before); }
  }

  return { ast: makeNode("Program", 1, { items }), errors };
}

export function formatSyntaxResult({ ast, errors }) {
  if (errors.length > 0) {
    return (
      "SYNTAX ERRORS:\n" +
      errors.map((e) => `  Line ${e.line}, Col ${e.col}: ${e.message}`).join("\n") +
      `\n\nTotal: ${errors.length} syntax error(s). AST is not shown because the program has syntax errors.`
    );
  }
  return "No syntax errors.\n\nABSTRACT SYNTAX TREE:\n" + printAST(ast).trimEnd();
}