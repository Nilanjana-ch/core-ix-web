%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>

extern int yylex();
extern int line_num;
extern int col_num;
extern void print_lex_summary();

void yyerror(const char *s);

typedef struct {
    char name[64];
    char kind[24];
    char type[32];
    int line;
    int scope_id;
    char scope_path[128];
    int closed;
} Symbol;

Symbol sym_table[512];
int sym_count = 0;
int scope_stack[64];
char scope_names[64][64];
int stack_top = 0;
int next_scope_id = 1;

char current_fn_ret[32] = "void";
char current_fn_name[64] = "";

char syn_err_buf[8192];
int syn_err_count = 0;

char sem_err_buf[8192];
int sem_err_count = 0;

char ast_buf[65536];
int ast_pos = 0;

char tac_buf[65536];
int tac_pos = 0;
int temp_cnt = 0;
int label_cnt = 0;

char current_lang[16] = "c";

void ast_log(int indent, const char *fmt, ...) {
    if (ast_pos > 63000) return;
    for (int i = 0; i < indent; i++) ast_pos += sprintf(ast_buf + ast_pos, "  ");
    va_list args;
    va_start(args, fmt);
    ast_pos += vsprintf(ast_buf + ast_pos, fmt, args);
    va_end(args);
    ast_buf[ast_pos++] = 10;
    ast_buf[ast_pos] = 0;
}

void tac_log(const char *fmt, ...) {
    if (tac_pos > 63000) return;
    va_list args;
    va_start(args, fmt);
    tac_pos += vsprintf(tac_buf + tac_pos, fmt, args);
    va_end(args);
    tac_buf[tac_pos++] = 10;
    tac_buf[tac_pos] = 0;
}

void tac_blank() {
    if (tac_pos < 63000) {
        tac_buf[tac_pos++] = 10;
        tac_buf[tac_pos] = 0;
    }
}

char* new_temp() {
    char *buf = (char*)malloc(16);
    sprintf(buf, "t%d", ++temp_cnt);
    return buf;
}

char* new_label() {
    char *buf = (char*)malloc(16);
    sprintf(buf, "L%d", ++label_cnt);
    return buf;
}

void enter_scope(const char *name) {
    stack_top++;
    scope_stack[stack_top] = next_scope_id++;
    strcpy(scope_names[stack_top], name);
}

void exit_scope() {
    int sid = scope_stack[stack_top];
    for (int i = 0; i < sym_count; i++) {
        if (sym_table[i].scope_id == sid) sym_table[i].closed = 1;
    }
    if (stack_top > 0) stack_top--;
}

void get_scope_path(char *out) {
    out[0] = 0;
    for (int i = 0; i <= stack_top; i++) {
        if (i > 0) strcat(out, " > ");
        strcat(out, scope_names[i]);
    }
}

void sem_error(int line, const char *msg) {
    sem_err_count++;
    if (strlen(sem_err_buf) < 7800) {
        char line_str[256];
        sprintf(line_str, "  Semantic error at line %d: %s%c", line, msg, 10);
        strcat(sem_err_buf, line_str);
    }
}

void add_symbol(const char *name, const char *kind, const char *type, int line) {
    int cur_sid = scope_stack[stack_top];
    for (int i = 0; i < sym_count; i++) {
        if (sym_table[i].scope_id == cur_sid && strcmp(sym_table[i].name, name) == 0) {
            char msg[128];
            sprintf(msg, "Redeclaration of '%s' in the same scope (first declared at line %d)", name, sym_table[i].line);
            sem_error(line, msg);
            return;
        }
    }
    if (sym_count < 512) {
        strcpy(sym_table[sym_count].name, name);
        strcpy(sym_table[sym_count].kind, kind);
        strcpy(sym_table[sym_count].type, type);
        sym_table[sym_count].line = line;
        sym_table[sym_count].scope_id = cur_sid;
        get_scope_path(sym_table[sym_count].scope_path);
        sym_table[sym_count].closed = 0;
        sym_count++;
    }
}

