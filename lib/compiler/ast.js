// lib/compiler/ast.js
// AST node banano + indented text e print kora

// Prottek node: { type, line, ...onno field }
export function makeNode(type, line, props = {}) {
  return { type, line, ...props };
}

const isNode = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v) && typeof v.type === "string";

// AST ke indentation diye text banay
export function printAST(node, indent = 0, label = "") {
  const pad = "  ".repeat(indent);
  const simple = []; // string/number field (name, operator...)
  const kids = [];   // child node (ba node er array)

  for (const [key, val] of Object.entries(node)) {
    if (key === "type" || key === "line") continue;
    if (isNode(val)) {
      kids.push([key, val]);
    } else if (Array.isArray(val)) {
      if (val.length === 0) continue;
      if (val.every(isNode)) kids.push([key, val]);
      else simple.push(`${key}: [${val.join(", ")}]`);
    } else if (val !== null && val !== undefined) {
      simple.push(`${key}: ${val}`);
    }
  }

  let out = `${pad}${label}${node.type}${simple.length ? " (" + simple.join(", ") + ")" : ""}\n`;
  for (const [key, val] of kids) {
    if (Array.isArray(val)) {
      out += `${pad}  ${key}:\n`;
      for (const child of val) out += printAST(child, indent + 2);
    } else {
      out += printAST(val, indent + 1, `${key}: `);
    }
  }
  return out;
}