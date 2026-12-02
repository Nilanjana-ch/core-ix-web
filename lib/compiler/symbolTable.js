// lib/compiler/symbolTable.js
// Symbol Table with nested scopes (scope stack)

export class SymbolTable {
  constructor() {
    this.stack = [];      // ekhon active scope gulo (global ... innermost)
    this.allScopes = [];  // ja ja scope toiri hoyeche (history)
    this.all = [];        // shob declared symbol (UI table er jonno)
    this.enterScope("global", "global");
  }

  // notun scope shuru (block, function, class...)
  enterScope(name, kind = "block") {
    const scope = {
      id: this.allScopes.length,
      name,
      kind,
      level: this.stack.length,
      symbols: new Map(),
      closed: false,
    };
    this.allScopes.push(scope);
    this.stack.push(scope);
    return scope;
  }

  // scope shesh. global scope kokhono pop hoy na
  exitScope() {
    if (this.stack.length <= 1) return null;
    const scope = this.stack.pop();
    scope.closed = true;
    return scope;
  }

  get current() {
    return this.stack[this.stack.length - 1];
  }

  // shudhu current scope e khuje
  lookupCurrent(name) {
    return this.current.symbols.get(name) || null;
  }

  // innermost theke outermost porjonto khuje
  lookup(name) {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const sym = this.stack[i].symbols.get(name);
      if (sym) return sym;
    }
    return null;
  }

  makeRecord(info) {
    const sc = this.current;
    return {
      used: false,
      isConst: false,
      hasInit: false,
      ...info,
      scope: sc.name,
      scopeId: sc.id,
      level: sc.level,
    };
  }

  // current scope e insert. Already thakle null return kore (redeclaration)
  insert(info) {
    if (this.current.symbols.has(info.name)) return null;
    const rec = this.makeRecord(info);
    this.current.symbols.set(info.name, rec);
    this.all.push(rec);
    return rec;
  }

  // shudhu table e dekhanor jonno (function overload er extra row)
  addDisplayOnly(info) {
    const rec = this.makeRecord(info);
    this.all.push(rec);
    return rec;
  }

  // jei variable er scope shesh hoye geche tar khoj (scope violation message er jonno)
  findClosed(name) {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const r = this.all[i];
      if (
        r.name === name &&
        (r.kind === "variable" || r.kind === "parameter") &&
        this.allScopes[r.scopeId].closed
      ) {
        return r;
      }
    }
    return null;
  }
}