int is_builtin_ignore(const char *name) {
    const char *builtins[] = {"printf", "scanf", "cout", "cin", "endl", "std", "System", "out", "println", "print", "String", "args", "main", NULL};
    for (int i = 0; builtins[i]; i++) {
        if (strcmp(name, builtins[i]) == 0) return 1;
    }
    return 0;
}

const char* lookup_symbol(const char *name, int line) {
    if (is_builtin_ignore(name)) return "unknown";
    for (int s = stack_top; s >= 0; s--) {
        int sid = scope_stack[s];
        for (int i = 0; i < sym_count; i++) {
            if (sym_table[i].scope_id == sid && strcmp(sym_table[i].name, name) == 0) {
                return sym_table[i].type;
            }
        }
    }
    for (int i = 0; i < sym_count; i++) {
        if (sym_table[i].closed && strcmp(sym_table[i].name, name) == 0) {
            char msg[180];
            sprintf(msg, "Scope violation: '%s' is used outside the block where it was declared (declared at line %d in scope '%s')", name, sym_table[i].line, sym_table[i].scope_path);
            sem_error(line, msg);
            return "unknown";
        }
    }
    char msg[128];
    sprintf(msg, "Undeclared variable '%s' (used before declaration)", name);
    sem_error(line, msg);
    return "unknown";
}

void check_type_compat(const char *target, const char *src, int line) {
    if (strcmp(target, "unknown") == 0 || strcmp(src, "unknown") == 0) return;
    if (strcmp(target, src) == 0) return;
    if (strcmp(target, "string") == 0 || strcmp(src, "string") == 0) {
        char msg[128];
        sprintf(msg, "Type mismatch: cannot convert '%s' to '%s'", src, target);
        sem_error(line, msg);
    } else if (strcmp(current_lang, "java") == 0 && (strcmp(target, "bool") == 0 || strcmp(target, "boolean") == 0) && strcmp(src, "int") == 0) {
        char msg[128];
        sprintf(msg, "Type mismatch: '%s' cannot be converted to '%s'", src, target);
        sem_error(line, msg);
    }
}
%}

%union {
    char *sval;
    struct {
        char place[64];
        char type[32];
    } expr;
}

%token <sval> TYPE_KW IDENTIFIER INT_LITERAL FLOAT_LITERAL STRING_LITERAL CHAR_LITERAL BOOL_LIT NULL_LIT MODIFIER
%token <sval> INC_DEC COMPOUND_ASSIGN AND_OP OR_OP EQ_OP REL_OP SHIFT_OP SCOPE_OP
%token IF ELSE WHILE FOR DO RETURN BREAK CONTINUE CLASS STRUCT DIRECTIVE_KW

%type <sval> type_spec opt_mods
%type <expr> expr assign_expr logical_expr rel_expr add_expr mul_expr unary_expr primary_expr opt_expr

%right '=' COMPOUND_ASSIGN
%left OR_OP
%left AND_OP
%left EQ_OP
%left REL_OP '<' '>'
%left SHIFT_OP
%left '+' '-'
%left '*' '/' '%'
%right '!' '~' UMINUS

%%

program:
    { ast_log(0, "Program  @1"); }
    top_items
    ;

top_items:
      /* empty */
    | top_items top_item
    ;

top_item:
      directive
    | class_decl
    | func_decl
    | var_decl
    | error ';' { yyerrok; }
    ;

directive:
      DIRECTIVE_KW directive_rest ';'
    | DIRECTIVE_KW DIRECTIVE_KW directive_rest ';'
    | DIRECTIVE_KW IDENTIFIER '=' IDENTIFIER ';'
    ;

directive_rest:
      IDENTIFIER
    | directive_rest IDENTIFIER
    | directive_rest '.' IDENTIFIER
    | directive_rest SCOPE_OP IDENTIFIER
    ;

opt_mods:
      /* empty */ { $$ = strdup(""); }
    | opt_mods MODIFIER { $$ = $2; }
    ;

type_spec:
      opt_mods TYPE_KW { $$ = $2; }
    | opt_mods IDENTIFIER { $$ = $2; }
    | type_spec '[' ']' { $$ = $1; }
    | type_spec '*' { $$ = $1; }
    | type_spec '&' { $$ = $1; }
    ;

