// Scope stack diye symbol table. Protita scope-er nijer Map ache.
export class SymbolTable {
  constructor() {
    this.scopes = [];
    this.stack = [];
    this.list = []; // declaration order-e shob symbol (UI-r jonno)
    this.enter("global", 1);
  }

  get current() { return this.stack[this.stack.length - 1]; }

  enter(name, line) {
    const parent = this.current || null;
    const scope = {
      id: this.scopes.length, name, line, parent,
      path: parent ? `${parent.path} > ${name}` : name,
      symbols: new Map(), closed: false,
    };
    this.scopes.push(scope);
    this.stack.push(scope);
    return scope;
  }

  exit() { this.stack.pop().closed = true; }

  // Same scope-e age theke thakle oi symbol ferot dey (redeclaration), nahole null
  declare(sym) {
    const cur = this.current;
    const key = sym.key ?? sym.name;
    const prev = cur.symbols.get(key);
    if (prev) return prev;
    sym.scope = cur.path;
    sym.scopeId = cur.id;
    cur.symbols.set(key, sym);
    this.list.push(sym);
    return null;
  }

  // Innermost scope theke bahire khoje
  lookup(name) {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      for (const s of this.stack[i].symbols.values()) if (s.name === name) return s;
    }
    return null;
  }

  lookupFunctions(name) {
    const out = [];
    for (const sc of this.stack) for (const s of sc.symbols.values()) if (s.kind === "function" && s.name === name) out.push(s);
    return out;
  }

  // Scope shesh hoye geche emon scope-e declare kora variable (scope violation detect korte)
  findClosed(name) {
    for (const sc of this.scopes) {
      if (!sc.closed) continue;
      for (const s of sc.symbols.values()) {
        if (s.name === name && (s.kind === "variable" || s.kind === "parameter")) return s;
      }
    }
    return null;
  }
}

export function formatSymbolTable(table) {
  const rows = table.list;
  const lines = [];
  lines.push(`${"NAME".padEnd(16)}${"KIND".padEnd(12)}${"TYPE".padEnd(22)}${"LINE".padEnd(6)}SCOPE`);
  lines.push("-".repeat(80));
  for (const s of rows) {
    lines.push(
      `${String(s.name).padEnd(16)}${s.kind.padEnd(12)}${String(s.type).padEnd(22)}${String(s.line).padEnd(6)}${s.scope}`
    );
  }
  lines.push("-".repeat(80));
  lines.push(`Total symbols: ${rows.length}, scopes created: ${table.scopes.length}`);
  return lines.join("\n");
}