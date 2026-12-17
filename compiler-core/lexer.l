%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "parser.tab.h"

int line_num = 1;
int col_num = 1;

char lex_buf[65536];
int lex_pos = 0;
int token_count = 0;
int lex_err_count = 0;
char lex_err_buf[8192];
int lex_err_pos = 0;

void init_lex() {
    lex_pos = 0;
    lex_pos += sprintf(lex_buf + lex_pos, "LINE:COL   TYPE           LEXEME\n");
    lex_pos += sprintf(lex_buf + lex_pos, "--------------------------------------------------\n");
}

void log_token(const char *type, const char *lexeme, int l, int c) {
    if (token_count == 0 && lex_pos == 0) init_lex();
    token_count++;
    if (lex_pos < 64000) {
        char pos[20];
        sprintf(pos, "%d:%d", l, c);
        lex_pos += sprintf(lex_buf + lex_pos, "%-10s %-14s %s\n", pos, type, lexeme);
    }
}

void log_lex_error(int l, int c, const char *msg) {
    lex_err_count++;
    if (lex_err_pos < 7800) {
        lex_err_pos += sprintf(lex_err_buf + lex_err_pos, "  Lexical error at line %d, col %d: %s\n", l, c, msg);
    }
}

void print_lex_summary() {
    if (lex_pos == 0) init_lex();
    printf("%s", lex_buf);
    printf("--------------------------------------------------\n");
    printf("Total tokens: %d\n", token_count);
    if (lex_err_count > 0) {
        printf("\nLexical errors (%d):\n%s", lex_err_count, lex_err_buf);
    } else {
        printf("No lexical errors.\n");
    }
}

void update_pos(const char *text) {
    for (int i = 0; text[i]; i++) {
        if (text[i] == '\n') { line_num++; col_num = 1; }
        else { col_num++; }
    }
}
%}

%option noyywrap

DIGIT       [0-9]
LETTER      [a-zA-Z_$]
ID          {LETTER}({LETTER}|{DIGIT})*
INT_LIT     (0[xX][0-9a-fA-F]+|{DIGIT}+)[uUlL]*
FLOAT_LIT   ({DIGIT}+\.{DIGIT}*|\.{DIGIT}+|{DIGIT}+[eE][+-]?{DIGIT}+)[fFdD]*
STRING_LIT  \"([^\"\\\n]|\\.)*\"
CHAR_LIT    \'([^\'\\\n]|\\.)*\'

%%

[ \t\r]+            { col_num += yyleng; }
\n                  { line_num++; col_num = 1; }
"//".*              { col_num += yyleng; }
"/*"([^*]|\*+[^*/])*\*+"/"  { update_pos(yytext); }

^"#".*              { log_token("PREPROCESSOR", yytext, line_num, col_num); col_num += yyleng; }

"int"|"float"|"double"|"char"|"void"|"bool"|"boolean"|"long"|"short"|"byte"|"auto" {
    int c = col_num; col_num += yyleng;
    log_token("KEYWORD", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return TYPE_KW;
}

"if"        { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return IF; }
"else"      { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return ELSE; }
"while"     { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return WHILE; }
"for"       { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return FOR; }
"do"        { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return DO; }
"return"    { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return RETURN; }
"break"     { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return BREAK; }
"continue"  { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return CONTINUE; }
"class"     { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return CLASS; }
"struct"    { int c = col_num; col_num += yyleng; log_token("KEYWORD", yytext, line_num, c); return STRUCT; }
"public"|"private"|"protected"|"static"|"final"|"const"|"unsigned"|"signed" {
    int c = col_num; col_num += yyleng;
    log_token("KEYWORD", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return MODIFIER;
}
"using"|"namespace"|"import"|"package" {
    int c = col_num; col_num += yyleng;
    log_token("KEYWORD", yytext, line_num, c);
    return DIRECTIVE_KW;
}
"true"|"false" {
    int c = col_num; col_num += yyleng;
    log_token("KEYWORD", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return BOOL_LIT;
}
"null"|"nullptr" {
    int c = col_num; col_num += yyleng;
    log_token("KEYWORD", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return NULL_LIT;
}

{FLOAT_LIT} {
    int c = col_num; col_num += yyleng;
    log_token("FLOAT", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return FLOAT_LITERAL;
}
{INT_LIT} {
    int c = col_num; col_num += yyleng;
    log_token("INTEGER", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return INT_LITERAL;
}
{STRING_LIT} {
    int c = col_num; col_num += yyleng;
    log_token("STRING", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return STRING_LITERAL;
}
{CHAR_LIT} {
    int c = col_num; col_num += yyleng;
    log_token("CHAR", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return CHAR_LITERAL;
}
{ID} {
    int c = col_num; col_num += yyleng;
    log_token("IDENTIFIER", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    return IDENTIFIER;
}

"=="|"!="|"<="|">="|"&&"|"||"|"<<"|">>"|"++"|"--"|"+="|"-="|"*="|"/="|"%="|"::"|"->" {
    int c = col_num; col_num += yyleng;
    log_token("OPERATOR", yytext, line_num, c);
    yylval.sval = strdup(yytext);
    if (strcmp(yytext, "++") == 0 || strcmp(yytext, "--") == 0) return INC_DEC;
    if (strcmp(yytext, "+=") == 0 || strcmp(yytext, "-=") == 0 || strcmp(yytext, "*=") == 0 || strcmp(yytext, "/=") == 0 || strcmp(yytext, "%=") == 0) return COMPOUND_ASSIGN;
    if (strcmp(yytext, "&&") == 0) return AND_OP;
    if (strcmp(yytext, "||") == 0) return OR_OP;
    if (strcmp(yytext, "==") == 0 || strcmp(yytext, "!=") == 0) return EQ_OP;
    if (strcmp(yytext, "<=") == 0 || strcmp(yytext, ">=") == 0) return REL_OP;
    if (strcmp(yytext, "<<") == 0 || strcmp(yytext, ">>") == 0) return SHIFT_OP;
    if (strcmp(yytext, "::") == 0 || strcmp(yytext, "->") == 0) return SCOPE_OP;
    return IDENTIFIER;
}

[+\-*/%=<>!&|^~?:.] {
    int c = col_num; col_num += yyleng;
    log_token("OPERATOR", yytext, line_num, c);
    return yytext[0];
}

[(){}\[\];,] {
    int c = col_num; col_num += yyleng;
    log_token("DELIMITER", yytext, line_num, c);
    return yytext[0];
}

\"([^\"\\\n]|\\.)* {
    log_lex_error(line_num, col_num, "Unterminated string literal");
    col_num += yyleng;
}

. {
    char msg[64];
    sprintf(msg, "Invalid character '%c'", yytext[0]);
    log_lex_error(line_num, col_num, msg);
    col_num++;
}

%%