class_decl:
    opt_mods CLASS IDENTIFIER {
        add_symbol($3, "class", "class", line_num);
        ast_log(1, "Class (name=%s)  @%d", $3, line_num);
        enter_scope($3);
    } '{' class_members '}' opt_semi {
        exit_scope();
    }
    ;

opt_semi: /* empty */ | ';' ;

class_members:
      /* empty */
    | class_members func_decl
    | class_members var_decl
    ;

func_decl:
    type_spec IDENTIFIER '(' {
        add_symbol($2, "function", $1, line_num);
        strcpy(current_fn_ret, $1);
        strcpy(current_fn_name, $2);
        ast_log(1, "Function (name=%s, returnType=%s)  @%d", $2, $1, line_num);
        tac_log("func %s():", $2);
        enter_scope($2);
    } opt_params ')' '{' stmt_list '}' {
        tac_log("endfunc");
        tac_blank();
        exit_scope();
    }
    ;

opt_params:
      /* empty */
    | param_list
    ;

param_list:
      param
    | param_list ',' param
    ;

param:
    type_spec IDENTIFIER {
        add_symbol($2, "parameter", $1, line_num);
        ast_log(2, "Param (name=%s, type=%s)  @%d", $2, $1, line_num);
    }
    ;

block:
    '{' {
        char bname[32];
        sprintf(bname, "block@%d", line_num);
        enter_scope(bname);
        ast_log(2, "Block  @%d", line_num);
    } stmt_list '}' {
        exit_scope();
    }
    ;

stmt_list:
      /* empty */
    | stmt_list stmt
    ;

stmt:
      block
    | var_decl
    | expr ';' { ast_log(2, "ExprStmt  @%d", line_num); }
    | IF '(' expr ')' {
        char *l1 = new_label();
        tac_log("    ifFalse %s goto %s", $3.place, l1);
        ast_log(2, "If  @%d", line_num);
    } stmt opt_else
    | WHILE '(' {
        char *ls = new_label();
        tac_log("%s:", ls);
        ast_log(2, "While  @%d", line_num);
    } expr ')' {
        char *le = new_label();
        tac_log("    ifFalse %s goto %s", $4.place, le);
    } stmt
    | FOR '(' {
        char fscope[32];
        sprintf(fscope, "for@%d", line_num);
        enter_scope(fscope);
        ast_log(2, "For  @%d", line_num);
    } for_init opt_expr ';' opt_expr ')' stmt {
        exit_scope();
    }
    | RETURN opt_expr ';' {
        ast_log(2, "Return  @%d", line_num);
        if ($2.place[0] != 0) {
            tac_log("    return %s", $2.place);
            check_type_compat(current_fn_ret, $2.type, line_num);
        } else {
            tac_log("    return");
        }
    }
    | BREAK ';' { ast_log(2, "Break  @%d", line_num); tac_log("    break"); }
    | CONTINUE ';' { ast_log(2, "Continue  @%d", line_num); tac_log("    continue"); }
    | ';'
    | error ';' { yyerrok; }
    ;

opt_else:
      /* empty */
    | ELSE stmt
    ;

for_init:
      var_decl
    | expr ';'
    | ';'
    ;

opt_expr:
      /* empty */ { $$.place[0] = 0; strcpy($$.type, "void"); }
    | expr { $$ = $1; }
    ;

var_decl:
    type_spec IDENTIFIER ';' {
        add_symbol($2, "variable", $1, line_num);
        ast_log(2, "VarDecl (name=%s, type=%s)  @%d", $2, $1, line_num);
    }
    | type_spec IDENTIFIER '=' expr ';' {
        add_symbol($2, "variable", $1, line_num);
        ast_log(2, "VarDecl (name=%s, type=%s)  @%d", $2, $1, line_num);
        check_type_compat($1, $4.type, line_num);
        tac_log("    %s = %s", $2, $4.place);
    }
    ;

expr:
    assign_expr { $$ = $1; }
    ;

