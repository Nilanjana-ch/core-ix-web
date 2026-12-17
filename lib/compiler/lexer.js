const KEYWORDS = {
  c: [
    "auto","break","case","char","const","continue","default","do","double",
    "else","enum","extern","float","for","goto","if","int","long","register",
    "return","short","signed","sizeof","static","struct","switch","typedef",
    "union","unsigned","void","volatile","while",
  ],
  cpp: [
    "auto","bool","break","case","catch","char","class","const","continue",
    "default","delete","do","double","else","enum","false","float","for","if",
    "int","long","namespace","new","private","protected","public","return",
    "short","signed","sizeof","static","struct","switch","template","this",
    "true","try","typedef","unsigned","using","virtual","void","while",
  ],
  java: [
    "abstract","boolean","break","byte","case","catch","char","class","continue",
    "default","do","double","else","extends","false","final","finally","float",
    "for","if","implements","import","instanceof","int","interface","long","new",
    "null","package","private","protected","public","return","short","static",
    "super","switch","this","throw","throws","true","try","void","while",
  ],
};

// Boro operator age, choto operator pore (longest match)
const OPERATORS = [
  ">>>=", "<<=", ">>=", ">>>", "...",
  "->", "++", "--", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||",
  "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "::",
   "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?", ":", ".",
];

const DELIMITERS = "(){}[];,";
const NUMBER_RE = /(0[xX][0-9a-fA-F]+|(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?)[fFdDlLuU]*/y;
const IDENT_RE = /[A-Za-z_$][A-Za-z0-9_$]*/y;

export function tokenize(code, language = "c") {
  const keywords = new Set(KEYWORDS[language] || KEYWORDS.c);
  const tokens = [];
  const errors = [];

  let i = 0;
  let line = 1;
  let col = 1;

  const add = (type, lexeme, startLine, startCol) =>
    tokens.push({ type, lexeme, line: startLine, col: startCol });

  // i, line, col ke n ghar agay
  function advance(n) {
    for (let k = 0; k < n; k++) {
      if (code[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  }

  while (i < code.length) {
    const ch = code[i];
    const startLine = line;
    const startCol = col;

    // 1. Whitespace discard
    if (/\s/.test(ch)) {
      advance(1);
      continue;
    }

    // 2. Single-line comment
    if (ch === "/" && code[i + 1] === "/") {
      while (i < code.length && code[i] !== "\n") advance(1);
      continue;
    }

    // 3. Block comment
    if (ch === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      if (end === -1) {
        errors.push({ line: startLine, col: startCol, message: "Unterminated block comment" });
        advance(code.length - i);
      } else {
        advance(end + 2 - i);
      }
      continue;
    }

    // 4. Preprocessor line (C/C++ only): #include, #define
    if (ch === "#" && (language === "c" || language === "cpp")) {
      let j = i;
      while (j < code.length && code[j] !== "\n") j++;
      add("PREPROCESSOR", code.slice(i, j).trim(), startLine, startCol);
      advance(j - i);
      continue;
    }

    // 5. String literal
    if (ch === '"') {
      let j = i + 1;
      let closed = false;
      while (j < code.length && code[j] !== "\n") {
        if (code[j] === "\\") { j += 2; continue; }
        if (code[j] === '"') { closed = true; j++; break; }
        j++;
      }
      if (closed) {
        add("STRING", code.slice(i, j), startLine, startCol);
      } else {
        errors.push({ line: startLine, col: startCol, message: "Unterminated string literal" });
      }
      advance(Math.min(j, code.length) - i);
      continue;
    }

    // 6. Char literal
    if (ch === "'") {
      let j = i + 1;
      let closed = false;
      while (j < code.length && code[j] !== "\n") {
        if (code[j] === "\\") { j += 2; continue; }
        if (code[j] === "'") { closed = true; j++; break; }
        j++;
      }
      if (closed) {
        add("CHAR", code.slice(i, j), startLine, startCol);
      } else {
        errors.push({ line: startLine, col: startCol, message: "Unterminated character literal" });
      }
      advance(Math.min(j, code.length) - i);
      continue;
    }

    // 7. Number
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(code[i + 1] || ""))) {
      NUMBER_RE.lastIndex = i;
      const m = NUMBER_RE.exec(code);
      if (m) {
        const text = m[0];
        const isHex = /^0[xX]/.test(text);
        const isFloat = !isHex && /[.eE]/.test(text);
        add(isFloat ? "FLOAT" : "INTEGER", text, startLine, startCol);
        advance(text.length);
        continue;
      }
    }

    // 8. Identifier / Keyword
    if (/[A-Za-z_$]/.test(ch)) {
      IDENT_RE.lastIndex = i;
      const text = IDENT_RE.exec(code)[0];
      add(keywords.has(text) ? "KEYWORD" : "IDENTIFIER", text, startLine, startCol);
      advance(text.length);
      continue;
    }

    // 9. Operator (longest match)
    const op = OPERATORS.find((o) => code.startsWith(o, i));
    if (op) {
      add("OPERATOR", op, startLine, startCol);
      advance(op.length);
      continue;
    }

    // 10. Delimiter
    if (DELIMITERS.includes(ch)) {
      add("DELIMITER", ch, startLine, startCol);
      advance(1);
      continue;
    }

    // 11. Kichui na mille: lexical error
    errors.push({
      line: startLine,
      col: startCol,
      message: `Invalid character '${ch}'`,
    });
    advance(1);
  }

  return { tokens, errors };
}

// UI-te dekhanor jonno text format
export function formatLexResult({ tokens, errors }) {
  const lines = [];
  lines.push("LINE:COL   TYPE           LEXEME");
  lines.push("-".repeat(50));
  for (const t of tokens) {
    lines.push(
      `${(t.line + ":" + t.col).padEnd(10)} ${t.type.padEnd(14)} ${t.lexeme}`
    );
  }
  lines.push("-".repeat(50));
  lines.push(`Total tokens: ${tokens.length}`);

  if (errors.length) {
    lines.push("");
    lines.push(`Lexical errors (${errors.length}):`);
    for (const e of errors) {
      lines.push(`  Lexical error at line ${e.line}, col ${e.col}: ${e.message}`);
    }
  } else {
    lines.push("No lexical errors.");
  }
  return lines.join("\n");
}