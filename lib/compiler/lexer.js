// lib/compiler/lexer.js
// Phase 1: Lexical Analysis (C / C++ / Java subset)
// Input: source string -> Output: { tokens, errors }

const KEYWORDS = new Set([
  // C
  "int", "float", "double", "char", "void", "long", "short", "unsigned", "signed",
  "if", "else", "while", "for", "do", "switch", "case", "default", "break",
  "continue", "return", "struct", "const", "static", "sizeof",
  // C++
  "class", "public", "private", "protected", "namespace", "using", "new",
  "delete", "bool", "true", "false", "cout", "cin", "endl",
  // Java
  "String", "boolean", "final", "import", "package", "extends", "implements",
  "null", "this", "super", "try", "catch", "throw", "throws",
]);

// Boro operator age check kori (longest match rule)
const OPERATORS = [
  "<<=", ">>=", ">>>", "...",
  "++", "--", "->", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||",
  "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "::",
  "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?", ":", ".",
];
const DELIMITERS = new Set(["(", ")", "{", "}", "[", "]", ";", ","]);

const isDigit = (c) => c >= "0" && c <= "9";
const isIdStart = (c) => /[A-Za-z_$]/.test(c);
const isIdPart = (c) => /[A-Za-z0-9_$]/.test(c);

export function tokenize(source) {
  const tokens = [];
  const errors = [];
  let i = 0;
  let line = 1;
  let col = 1;
  let atLineStart = true; // preprocessor (#include) detect korar jonno

  function advance() {
    const c = source[i++];
    if (c === "\n") { line++; col = 1; atLineStart = true; }
    else { col++; }
    return c;
  }
  function addToken(type, value, category, l, c) {
    tokens.push({ type, value, category, line: l, col: c });
  }
  function addError(message, l, c) {
    errors.push({ phase: "lexical", message, line: l, col: c });
  }

  while (i < source.length) {
    const c = source[i];
    const startLine = line;
    const startCol = col;

    // 1. Whitespace discard
    if (c === " " || c === "\t" || c === "\r" || c === "\n") {
      advance();
      continue;
    }

    // 2. Preprocessor line (#include ...) puro line ekta token
    if (c === "#" && atLineStart) {
      let text = "";
      while (i < source.length && source[i] !== "\n") text += advance();
      addToken("PREPROCESSOR", text.trim(), "Preprocessor", startLine, startCol);
      continue;
    }
    atLineStart = false;

    // 3. Single-line comment
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") advance();
      continue;
    }

    // 4. Block comment
    if (c === "/" && source[i + 1] === "*") {
      advance(); advance();
      let closed = false;
      while (i < source.length) {
        if (source[i] === "*" && source[i + 1] === "/") {
          advance(); advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) addError("Unterminated block comment", startLine, startCol);
      continue;
    }

    // 5. String literal "..."
    if (c === '"') {
      let text = advance();
      let closed = false;
      while (i < source.length && source[i] !== "\n") {
        const ch = advance();
        text += ch;
        if (ch === "\\" && i < source.length) { text += advance(); continue; }
        if (ch === '"') { closed = true; break; }
      }
      if (closed) addToken("STRING", text, "String", startLine, startCol);
      else addError("Unterminated string literal", startLine, startCol);
      continue;
    }

    // 6. Char literal '...'
    if (c === "'") {
      let text = advance();
      let closed = false;
      while (i < source.length && source[i] !== "\n") {
        const ch = advance();
        text += ch;
        if (ch === "\\" && i < source.length) { text += advance(); continue; }
        if (ch === "'") { closed = true; break; }
      }
      if (closed) addToken("CHAR", text, "Char", startLine, startCol);
      else addError("Unterminated character literal", startLine, startCol);
      continue;
    }

    // 7. Number (int, float, hex)
    if (isDigit(c) || (c === "." && isDigit(source[i + 1] || ""))) {
      let text = "";
      let isFloat = false;
      if (c === "0" && /[xX]/.test(source[i + 1] || "")) {
        text += advance(); text += advance();
        while (i < source.length && /[0-9a-fA-F]/.test(source[i])) text += advance();
      } else {
        while (i < source.length && isDigit(source[i])) text += advance();
        if (source[i] === ".") {
          isFloat = true;
          text += advance();
          while (i < source.length && isDigit(source[i])) text += advance();
        }
        if (/[eE]/.test(source[i] || "") && /[0-9+\-]/.test(source[i + 1] || "")) {
          isFloat = true;
          text += advance();
          if (source[i] === "+" || source[i] === "-") text += advance();
          while (i < source.length && isDigit(source[i])) text += advance();
        }
      }
      // suffix: f, F, l, L, u, U
      while (i < source.length && /[fFlLuU]/.test(source[i])) {
        if (/[fF]/.test(source[i])) isFloat = true;
        text += advance();
      }
      // number er por letter ashle (12abc) invalid
      if (i < source.length && isIdStart(source[i])) {
        while (i < source.length && isIdPart(source[i])) text += advance();
        addError(`Invalid token '${text}' (identifier cannot start with a digit)`, startLine, startCol);
        continue;
      }
      addToken(isFloat ? "FLOAT_LIT" : "INT_LIT", text, "Number", startLine, startCol);
      continue;
    }

    // 8. Identifier ba keyword
    if (isIdStart(c)) {
      let text = "";
      while (i < source.length && isIdPart(source[i])) text += advance();
      if (KEYWORDS.has(text)) addToken("KEYWORD", text, "Keyword", startLine, startCol);
      else addToken("ID", text, "Identifier", startLine, startCol);
      continue;
    }

    // 9. Operator (longest match)
    let matched = null;
    for (const op of OPERATORS) {
      if (source.startsWith(op, i)) { matched = op; break; }
    }
    if (matched) {
      for (let k = 0; k < matched.length; k++) advance();
      addToken("OPERATOR", matched, "Operator", startLine, startCol);
      continue;
    }

    // 10. Delimiter
    if (DELIMITERS.has(c)) {
      advance();
      addToken("DELIMITER", c, "Delimiter", startLine, startCol);
      continue;
    }

    // 11. Kichui match na korle: lexical error
    advance();
    addError(`Invalid character '${c}'`, startLine, startCol);
  }

  tokens.push({ type: "EOF", value: "", category: "EOF", line, col });
  return { tokens, errors };
}

// UI er jonno: token table ke text banai
export function formatLexResult({ tokens, errors }) {
  const shown = tokens.filter((t) => t.type !== "EOF");
  const header =
    "LINE  COL   CATEGORY      TYPE          LEXEME\n" +
    "-----------------------------------------------\n";
  const rows = shown
    .map(
      (t) =>
        String(t.line).padEnd(6) +
        String(t.col).padEnd(6) +
        t.category.padEnd(14) +
        t.type.padEnd(14) +
        t.value
    )
    .join("\n");

  let out = header + rows + `\n\nTotal tokens: ${shown.length}`;
  if (errors.length > 0) {
    out += "\n\nLEXICAL ERRORS:\n";
    out += errors
      .map((e) => `  Line ${e.line}, Col ${e.col}: ${e.message}`)
      .join("\n");
  } else {
    out += "\nNo lexical errors.";
  }
  return out;
}