assign_expr:
    logical_expr { $$ = $1; }
    | IDENTIFIER '=' assign_expr {
        const char *vt = lookup_symbol($1, line_num);
        check_type_compat(vt, $3.type, line_num);
        tac_log("    %s = %s", $1, $3.place);
        strcpy($$.place, $1);
        strcpy($$.type, vt);
    }
    | IDENTIFIER COMPOUND_ASSIGN assign_expr {
        const char *vt = lookup_symbol($1, line_num);
        char *t = new_temp();
        char op = $2[0];
        tac_log("    %s = %s %c %s", t, $1, op, $3.place);
        tac_log("    %s = %s", $1, t);
        strcpy($$.place, $1);
        strcpy($$.type, vt);
    }
    ;

logical_expr:
    rel_expr { $$ = $1; }
    | logical_expr AND_OP rel_expr {
        char *t = new_temp();
        tac_log("    %s = %s && %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    | logical_expr OR_OP rel_expr {
        char *t = new_temp();
        tac_log("    %s = %s || %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    ;

rel_expr:
    add_expr { $$ = $1; }
    | rel_expr '<' add_expr {
        char *t = new_temp();
        tac_log("    %s = %s < %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    | rel_expr '>' add_expr {
        char *t = new_temp();
        tac_log("    %s = %s > %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    | rel_expr REL_OP add_expr {
        char *t = new_temp();
        tac_log("    %s = %s %s %s", t, $1.place, $2, $3.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    | rel_expr EQ_OP add_expr {
        char *t = new_temp();
        tac_log("    %s = %s %s %s", t, $1.place, $2, $3.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    | rel_expr SHIFT_OP add_expr {
        tac_log("    out %s", $3.place);
        $$ = $1;
    }
    ;

add_expr:
    mul_expr { $$ = $1; }
    | add_expr '+' mul_expr {
        char *t = new_temp();
        tac_log("    %s = %s + %s", t, $1.place, $3.place);
        strcpy($$.place, t);
        strcpy($$.type, (strcmp($1.type, "float") == 0 || strcmp($3.type, "float") == 0) ? "float" : "int");
    }
    | add_expr '-' mul_expr {
        char *t = new_temp();
        tac_log("    %s = %s - %s", t, $1.place, $3.place);
        strcpy($$.place, t);
        strcpy($$.type, (strcmp($1.type, "float") == 0 || strcmp($3.type, "float") == 0) ? "float" : "int");
    }
    ;

mul_expr:
    unary_expr { $$ = $1; }
    | mul_expr '*' unary_expr {
        char *t = new_temp();
        tac_log("    %s = %s * %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, $1.type);
    }
    | mul_expr '/' unary_expr {
        char *t = new_temp();
        tac_log("    %s = %s / %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, $1.type);
    }
    | mul_expr '%' unary_expr {
        char *t = new_temp();
        tac_log("    %s = %s %% %s", t, $1.place, $3.place);
        strcpy($$.place, t); strcpy($$.type, "int");
    }
    ;

unary_expr:
    primary_expr { $$ = $1; }
    | '-' unary_expr %prec UMINUS {
        char *t = new_temp();
        tac_log("    %s = -%s", t, $2.place);
        strcpy($$.place, t); strcpy($$.type, $2.type);
    }
    | '!' unary_expr {
        char *t = new_temp();
        tac_log("    %s = !%s", t, $2.place);
        strcpy($$.place, t); strcpy($$.type, "bool");
    }
    | IDENTIFIER INC_DEC {
        const char *vt = lookup_symbol($1, line_num);
        char *t = new_temp();
        tac_log("    %s = %s", t, $1);
        tac_log("    %s = %s %c 1", $1, $1, $2[0]);
        strcpy($$.place, t); strcpy($$.type, vt);
    }
    | INC_DEC IDENTIFIER {
        const char *vt = lookup_symbol($2, line_num);
        tac_log("    %s = %s %c 1", $2, $2, $1[0]);
        strcpy($$.place, $2); strcpy($$.type, vt);
    }
    ;

primary_expr:
    INT_LITERAL { strcpy($$.place, $1); strcpy($$.type, "int"); }
    | FLOAT_LITERAL { strcpy($$.place, $1); strcpy($$.type, "float"); }
    | STRING_LITERAL { strcpy($$.place, $1); strcpy($$.type, "string"); }
    | CHAR_LITERAL { strcpy($$.place, $1); strcpy($$.type, "char"); }
    | BOOL_LIT { strcpy($$.place, $1); strcpy($$.type, "bool"); }
    | NULL_LIT { strcpy($$.place, $1); strcpy($$.type, "unknown"); }
    | IDENTIFIER {
        const char *vt = lookup_symbol($1, line_num);
        strcpy($$.place, $1);
        strcpy($$.type, vt);
    }
    | primary_expr '.' IDENTIFIER {
        sprintf($$.place, "%s.%s", $1.place, $3);
        strcpy($$.type, "unknown");
    }
    | primary_expr '(' opt_args ')' {
        char *t = new_temp();
        tac_log("    %s = call %s", t, $1.place);
        strcpy($$.place, t);
        strcpy($$.type, "unknown");
    }
    | '(' expr ')' { $$ = $2; }
    ;

opt_args:
      /* empty */
    | arg_list
    ;

arg_list:
      expr { tac_log("    param %s", $1.place); }
    | arg_list ',' expr { tac_log("    param %s", $3.place); }
    ;

%%

void yyerror(const char *s) {
    syn_err_count++;
    if (strlen(syn_err_buf) < 7800) {
        char msg[256];
        sprintf(msg, "  Syntax error at line %d, col %d: %s%c", line_num, col_num, s, 10);
        strcat(syn_err_buf, msg);
    }
}

int main(int argc, char **argv) {
    if (argc > 1) strcpy(current_lang, argv[1]);
    scope_stack[0] = 0;
    strcpy(scope_names[0], "global");

    yyparse();

    printf("===SECTION_TOKENS===%c", 10);
    print_lex_summary();

    printf("===SECTION_PARSE===%c", 10);
    printf("Method: LALR(1) bottom-up parser (GNU Bison) + Flex lexer%c%c", 10, 10);
    if (syn_err_count == 0) {
        printf("No syntax errors.%c", 10);
    } else {
        printf("Syntax errors (%d):%c%s", syn_err_count, 10, syn_err_buf);
    }

    printf("===SECTION_AST===%c", 10);
    if (syn_err_count > 0) printf("(Partial AST: syntax errors ache)%c%c", 10, 10);
    printf("%s", ast_buf);

    printf("===SECTION_SYMBOLS===%c", 10);
    if (syn_err_count > 0) {
        printf("Skipped: age syntax error fix koro (2. Syntax tab dekho).%c", 10);
    } else {
        printf("%-16s%-12s%-22s%-6s%s%c", "NAME", "KIND", "TYPE", "LINE", "SCOPE", 10);
        printf("--------------------------------------------------------------------------------%c", 10);
        for (int i = 0; i < sym_count; i++) {
            printf("%-16s%-12s%-22s%-6d%s%c", sym_table[i].name, sym_table[i].kind, sym_table[i].type, sym_table[i].line, sym_table[i].scope_path, 10);
        }
        printf("--------------------------------------------------------------------------------%c", 10);
        printf("Total symbols: %d, scopes created: %d%c", sym_count, next_scope_id, 10);
    }

    printf("===SECTION_SEMANTIC===%c", 10);
    if (syn_err_count > 0) {
        printf("Skipped: fix the syntax errors first (see 2. Syntax tab).%c", 10);
    } else if (sem_err_count == 0) {
        printf("No semantic errors found.%c", 10);
    } else {
        printf("%s", sem_err_buf);
    }

    printf("===SECTION_TAC===%c", 10);
    if (syn_err_count > 0) {
        printf("Skipped: age syntax error fix koro (2. Syntax tab dekho).%c", 10);
    } else {
        printf("%s", strlen(tac_buf) > 0 ? tac_buf : "(no executable statements)");
    }

    return 0;
}