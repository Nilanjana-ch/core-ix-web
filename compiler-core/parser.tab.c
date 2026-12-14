
/* A Bison parser, made by GNU Bison 2.4.1.  */

/* Skeleton implementation for Bison's Yacc-like parsers in C
   
      Copyright (C) 1984, 1989, 1990, 2000, 2001, 2002, 2003, 2004, 2005, 2006
   Free Software Foundation, Inc.
   
   This program is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 3 of the License, or
   (at your option) any later version.
   
   This program is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.
   
   You should have received a copy of the GNU General Public License
   along with this program.  If not, see <http://www.gnu.org/licenses/>.  */

/* As a special exception, you may create a larger work that contains
   part or all of the Bison parser skeleton and distribute that work
   under terms of your choice, so long as that work isn't itself a
   parser generator using the skeleton or a modified version thereof
   as a parser skeleton.  Alternatively, if you modify or redistribute
   the parser skeleton itself, you may (at your option) remove this
   special exception, which will cause the skeleton and the resulting
   Bison output files to be licensed under the GNU General Public
   License without this special exception.
   
   This special exception was added by the Free Software Foundation in
   version 2.2 of Bison.  */

/* C LALR(1) parser skeleton written by Richard Stallman, by
   simplifying the original so-called "semantic" parser.  */

/* All symbols defined below should begin with yy or YY, to avoid
   infringing on user name space.  This should be done even for local
   variables, as they might otherwise be expanded by user macros.
   There are some unavoidable exceptions within include files to
   define necessary library symbols; they are noted "INFRINGES ON
   USER NAME SPACE" below.  */

/* Identify Bison output.  */
#define YYBISON 1

/* Bison version.  */
#define YYBISON_VERSION "2.4.1"

/* Skeleton name.  */
#define YYSKELETON_NAME "yacc.c"

/* Pure parsers.  */
#define YYPURE 0

/* Push parsers.  */
#define YYPUSH 0

/* Pull parsers.  */
#define YYPULL 1

/* Using locations.  */
#define YYLSP_NEEDED 0



/* Copy the first part of user declarations.  */

/* Line 189 of yacc.c  */
#line 1 "parser.y"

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


/* Line 189 of yacc.c  */
#line 263 "parser.tab.c"

/* Enabling traces.  */
#ifndef YYDEBUG
# define YYDEBUG 0
#endif

/* Enabling verbose error messages.  */
#ifdef YYERROR_VERBOSE
# undef YYERROR_VERBOSE
# define YYERROR_VERBOSE 1
#else
# define YYERROR_VERBOSE 0
#endif

/* Enabling the token table.  */
#ifndef YYTOKEN_TABLE
# define YYTOKEN_TABLE 0
#endif


/* Tokens.  */
#ifndef YYTOKENTYPE
# define YYTOKENTYPE
   /* Put the tokens into the symbol table, so that GDB and other debuggers
      know about them.  */
   enum yytokentype {
     TYPE_KW = 258,
     IDENTIFIER = 259,
     INT_LITERAL = 260,
     FLOAT_LITERAL = 261,
     STRING_LITERAL = 262,
     CHAR_LITERAL = 263,
     BOOL_LIT = 264,
     NULL_LIT = 265,
     MODIFIER = 266,
     INC_DEC = 267,
     COMPOUND_ASSIGN = 268,
     AND_OP = 269,
     OR_OP = 270,
     EQ_OP = 271,
     REL_OP = 272,
     SHIFT_OP = 273,
     SCOPE_OP = 274,
     IF = 275,
     ELSE = 276,
     WHILE = 277,
     FOR = 278,
     DO = 279,
     RETURN = 280,
     BREAK = 281,
     CONTINUE = 282,
     CLASS = 283,
     STRUCT = 284,
     DIRECTIVE_KW = 285,
     UMINUS = 286
   };
#endif



#if ! defined YYSTYPE && ! defined YYSTYPE_IS_DECLARED
typedef union YYSTYPE
{

/* Line 214 of yacc.c  */
#line 190 "parser.y"

    char *sval;
    struct {
        char place[64];
        char type[32];
    } expr;



/* Line 214 of yacc.c  */
#line 340 "parser.tab.c"
} YYSTYPE;
# define YYSTYPE_IS_TRIVIAL 1
# define yystype YYSTYPE /* obsolescent; will be withdrawn */
# define YYSTYPE_IS_DECLARED 1
#endif


/* Copy the second part of user declarations.  */


/* Line 264 of yacc.c  */
#line 352 "parser.tab.c"

#ifdef short
# undef short
#endif

#ifdef YYTYPE_UINT8
typedef YYTYPE_UINT8 yytype_uint8;
#else
typedef unsigned char yytype_uint8;
#endif

#ifdef YYTYPE_INT8
typedef YYTYPE_INT8 yytype_int8;
#elif (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
typedef signed char yytype_int8;
#else
typedef short int yytype_int8;
#endif

#ifdef YYTYPE_UINT16
typedef YYTYPE_UINT16 yytype_uint16;
#else
typedef unsigned short int yytype_uint16;
#endif

#ifdef YYTYPE_INT16
typedef YYTYPE_INT16 yytype_int16;
#else
typedef short int yytype_int16;
#endif

#ifndef YYSIZE_T
# ifdef __SIZE_TYPE__
#  define YYSIZE_T __SIZE_TYPE__
# elif defined size_t
#  define YYSIZE_T size_t
# elif ! defined YYSIZE_T && (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
#  include <stddef.h> /* INFRINGES ON USER NAME SPACE */
#  define YYSIZE_T size_t
# else
#  define YYSIZE_T unsigned int
# endif
#endif

#define YYSIZE_MAXIMUM ((YYSIZE_T) -1)

#ifndef YY_
# if YYENABLE_NLS
#  if ENABLE_NLS
#   include <libintl.h> /* INFRINGES ON USER NAME SPACE */
#   define YY_(msgid) dgettext ("bison-runtime", msgid)
#  endif
# endif
# ifndef YY_
#  define YY_(msgid) msgid
# endif
#endif

/* Suppress unused-variable warnings by "using" E.  */
#if ! defined lint || defined __GNUC__
# define YYUSE(e) ((void) (e))
#else
# define YYUSE(e) /* empty */
#endif

/* Identity function, used to suppress warnings about constant conditions.  */
#ifndef lint
# define YYID(n) (n)
#else
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static int
YYID (int yyi)
#else
static int
YYID (yyi)
    int yyi;
#endif
{
  return yyi;
}
#endif

#if ! defined yyoverflow || YYERROR_VERBOSE

/* The parser invokes alloca or malloc; define the necessary symbols.  */

# ifdef YYSTACK_USE_ALLOCA
#  if YYSTACK_USE_ALLOCA
#   ifdef __GNUC__
#    define YYSTACK_ALLOC __builtin_alloca
#   elif defined __BUILTIN_VA_ARG_INCR
#    include <alloca.h> /* INFRINGES ON USER NAME SPACE */
#   elif defined _AIX
#    define YYSTACK_ALLOC __alloca
#   elif defined _MSC_VER
#    include <malloc.h> /* INFRINGES ON USER NAME SPACE */
#    define alloca _alloca
#   else
#    define YYSTACK_ALLOC alloca
#    if ! defined _ALLOCA_H && ! defined _STDLIB_H && (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
#     include <stdlib.h> /* INFRINGES ON USER NAME SPACE */
#     ifndef _STDLIB_H
#      define _STDLIB_H 1
#     endif
#    endif
#   endif
#  endif
# endif

# ifdef YYSTACK_ALLOC
   /* Pacify GCC's `empty if-body' warning.  */
#  define YYSTACK_FREE(Ptr) do { /* empty */; } while (YYID (0))
#  ifndef YYSTACK_ALLOC_MAXIMUM
    /* The OS might guarantee only one guard page at the bottom of the stack,
       and a page size can be as small as 4096 bytes.  So we cannot safely
       invoke alloca (N) if N exceeds 4096.  Use a slightly smaller number
       to allow for a few compiler-allocated temporary stack slots.  */
#   define YYSTACK_ALLOC_MAXIMUM 4032 /* reasonable circa 2006 */
#  endif
# else
#  define YYSTACK_ALLOC YYMALLOC
#  define YYSTACK_FREE YYFREE
#  ifndef YYSTACK_ALLOC_MAXIMUM
#   define YYSTACK_ALLOC_MAXIMUM YYSIZE_MAXIMUM
#  endif
#  if (defined __cplusplus && ! defined _STDLIB_H \
       && ! ((defined YYMALLOC || defined malloc) \
	     && (defined YYFREE || defined free)))
#   include <stdlib.h> /* INFRINGES ON USER NAME SPACE */
#   ifndef _STDLIB_H
#    define _STDLIB_H 1
#   endif
#  endif
#  ifndef YYMALLOC
#   define YYMALLOC malloc
#   if ! defined malloc && ! defined _STDLIB_H && (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
void *malloc (YYSIZE_T); /* INFRINGES ON USER NAME SPACE */
#   endif
#  endif
#  ifndef YYFREE
#   define YYFREE free
#   if ! defined free && ! defined _STDLIB_H && (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
void free (void *); /* INFRINGES ON USER NAME SPACE */
#   endif
#  endif
# endif
#endif /* ! defined yyoverflow || YYERROR_VERBOSE */


#if (! defined yyoverflow \
     && (! defined __cplusplus \
	 || (defined YYSTYPE_IS_TRIVIAL && YYSTYPE_IS_TRIVIAL)))

/* A type that is properly aligned for any stack member.  */
union yyalloc
{
  yytype_int16 yyss_alloc;
  YYSTYPE yyvs_alloc;
};

/* The size of the maximum gap between one aligned stack and the next.  */
# define YYSTACK_GAP_MAXIMUM (sizeof (union yyalloc) - 1)

/* The size of an array large to enough to hold all stacks, each with
   N elements.  */
# define YYSTACK_BYTES(N) \
     ((N) * (sizeof (yytype_int16) + sizeof (YYSTYPE)) \
      + YYSTACK_GAP_MAXIMUM)

/* Copy COUNT objects from FROM to TO.  The source and destination do
   not overlap.  */
# ifndef YYCOPY
#  if defined __GNUC__ && 1 < __GNUC__
#   define YYCOPY(To, From, Count) \
      __builtin_memcpy (To, From, (Count) * sizeof (*(From)))
#  else
#   define YYCOPY(To, From, Count)		\
      do					\
	{					\
	  YYSIZE_T yyi;				\
	  for (yyi = 0; yyi < (Count); yyi++)	\
	    (To)[yyi] = (From)[yyi];		\
	}					\
      while (YYID (0))
#  endif
# endif

/* Relocate STACK from its old location to the new one.  The
   local variables YYSIZE and YYSTACKSIZE give the old and new number of
   elements in the stack, and YYPTR gives the new location of the
   stack.  Advance YYPTR to a properly aligned location for the next
   stack.  */
# define YYSTACK_RELOCATE(Stack_alloc, Stack)				\
    do									\
      {									\
	YYSIZE_T yynewbytes;						\
	YYCOPY (&yyptr->Stack_alloc, Stack, yysize);			\
	Stack = &yyptr->Stack_alloc;					\
	yynewbytes = yystacksize * sizeof (*Stack) + YYSTACK_GAP_MAXIMUM; \
	yyptr += yynewbytes / sizeof (*yyptr);				\
      }									\
    while (YYID (0))

#endif

/* YYFINAL -- State number of the termination state.  */
#define YYFINAL  3
/* YYLAST -- Last index in YYTABLE.  */
#define YYLAST   255

/* YYNTOKENS -- Number of terminals.  */
#define YYNTOKENS  52
/* YYNNTS -- Number of nonterminals.  */
#define YYNNTS  40
/* YYNRULES -- Number of rules.  */
#define YYNRULES  105
/* YYNRULES -- Number of states.  */
#define YYNSTATES  179

/* YYTRANSLATE(YYLEX) -- Bison symbol number corresponding to YYLEX.  */
#define YYUNDEFTOK  2
#define YYMAXUTOK   286

#define YYTRANSLATE(YYX)						\
  ((unsigned int) (YYX) <= YYMAXUTOK ? yytranslate[YYX] : YYUNDEFTOK)

/* YYTRANSLATE[YYLEX] -- Bison symbol number corresponding to YYLEX.  */
static const yytype_uint8 yytranslate[] =
{
       0,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,    39,     2,     2,     2,    38,    46,     2,
      49,    50,    36,    34,    51,    35,    43,    37,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,    42,
      32,    31,    33,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,    44,     2,    45,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,    47,     2,    48,    40,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     2,     2,     2,     2,
       2,     2,     2,     2,     2,     2,     1,     2,     3,     4,
       5,     6,     7,     8,     9,    10,    11,    12,    13,    14,
      15,    16,    17,    18,    19,    20,    21,    22,    23,    24,
      25,    26,    27,    28,    29,    30,    41
};

#if YYDEBUG
/* YYPRHS[YYN] -- Index of the first RHS symbol of rule number YYN in
   YYRHS.  */
static const yytype_uint16 yyprhs[] =
{
       0,     0,     3,     4,     7,     8,    11,    13,    15,    17,
      19,    22,    26,    31,    37,    39,    42,    46,    50,    51,
      54,    57,    60,    64,    67,    70,    71,    80,    81,    83,
      84,    87,    90,    91,   101,   102,   104,   106,   110,   113,
     114,   119,   120,   123,   125,   127,   130,   131,   139,   140,
     141,   149,   150,   160,   164,   167,   170,   172,   175,   176,
     179,   181,   184,   186,   187,   189,   193,   199,   201,   203,
     207,   211,   213,   217,   221,   223,   227,   231,   235,   239,
     243,   245,   249,   253,   255,   259,   263,   267,   269,   272,
     275,   278,   281,   283,   285,   287,   289,   291,   293,   295,
     299,   304,   308,   309,   311,   313
};

/* YYRHS -- A `-1'-separated list of the rules' RHS.  */
static const yytype_int8 yyrhs[] =
{
      53,     0,    -1,    -1,    54,    55,    -1,    -1,    55,    56,
      -1,    57,    -1,    61,    -1,    65,    -1,    81,    -1,     1,
      42,    -1,    30,    58,    42,    -1,    30,    30,    58,    42,
      -1,    30,     4,    31,     4,    42,    -1,     4,    -1,    58,
       4,    -1,    58,    43,     4,    -1,    58,    19,     4,    -1,
      -1,    59,    11,    -1,    59,     3,    -1,    59,     4,    -1,
      60,    44,    45,    -1,    60,    36,    -1,    60,    46,    -1,
      -1,    59,    28,     4,    62,    47,    64,    48,    63,    -1,
      -1,    42,    -1,    -1,    64,    65,    -1,    64,    81,    -1,
      -1,    60,     4,    49,    66,    67,    50,    47,    72,    48,
      -1,    -1,    68,    -1,    69,    -1,    68,    51,    69,    -1,
      60,     4,    -1,    -1,    47,    71,    72,    48,    -1,    -1,
      72,    73,    -1,    70,    -1,    81,    -1,    82,    42,    -1,
      -1,    20,    49,    82,    50,    74,    73,    78,    -1,    -1,
      -1,    22,    49,    75,    82,    50,    76,    73,    -1,    -1,
      23,    49,    77,    79,    80,    42,    80,    50,    73,    -1,
      25,    80,    42,    -1,    26,    42,    -1,    27,    42,    -1,
      42,    -1,     1,    42,    -1,    -1,    21,    73,    -1,    81,
      -1,    82,    42,    -1,    42,    -1,    -1,    82,    -1,    60,
       4,    42,    -1,    60,     4,    31,    82,    42,    -1,    83,
      -1,    84,    -1,     4,    31,    83,    -1,     4,    13,    83,
      -1,    85,    -1,    84,    14,    85,    -1,    84,    15,    85,
      -1,    86,    -1,    85,    32,    86,    -1,    85,    33,    86,
      -1,    85,    17,    86,    -1,    85,    16,    86,    -1,    85,
      18,    86,    -1,    87,    -1,    86,    34,    87,    -1,    86,
      35,    87,    -1,    88,    -1,    87,    36,    88,    -1,    87,
      37,    88,    -1,    87,    38,    88,    -1,    89,    -1,    35,
      88,    -1,    39,    88,    -1,     4,    12,    -1,    12,     4,
      -1,     5,    -1,     6,    -1,     7,    -1,     8,    -1,     9,
      -1,    10,    -1,     4,    -1,    89,    43,     4,    -1,    89,
      49,    90,    50,    -1,    49,    82,    50,    -1,    -1,    91,
      -1,    82,    -1,    91,    51,    82,    -1
};

/* YYRLINE[YYN] -- source line where rule number YYN was defined.  */
static const yytype_uint16 yyrline[] =
{
       0,   218,   218,   218,   222,   224,   228,   229,   230,   231,
     232,   236,   237,   238,   242,   243,   244,   245,   249,   250,
     254,   255,   256,   257,   258,   262,   262,   271,   271,   273,
     275,   276,   280,   280,   294,   296,   300,   301,   305,   312,
     312,   322,   324,   328,   329,   330,   331,   331,   336,   340,
     336,   344,   344,   352,   361,   362,   363,   364,   367,   369,
     373,   374,   375,   379,   380,   384,   388,   397,   401,   402,
     409,   421,   422,   427,   435,   436,   441,   446,   451,   456,
     463,   464,   470,   479,   480,   485,   490,   498,   499,   504,
     509,   516,   524,   525,   526,   527,   528,   529,   530,   535,
     539,   545,   548,   550,   554,   555
};
#endif

#if YYDEBUG || YYERROR_VERBOSE || YYTOKEN_TABLE
/* YYTNAME[SYMBOL-NUM] -- String name of the symbol SYMBOL-NUM.
   First, the terminals, then, starting at YYNTOKENS, nonterminals.  */
static const char *const yytname[] =
{
  "$end", "error", "$undefined", "TYPE_KW", "IDENTIFIER", "INT_LITERAL",
  "FLOAT_LITERAL", "STRING_LITERAL", "CHAR_LITERAL", "BOOL_LIT",
  "NULL_LIT", "MODIFIER", "INC_DEC", "COMPOUND_ASSIGN", "AND_OP", "OR_OP",
  "EQ_OP", "REL_OP", "SHIFT_OP", "SCOPE_OP", "IF", "ELSE", "WHILE", "FOR",
  "DO", "RETURN", "BREAK", "CONTINUE", "CLASS", "STRUCT", "DIRECTIVE_KW",
  "'='", "'<'", "'>'", "'+'", "'-'", "'*'", "'/'", "'%'", "'!'", "'~'",
  "UMINUS", "';'", "'.'", "'['", "']'", "'&'", "'{'", "'}'", "'('", "')'",
  "','", "$accept", "program", "$@1", "top_items", "top_item", "directive",
  "directive_rest", "opt_mods", "type_spec", "class_decl", "$@2",
  "opt_semi", "class_members", "func_decl", "$@3", "opt_params",
  "param_list", "param", "block", "$@4", "stmt_list", "stmt", "$@5", "$@6",
  "$@7", "$@8", "opt_else", "for_init", "opt_expr", "var_decl", "expr",
  "assign_expr", "logical_expr", "rel_expr", "add_expr", "mul_expr",
  "unary_expr", "primary_expr", "opt_args", "arg_list", 0
};
#endif

# ifdef YYPRINT
/* YYTOKNUM[YYLEX-NUM] -- Internal token number corresponding to
   token YYLEX-NUM.  */
static const yytype_uint16 yytoknum[] =
{
       0,   256,   257,   258,   259,   260,   261,   262,   263,   264,
     265,   266,   267,   268,   269,   270,   271,   272,   273,   274,
     275,   276,   277,   278,   279,   280,   281,   282,   283,   284,
     285,    61,    60,    62,    43,    45,    42,    47,    37,    33,
     126,   286,    59,    46,    91,    93,    38,   123,   125,    40,
      41,    44
};
# endif

/* YYR1[YYN] -- Symbol number of symbol that rule YYN derives.  */
static const yytype_uint8 yyr1[] =
{
       0,    52,    54,    53,    55,    55,    56,    56,    56,    56,
      56,    57,    57,    57,    58,    58,    58,    58,    59,    59,
      60,    60,    60,    60,    60,    62,    61,    63,    63,    64,
      64,    64,    66,    65,    67,    67,    68,    68,    69,    71,
      70,    72,    72,    73,    73,    73,    74,    73,    75,    76,
      73,    77,    73,    73,    73,    73,    73,    73,    78,    78,
      79,    79,    79,    80,    80,    81,    81,    82,    83,    83,
      83,    84,    84,    84,    85,    85,    85,    85,    85,    85,
      86,    86,    86,    87,    87,    87,    87,    88,    88,    88,
      88,    88,    89,    89,    89,    89,    89,    89,    89,    89,
      89,    89,    90,    90,    91,    91
};

/* YYR2[YYN] -- Number of symbols composing right hand side of rule YYN.  */
static const yytype_uint8 yyr2[] =
{
       0,     2,     0,     2,     0,     2,     1,     1,     1,     1,
       2,     3,     4,     5,     1,     2,     3,     3,     0,     2,
       2,     2,     3,     2,     2,     0,     8,     0,     1,     0,
       2,     2,     0,     9,     0,     1,     1,     3,     2,     0,
       4,     0,     2,     1,     1,     2,     0,     7,     0,     0,
       7,     0,     9,     3,     2,     2,     1,     2,     0,     2,
       1,     2,     1,     0,     1,     3,     5,     1,     1,     3,
       3,     1,     3,     3,     1,     3,     3,     3,     3,     3,
       1,     3,     3,     1,     3,     3,     3,     1,     2,     2,
       2,     2,     1,     1,     1,     1,     1,     1,     1,     3,
       4,     3,     0,     1,     1,     3
};

/* YYDEFACT[STATE-NAME] -- Default rule to reduce with in state
   STATE-NUM when YYTABLE doesn't specify something else to do.  Zero
   means the default is an error.  */
static const yytype_uint8 yydefact[] =
{
       2,     0,     4,     1,     0,     0,     0,     5,     6,     0,
       0,     7,     8,     9,    10,    14,     0,     0,    20,    21,
      19,     0,     0,    23,     0,    24,     0,    14,     0,    15,
       0,    11,     0,    25,     0,    65,    32,    22,     0,    12,
      17,    16,     0,    98,    92,    93,    94,    95,    96,    97,
       0,     0,     0,     0,     0,    67,    68,    71,    74,    80,
      83,    87,    18,    13,    29,    90,     0,     0,    91,    98,
      88,    89,     0,    66,     0,     0,     0,     0,     0,     0,
       0,     0,     0,     0,     0,     0,     0,   102,     0,     0,
       0,    35,    36,    18,    70,    69,   101,    72,    73,    78,
      77,    79,    75,    76,    81,    82,    84,    85,    86,    99,
     104,     0,   103,    38,     0,    18,    27,    30,    31,   100,
       0,    41,    37,    28,    26,   105,     0,     0,     0,     0,
       0,    63,     0,     0,    56,    39,    33,     0,    43,    42,
      44,     0,    57,     0,    48,    51,     0,    64,    54,    55,
      41,     0,    45,     0,     0,    18,    53,     0,    46,     0,
      62,    63,    60,     0,    40,     0,    49,     0,    61,    58,
       0,    63,     0,    47,    50,     0,    59,     0,    52
};

/* YYDEFGOTO[NTERM-NUM].  */
static const yytype_int16 yydefgoto[] =
{
      -1,     1,     2,     4,     7,     8,    17,    88,   137,    11,
      42,   124,    93,    12,    62,    90,    91,    92,   138,   150,
     126,   139,   165,   154,   170,   155,   173,   161,   146,   140,
     141,    55,    56,    57,    58,    59,    60,    61,   111,   112
};

/* YYPACT[STATE-NUM] -- Index in YYTABLE of the portion describing
   STATE-NUM.  */
#define YYPACT_NINF -132
static const yytype_int16 yypact[] =
{
    -132,    33,  -132,  -132,   149,   -11,    22,  -132,  -132,    71,
      11,  -132,  -132,  -132,  -132,     4,    67,     0,  -132,  -132,
    -132,    82,   -10,  -132,    43,  -132,    86,  -132,    34,  -132,
      88,  -132,    90,  -132,   182,  -132,  -132,  -132,    69,  -132,
    -132,  -132,    77,     5,  -132,  -132,  -132,  -132,  -132,  -132,
     125,   206,   206,   182,    94,  -132,    31,    99,    74,   144,
    -132,    30,   107,  -132,  -132,  -132,   182,   182,  -132,   161,
    -132,  -132,   124,  -132,   206,   206,   206,   206,   206,   206,
     206,   206,   206,   206,   206,   206,   172,   182,    92,    12,
     134,   142,  -132,   148,  -132,  -132,  -132,    99,    99,    74,
      74,    74,    74,    74,   144,   144,  -132,  -132,  -132,  -132,
    -132,   147,   150,  -132,   151,  -132,   158,  -132,  -132,  -132,
     182,  -132,  -132,  -132,  -132,  -132,     2,   166,   170,   171,
     173,   182,   181,   183,  -132,  -132,  -132,    68,  -132,  -132,
    -132,   184,  -132,   182,  -132,  -132,   185,  -132,  -132,  -132,
    -132,    -8,  -132,   174,   182,   160,  -132,    58,  -132,   178,
    -132,   182,  -132,   187,  -132,   136,  -132,   188,  -132,   211,
     136,   182,   136,  -132,  -132,   186,  -132,   136,  -132
};

/* YYPGOTO[NTERM-NUM].  */
static const yytype_int16 yypgoto[] =
{
    -132,  -132,  -132,  -132,  -132,  -132,   217,   230,    -2,  -132,
    -132,  -132,  -132,   145,  -132,  -132,  -132,   120,  -132,  -132,
      87,   -47,  -132,  -132,  -132,  -132,  -132,  -132,  -131,    -4,
     -33,    53,  -132,    52,   127,    73,    50,  -132,  -132,  -132
};

/* YYTABLE[YYPACT[STATE-NUM]].  What to do in state STATE-NUM.  If
   positive, shift that token.  If negative, reduce the rule which
   number is the opposite.  If zero, do what YYDEFACT says.
   If YYTABLE_NINF, syntax error.  */
#define YYTABLE_NINF -35
static const yytype_int16 yytable[] =
{
      13,    54,    10,   127,    29,   -18,    43,    44,    45,    46,
      47,    48,    49,   -18,    50,    22,   113,    65,    66,    30,
      72,    34,   128,    34,   129,   130,    15,   131,   132,   133,
     167,    14,    35,     3,    35,    26,    67,    51,    29,    36,
     175,    52,    31,    32,   134,    74,    75,    23,    23,   135,
     136,    53,    16,    30,   110,    24,    24,    25,    25,   127,
      89,   -18,    43,    44,    45,    46,    47,    48,    49,   -18,
      50,    27,   151,    86,    18,    19,    39,    32,   128,    87,
     129,   130,    20,   131,   132,   133,    33,   125,    37,   118,
      38,    10,    40,    51,    41,    18,    19,    52,   147,    21,
     134,    70,    71,    20,    23,   135,   164,    53,    81,    82,
     153,    63,    24,    89,    25,    76,    77,    78,   169,    94,
      95,   159,   163,   174,    64,   176,    97,    98,   147,    68,
     178,    79,    80,   106,   107,   108,    73,   127,   147,   -18,
      43,    44,    45,    46,    47,    48,    49,   -18,    50,    -3,
       5,   162,   -18,   -18,   104,   105,   128,   -34,   129,   130,
     -18,   131,   132,   133,    43,    44,    45,    46,    47,    48,
      49,    51,    50,    65,    96,    52,   109,   -18,   134,     6,
      83,    84,    85,   135,   114,    53,    43,    44,    45,    46,
      47,    48,    49,   115,    50,    51,   116,   119,   121,    52,
     123,   120,   160,    99,   100,   101,   102,   103,   142,    53,
      69,    44,    45,    46,    47,    48,    49,    51,    50,   143,
     144,    52,   145,   148,   158,   149,   152,   156,   166,   168,
     171,    53,   172,    28,     9,   122,   177,   157,   117,     0,
       0,    51,     0,     0,     0,    52,     0,     0,     0,     0,
       0,     0,     0,     0,     0,    53
};

static const yytype_int16 yycheck[] =
{
       4,    34,     4,     1,     4,     3,     4,     5,     6,     7,
       8,     9,    10,    11,    12,     4,     4,    12,    13,    19,
      53,    31,    20,    31,    22,    23,     4,    25,    26,    27,
     161,    42,    42,     0,    42,    31,    31,    35,     4,    49,
     171,    39,    42,    43,    42,    14,    15,    36,    36,    47,
      48,    49,    30,    19,    87,    44,    44,    46,    46,     1,
      62,     3,     4,     5,     6,     7,     8,     9,    10,    11,
      12,     4,     4,    43,     3,     4,    42,    43,    20,    49,
      22,    23,    11,    25,    26,    27,     4,   120,    45,    93,
       4,    93,     4,    35,     4,     3,     4,    39,   131,    28,
      42,    51,    52,    11,    36,    47,    48,    49,    34,    35,
     143,    42,    44,   115,    46,    16,    17,    18,   165,    66,
      67,   154,   155,   170,    47,   172,    74,    75,   161,     4,
     177,    32,    33,    83,    84,    85,    42,     1,   171,     3,
       4,     5,     6,     7,     8,     9,    10,    11,    12,     0,
       1,   155,     3,     4,    81,    82,    20,    50,    22,    23,
      11,    25,    26,    27,     4,     5,     6,     7,     8,     9,
      10,    35,    12,    12,    50,    39,     4,    28,    42,    30,
      36,    37,    38,    47,    50,    49,     4,     5,     6,     7,
       8,     9,    10,    51,    12,    35,    48,    50,    47,    39,
      42,    51,    42,    76,    77,    78,    79,    80,    42,    49,
       4,     5,     6,     7,     8,     9,    10,    35,    12,    49,
      49,    39,    49,    42,    50,    42,    42,    42,    50,    42,
      42,    49,    21,    16,     4,   115,    50,   150,    93,    -1,
      -1,    35,    -1,    -1,    -1,    39,    -1,    -1,    -1,    -1,
      -1,    -1,    -1,    -1,    -1,    49
};

/* YYSTOS[STATE-NUM] -- The (internal number of the) accessing
   symbol of state STATE-NUM.  */
static const yytype_uint8 yystos[] =
{
       0,    53,    54,     0,    55,     1,    30,    56,    57,    59,
      60,    61,    65,    81,    42,     4,    30,    58,     3,     4,
      11,    28,     4,    36,    44,    46,    31,     4,    58,     4,
      19,    42,    43,     4,    31,    42,    49,    45,     4,    42,
       4,     4,    62,     4,     5,     6,     7,     8,     9,    10,
      12,    35,    39,    49,    82,    83,    84,    85,    86,    87,
      88,    89,    66,    42,    47,    12,    13,    31,     4,     4,
      88,    88,    82,    42,    14,    15,    16,    17,    18,    32,
      33,    34,    35,    36,    37,    38,    43,    49,    59,    60,
      67,    68,    69,    64,    83,    83,    50,    85,    85,    86,
      86,    86,    86,    86,    87,    87,    88,    88,    88,     4,
      82,    90,    91,     4,    50,    51,    48,    65,    81,    50,
      51,    47,    69,    42,    63,    82,    72,     1,    20,    22,
      23,    25,    26,    27,    42,    47,    48,    60,    70,    73,
      81,    82,    42,    49,    49,    49,    80,    82,    42,    42,
      71,     4,    42,    82,    75,    77,    42,    72,    50,    82,
      42,    79,    81,    82,    48,    74,    50,    80,    42,    73,
      76,    42,    21,    78,    73,    80,    73,    50,    73
};

#define yyerrok		(yyerrstatus = 0)
#define yyclearin	(yychar = YYEMPTY)
#define YYEMPTY		(-2)
#define YYEOF		0

#define YYACCEPT	goto yyacceptlab
#define YYABORT		goto yyabortlab
#define YYERROR		goto yyerrorlab


/* Like YYERROR except do call yyerror.  This remains here temporarily
   to ease the transition to the new meaning of YYERROR, for GCC.
   Once GCC version 2 has supplanted version 1, this can go.  */

#define YYFAIL		goto yyerrlab

#define YYRECOVERING()  (!!yyerrstatus)

#define YYBACKUP(Token, Value)					\
do								\
  if (yychar == YYEMPTY && yylen == 1)				\
    {								\
      yychar = (Token);						\
      yylval = (Value);						\
      yytoken = YYTRANSLATE (yychar);				\
      YYPOPSTACK (1);						\
      goto yybackup;						\
    }								\
  else								\
    {								\
      yyerror (YY_("syntax error: cannot back up")); \
      YYERROR;							\
    }								\
while (YYID (0))


#define YYTERROR	1
#define YYERRCODE	256


/* YYLLOC_DEFAULT -- Set CURRENT to span from RHS[1] to RHS[N].
   If N is 0, then set CURRENT to the empty location which ends
   the previous symbol: RHS[0] (always defined).  */

#define YYRHSLOC(Rhs, K) ((Rhs)[K])
#ifndef YYLLOC_DEFAULT
# define YYLLOC_DEFAULT(Current, Rhs, N)				\
    do									\
      if (YYID (N))                                                    \
	{								\
	  (Current).first_line   = YYRHSLOC (Rhs, 1).first_line;	\
	  (Current).first_column = YYRHSLOC (Rhs, 1).first_column;	\
	  (Current).last_line    = YYRHSLOC (Rhs, N).last_line;		\
	  (Current).last_column  = YYRHSLOC (Rhs, N).last_column;	\
	}								\
      else								\
	{								\
	  (Current).first_line   = (Current).last_line   =		\
	    YYRHSLOC (Rhs, 0).last_line;				\
	  (Current).first_column = (Current).last_column =		\
	    YYRHSLOC (Rhs, 0).last_column;				\
	}								\
    while (YYID (0))
#endif


/* YY_LOCATION_PRINT -- Print the location on the stream.
   This macro was not mandated originally: define only if we know
   we won't break user code: when these are the locations we know.  */

#ifndef YY_LOCATION_PRINT
# if YYLTYPE_IS_TRIVIAL
#  define YY_LOCATION_PRINT(File, Loc)			\
     fprintf (File, "%d.%d-%d.%d",			\
	      (Loc).first_line, (Loc).first_column,	\
	      (Loc).last_line,  (Loc).last_column)
# else
#  define YY_LOCATION_PRINT(File, Loc) ((void) 0)
# endif
#endif


/* YYLEX -- calling `yylex' with the right arguments.  */

#ifdef YYLEX_PARAM
# define YYLEX yylex (YYLEX_PARAM)
#else
# define YYLEX yylex ()
#endif

/* Enable debugging if requested.  */
#if YYDEBUG

# ifndef YYFPRINTF
#  include <stdio.h> /* INFRINGES ON USER NAME SPACE */
#  define YYFPRINTF fprintf
# endif

# define YYDPRINTF(Args)			\
do {						\
  if (yydebug)					\
    YYFPRINTF Args;				\
} while (YYID (0))

# define YY_SYMBOL_PRINT(Title, Type, Value, Location)			  \
do {									  \
  if (yydebug)								  \
    {									  \
      YYFPRINTF (stderr, "%s ", Title);					  \
      yy_symbol_print (stderr,						  \
		  Type, Value); \
      YYFPRINTF (stderr, "\n");						  \
    }									  \
} while (YYID (0))


/*--------------------------------.
| Print this symbol on YYOUTPUT.  |
`--------------------------------*/

/*ARGSUSED*/
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static void
yy_symbol_value_print (FILE *yyoutput, int yytype, YYSTYPE const * const yyvaluep)
#else
static void
yy_symbol_value_print (yyoutput, yytype, yyvaluep)
    FILE *yyoutput;
    int yytype;
    YYSTYPE const * const yyvaluep;
#endif
{
  if (!yyvaluep)
    return;
# ifdef YYPRINT
  if (yytype < YYNTOKENS)
    YYPRINT (yyoutput, yytoknum[yytype], *yyvaluep);
# else
  YYUSE (yyoutput);
# endif
  switch (yytype)
    {
      default:
	break;
    }
}


/*--------------------------------.
| Print this symbol on YYOUTPUT.  |
`--------------------------------*/

#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static void
yy_symbol_print (FILE *yyoutput, int yytype, YYSTYPE const * const yyvaluep)
#else
static void
yy_symbol_print (yyoutput, yytype, yyvaluep)
    FILE *yyoutput;
    int yytype;
    YYSTYPE const * const yyvaluep;
#endif
{
  if (yytype < YYNTOKENS)
    YYFPRINTF (yyoutput, "token %s (", yytname[yytype]);
  else
    YYFPRINTF (yyoutput, "nterm %s (", yytname[yytype]);

  yy_symbol_value_print (yyoutput, yytype, yyvaluep);
  YYFPRINTF (yyoutput, ")");
}

/*------------------------------------------------------------------.
| yy_stack_print -- Print the state stack from its BOTTOM up to its |
| TOP (included).                                                   |
`------------------------------------------------------------------*/

#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static void
yy_stack_print (yytype_int16 *yybottom, yytype_int16 *yytop)
#else
static void
yy_stack_print (yybottom, yytop)
    yytype_int16 *yybottom;
    yytype_int16 *yytop;
#endif
{
  YYFPRINTF (stderr, "Stack now");
  for (; yybottom <= yytop; yybottom++)
    {
      int yybot = *yybottom;
      YYFPRINTF (stderr, " %d", yybot);
    }
  YYFPRINTF (stderr, "\n");
}

# define YY_STACK_PRINT(Bottom, Top)				\
do {								\
  if (yydebug)							\
    yy_stack_print ((Bottom), (Top));				\
} while (YYID (0))


/*------------------------------------------------.
| Report that the YYRULE is going to be reduced.  |
`------------------------------------------------*/

#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static void
yy_reduce_print (YYSTYPE *yyvsp, int yyrule)
#else
static void
yy_reduce_print (yyvsp, yyrule)
    YYSTYPE *yyvsp;
    int yyrule;
#endif
{
  int yynrhs = yyr2[yyrule];
  int yyi;
  unsigned long int yylno = yyrline[yyrule];
  YYFPRINTF (stderr, "Reducing stack by rule %d (line %lu):\n",
	     yyrule - 1, yylno);
  /* The symbols being reduced.  */
  for (yyi = 0; yyi < yynrhs; yyi++)
    {
      YYFPRINTF (stderr, "   $%d = ", yyi + 1);
      yy_symbol_print (stderr, yyrhs[yyprhs[yyrule] + yyi],
		       &(yyvsp[(yyi + 1) - (yynrhs)])
		       		       );
      YYFPRINTF (stderr, "\n");
    }
}

# define YY_REDUCE_PRINT(Rule)		\
do {					\
  if (yydebug)				\
    yy_reduce_print (yyvsp, Rule); \
} while (YYID (0))

/* Nonzero means print parse trace.  It is left uninitialized so that
   multiple parsers can coexist.  */
int yydebug;
#else /* !YYDEBUG */
# define YYDPRINTF(Args)
# define YY_SYMBOL_PRINT(Title, Type, Value, Location)
# define YY_STACK_PRINT(Bottom, Top)
# define YY_REDUCE_PRINT(Rule)
#endif /* !YYDEBUG */


/* YYINITDEPTH -- initial size of the parser's stacks.  */
#ifndef	YYINITDEPTH
# define YYINITDEPTH 200
#endif

/* YYMAXDEPTH -- maximum size the stacks can grow to (effective only
   if the built-in stack extension method is used).

   Do not make this value too large; the results are undefined if
   YYSTACK_ALLOC_MAXIMUM < YYSTACK_BYTES (YYMAXDEPTH)
   evaluated with infinite-precision integer arithmetic.  */

#ifndef YYMAXDEPTH
# define YYMAXDEPTH 10000
#endif



#if YYERROR_VERBOSE

# ifndef yystrlen
#  if defined __GLIBC__ && defined _STRING_H
#   define yystrlen strlen
#  else
/* Return the length of YYSTR.  */
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static YYSIZE_T
yystrlen (const char *yystr)
#else
static YYSIZE_T
yystrlen (yystr)
    const char *yystr;
#endif
{
  YYSIZE_T yylen;
  for (yylen = 0; yystr[yylen]; yylen++)
    continue;
  return yylen;
}
#  endif
# endif

# ifndef yystpcpy
#  if defined __GLIBC__ && defined _STRING_H && defined _GNU_SOURCE
#   define yystpcpy stpcpy
#  else
/* Copy YYSRC to YYDEST, returning the address of the terminating '\0' in
   YYDEST.  */
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static char *
yystpcpy (char *yydest, const char *yysrc)
#else
static char *
yystpcpy (yydest, yysrc)
    char *yydest;
    const char *yysrc;
#endif
{
  char *yyd = yydest;
  const char *yys = yysrc;

  while ((*yyd++ = *yys++) != '\0')
    continue;

  return yyd - 1;
}
#  endif
# endif

# ifndef yytnamerr
/* Copy to YYRES the contents of YYSTR after stripping away unnecessary
   quotes and backslashes, so that it's suitable for yyerror.  The
   heuristic is that double-quoting is unnecessary unless the string
   contains an apostrophe, a comma, or backslash (other than
   backslash-backslash).  YYSTR is taken from yytname.  If YYRES is
   null, do not copy; instead, return the length of what the result
   would have been.  */
static YYSIZE_T
yytnamerr (char *yyres, const char *yystr)
{
  if (*yystr == '"')
    {
      YYSIZE_T yyn = 0;
      char const *yyp = yystr;

      for (;;)
	switch (*++yyp)
	  {
	  case '\'':
	  case ',':
	    goto do_not_strip_quotes;

	  case '\\':
	    if (*++yyp != '\\')
	      goto do_not_strip_quotes;
	    /* Fall through.  */
	  default:
	    if (yyres)
	      yyres[yyn] = *yyp;
	    yyn++;
	    break;

	  case '"':
	    if (yyres)
	      yyres[yyn] = '\0';
	    return yyn;
	  }
    do_not_strip_quotes: ;
    }

  if (! yyres)
    return yystrlen (yystr);

  return yystpcpy (yyres, yystr) - yyres;
}
# endif

/* Copy into YYRESULT an error message about the unexpected token
   YYCHAR while in state YYSTATE.  Return the number of bytes copied,
   including the terminating null byte.  If YYRESULT is null, do not
   copy anything; just return the number of bytes that would be
   copied.  As a special case, return 0 if an ordinary "syntax error"
   message will do.  Return YYSIZE_MAXIMUM if overflow occurs during
   size calculation.  */
static YYSIZE_T
yysyntax_error (char *yyresult, int yystate, int yychar)
{
  int yyn = yypact[yystate];

  if (! (YYPACT_NINF < yyn && yyn <= YYLAST))
    return 0;
  else
    {
      int yytype = YYTRANSLATE (yychar);
      YYSIZE_T yysize0 = yytnamerr (0, yytname[yytype]);
      YYSIZE_T yysize = yysize0;
      YYSIZE_T yysize1;
      int yysize_overflow = 0;
      enum { YYERROR_VERBOSE_ARGS_MAXIMUM = 5 };
      char const *yyarg[YYERROR_VERBOSE_ARGS_MAXIMUM];
      int yyx;

# if 0
      /* This is so xgettext sees the translatable formats that are
	 constructed on the fly.  */
      YY_("syntax error, unexpected %s");
      YY_("syntax error, unexpected %s, expecting %s");
      YY_("syntax error, unexpected %s, expecting %s or %s");
      YY_("syntax error, unexpected %s, expecting %s or %s or %s");
      YY_("syntax error, unexpected %s, expecting %s or %s or %s or %s");
# endif
      char *yyfmt;
      char const *yyf;
      static char const yyunexpected[] = "syntax error, unexpected %s";
      static char const yyexpecting[] = ", expecting %s";
      static char const yyor[] = " or %s";
      char yyformat[sizeof yyunexpected
		    + sizeof yyexpecting - 1
		    + ((YYERROR_VERBOSE_ARGS_MAXIMUM - 2)
		       * (sizeof yyor - 1))];
      char const *yyprefix = yyexpecting;

      /* Start YYX at -YYN if negative to avoid negative indexes in
	 YYCHECK.  */
      int yyxbegin = yyn < 0 ? -yyn : 0;

      /* Stay within bounds of both yycheck and yytname.  */
      int yychecklim = YYLAST - yyn + 1;
      int yyxend = yychecklim < YYNTOKENS ? yychecklim : YYNTOKENS;
      int yycount = 1;

      yyarg[0] = yytname[yytype];
      yyfmt = yystpcpy (yyformat, yyunexpected);

      for (yyx = yyxbegin; yyx < yyxend; ++yyx)
	if (yycheck[yyx + yyn] == yyx && yyx != YYTERROR)
	  {
	    if (yycount == YYERROR_VERBOSE_ARGS_MAXIMUM)
	      {
		yycount = 1;
		yysize = yysize0;
		yyformat[sizeof yyunexpected - 1] = '\0';
		break;
	      }
	    yyarg[yycount++] = yytname[yyx];
	    yysize1 = yysize + yytnamerr (0, yytname[yyx]);
	    yysize_overflow |= (yysize1 < yysize);
	    yysize = yysize1;
	    yyfmt = yystpcpy (yyfmt, yyprefix);
	    yyprefix = yyor;
	  }

      yyf = YY_(yyformat);
      yysize1 = yysize + yystrlen (yyf);
      yysize_overflow |= (yysize1 < yysize);
      yysize = yysize1;

      if (yysize_overflow)
	return YYSIZE_MAXIMUM;

      if (yyresult)
	{
	  /* Avoid sprintf, as that infringes on the user's name space.
	     Don't have undefined behavior even if the translation
	     produced a string with the wrong number of "%s"s.  */
	  char *yyp = yyresult;
	  int yyi = 0;
	  while ((*yyp = *yyf) != '\0')
	    {
	      if (*yyp == '%' && yyf[1] == 's' && yyi < yycount)
		{
		  yyp += yytnamerr (yyp, yyarg[yyi++]);
		  yyf += 2;
		}
	      else
		{
		  yyp++;
		  yyf++;
		}
	    }
	}
      return yysize;
    }
}
#endif /* YYERROR_VERBOSE */


/*-----------------------------------------------.
| Release the memory associated to this symbol.  |
`-----------------------------------------------*/

/*ARGSUSED*/
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
static void
yydestruct (const char *yymsg, int yytype, YYSTYPE *yyvaluep)
#else
static void
yydestruct (yymsg, yytype, yyvaluep)
    const char *yymsg;
    int yytype;
    YYSTYPE *yyvaluep;
#endif
{
  YYUSE (yyvaluep);

  if (!yymsg)
    yymsg = "Deleting";
  YY_SYMBOL_PRINT (yymsg, yytype, yyvaluep, yylocationp);

  switch (yytype)
    {

      default:
	break;
    }
}

/* Prevent warnings from -Wmissing-prototypes.  */
#ifdef YYPARSE_PARAM
#if defined __STDC__ || defined __cplusplus
int yyparse (void *YYPARSE_PARAM);
#else
int yyparse ();
#endif
#else /* ! YYPARSE_PARAM */
#if defined __STDC__ || defined __cplusplus
int yyparse (void);
#else
int yyparse ();
#endif
#endif /* ! YYPARSE_PARAM */


/* The lookahead symbol.  */
int yychar;

/* The semantic value of the lookahead symbol.  */
YYSTYPE yylval;

/* Number of syntax errors so far.  */
int yynerrs;



/*-------------------------.
| yyparse or yypush_parse.  |
`-------------------------*/

#ifdef YYPARSE_PARAM
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
int
yyparse (void *YYPARSE_PARAM)
#else
int
yyparse (YYPARSE_PARAM)
    void *YYPARSE_PARAM;
#endif
#else /* ! YYPARSE_PARAM */
#if (defined __STDC__ || defined __C99__FUNC__ \
     || defined __cplusplus || defined _MSC_VER)
int
yyparse (void)
#else
int
yyparse ()

#endif
#endif
{


    int yystate;
    /* Number of tokens to shift before error messages enabled.  */
    int yyerrstatus;

    /* The stacks and their tools:
       `yyss': related to states.
       `yyvs': related to semantic values.

       Refer to the stacks thru separate pointers, to allow yyoverflow
       to reallocate them elsewhere.  */

    /* The state stack.  */
    yytype_int16 yyssa[YYINITDEPTH];
    yytype_int16 *yyss;
    yytype_int16 *yyssp;

    /* The semantic value stack.  */
    YYSTYPE yyvsa[YYINITDEPTH];
    YYSTYPE *yyvs;
    YYSTYPE *yyvsp;

    YYSIZE_T yystacksize;

  int yyn;
  int yyresult;
  /* Lookahead token as an internal (translated) token number.  */
  int yytoken;
  /* The variables used to return semantic value and location from the
     action routines.  */
  YYSTYPE yyval;

#if YYERROR_VERBOSE
  /* Buffer for error messages, and its allocated size.  */
  char yymsgbuf[128];
  char *yymsg = yymsgbuf;
  YYSIZE_T yymsg_alloc = sizeof yymsgbuf;
#endif

#define YYPOPSTACK(N)   (yyvsp -= (N), yyssp -= (N))

  /* The number of symbols on the RHS of the reduced rule.
     Keep to zero when no symbol should be popped.  */
  int yylen = 0;

  yytoken = 0;
  yyss = yyssa;
  yyvs = yyvsa;
  yystacksize = YYINITDEPTH;

  YYDPRINTF ((stderr, "Starting parse\n"));

  yystate = 0;
  yyerrstatus = 0;
  yynerrs = 0;
  yychar = YYEMPTY; /* Cause a token to be read.  */

  /* Initialize stack pointers.
     Waste one element of value and location stack
     so that they stay on the same level as the state stack.
     The wasted elements are never initialized.  */
  yyssp = yyss;
  yyvsp = yyvs;

  goto yysetstate;

/*------------------------------------------------------------.
| yynewstate -- Push a new state, which is found in yystate.  |
`------------------------------------------------------------*/
 yynewstate:
  /* In all cases, when you get here, the value and location stacks
     have just been pushed.  So pushing a state here evens the stacks.  */
  yyssp++;

 yysetstate:
  *yyssp = yystate;

  if (yyss + yystacksize - 1 <= yyssp)
    {
      /* Get the current used size of the three stacks, in elements.  */
      YYSIZE_T yysize = yyssp - yyss + 1;

#ifdef yyoverflow
      {
	/* Give user a chance to reallocate the stack.  Use copies of
	   these so that the &'s don't force the real ones into
	   memory.  */
	YYSTYPE *yyvs1 = yyvs;
	yytype_int16 *yyss1 = yyss;

	/* Each stack pointer address is followed by the size of the
	   data in use in that stack, in bytes.  This used to be a
	   conditional around just the two extra args, but that might
	   be undefined if yyoverflow is a macro.  */
	yyoverflow (YY_("memory exhausted"),
		    &yyss1, yysize * sizeof (*yyssp),
		    &yyvs1, yysize * sizeof (*yyvsp),
		    &yystacksize);

	yyss = yyss1;
	yyvs = yyvs1;
      }
#else /* no yyoverflow */
# ifndef YYSTACK_RELOCATE
      goto yyexhaustedlab;
# else
      /* Extend the stack our own way.  */
      if (YYMAXDEPTH <= yystacksize)
	goto yyexhaustedlab;
      yystacksize *= 2;
      if (YYMAXDEPTH < yystacksize)
	yystacksize = YYMAXDEPTH;

      {
	yytype_int16 *yyss1 = yyss;
	union yyalloc *yyptr =
	  (union yyalloc *) YYSTACK_ALLOC (YYSTACK_BYTES (yystacksize));
	if (! yyptr)
	  goto yyexhaustedlab;
	YYSTACK_RELOCATE (yyss_alloc, yyss);
	YYSTACK_RELOCATE (yyvs_alloc, yyvs);
#  undef YYSTACK_RELOCATE
	if (yyss1 != yyssa)
	  YYSTACK_FREE (yyss1);
      }
# endif
#endif /* no yyoverflow */

      yyssp = yyss + yysize - 1;
      yyvsp = yyvs + yysize - 1;

      YYDPRINTF ((stderr, "Stack size increased to %lu\n",
		  (unsigned long int) yystacksize));

      if (yyss + yystacksize - 1 <= yyssp)
	YYABORT;
    }

  YYDPRINTF ((stderr, "Entering state %d\n", yystate));

  if (yystate == YYFINAL)
    YYACCEPT;

  goto yybackup;

/*-----------.
| yybackup.  |
`-----------*/
yybackup:

  /* Do appropriate processing given the current state.  Read a
     lookahead token if we need one and don't already have one.  */

  /* First try to decide what to do without reference to lookahead token.  */
  yyn = yypact[yystate];
  if (yyn == YYPACT_NINF)
    goto yydefault;

  /* Not known => get a lookahead token if don't already have one.  */

  /* YYCHAR is either YYEMPTY or YYEOF or a valid lookahead symbol.  */
  if (yychar == YYEMPTY)
    {
      YYDPRINTF ((stderr, "Reading a token: "));
      yychar = YYLEX;
    }

  if (yychar <= YYEOF)
    {
      yychar = yytoken = YYEOF;
      YYDPRINTF ((stderr, "Now at end of input.\n"));
    }
  else
    {
      yytoken = YYTRANSLATE (yychar);
      YY_SYMBOL_PRINT ("Next token is", yytoken, &yylval, &yylloc);
    }

  /* If the proper action on seeing token YYTOKEN is to reduce or to
     detect an error, take that action.  */
  yyn += yytoken;
  if (yyn < 0 || YYLAST < yyn || yycheck[yyn] != yytoken)
    goto yydefault;
  yyn = yytable[yyn];
  if (yyn <= 0)
    {
      if (yyn == 0 || yyn == YYTABLE_NINF)
	goto yyerrlab;
      yyn = -yyn;
      goto yyreduce;
    }

  /* Count tokens shifted since error; after three, turn off error
     status.  */
  if (yyerrstatus)
    yyerrstatus--;

  /* Shift the lookahead token.  */
  YY_SYMBOL_PRINT ("Shifting", yytoken, &yylval, &yylloc);

  /* Discard the shifted token.  */
  yychar = YYEMPTY;

  yystate = yyn;
  *++yyvsp = yylval;

  goto yynewstate;


/*-----------------------------------------------------------.
| yydefault -- do the default action for the current state.  |
`-----------------------------------------------------------*/
yydefault:
  yyn = yydefact[yystate];
  if (yyn == 0)
    goto yyerrlab;
  goto yyreduce;


/*-----------------------------.
| yyreduce -- Do a reduction.  |
`-----------------------------*/
yyreduce:
  /* yyn is the number of a rule to reduce with.  */
  yylen = yyr2[yyn];

  /* If YYLEN is nonzero, implement the default value of the action:
     `$$ = $1'.

     Otherwise, the following line sets YYVAL to garbage.
     This behavior is undocumented and Bison
     users should not rely upon it.  Assigning to YYVAL
     unconditionally makes the parser a bit smaller, and it avoids a
     GCC warning that YYVAL may be used uninitialized.  */
  yyval = yyvsp[1-yylen];


  YY_REDUCE_PRINT (yyn);
  switch (yyn)
    {
        case 2:

/* Line 1455 of yacc.c  */
#line 218 "parser.y"
    { ast_log(0, "Program  @1"); ;}
    break;

  case 10:

/* Line 1455 of yacc.c  */
#line 232 "parser.y"
    { yyerrok; ;}
    break;

  case 18:

/* Line 1455 of yacc.c  */
#line 249 "parser.y"
    { (yyval.sval) = strdup(""); ;}
    break;

  case 19:

/* Line 1455 of yacc.c  */
#line 250 "parser.y"
    { (yyval.sval) = (yyvsp[(2) - (2)].sval); ;}
    break;

  case 20:

/* Line 1455 of yacc.c  */
#line 254 "parser.y"
    { (yyval.sval) = (yyvsp[(2) - (2)].sval); ;}
    break;

  case 21:

/* Line 1455 of yacc.c  */
#line 255 "parser.y"
    { (yyval.sval) = (yyvsp[(2) - (2)].sval); ;}
    break;

  case 22:

/* Line 1455 of yacc.c  */
#line 256 "parser.y"
    { (yyval.sval) = (yyvsp[(1) - (3)].sval); ;}
    break;

  case 23:

/* Line 1455 of yacc.c  */
#line 257 "parser.y"
    { (yyval.sval) = (yyvsp[(1) - (2)].sval); ;}
    break;

  case 24:

/* Line 1455 of yacc.c  */
#line 258 "parser.y"
    { (yyval.sval) = (yyvsp[(1) - (2)].sval); ;}
    break;

  case 25:

/* Line 1455 of yacc.c  */
#line 262 "parser.y"
    {
        add_symbol((yyvsp[(3) - (3)].sval), "class", "class", line_num);
        ast_log(1, "Class (name=%s)  @%d", (yyvsp[(3) - (3)].sval), line_num);
        enter_scope((yyvsp[(3) - (3)].sval));
    ;}
    break;

  case 26:

/* Line 1455 of yacc.c  */
#line 266 "parser.y"
    {
        exit_scope();
    ;}
    break;

  case 32:

/* Line 1455 of yacc.c  */
#line 280 "parser.y"
    {
        add_symbol((yyvsp[(2) - (3)].sval), "function", (yyvsp[(1) - (3)].sval), line_num);
        strcpy(current_fn_ret, (yyvsp[(1) - (3)].sval));
        strcpy(current_fn_name, (yyvsp[(2) - (3)].sval));
        ast_log(1, "Function (name=%s, returnType=%s)  @%d", (yyvsp[(2) - (3)].sval), (yyvsp[(1) - (3)].sval), line_num);
        tac_log("func %s():", (yyvsp[(2) - (3)].sval));
        enter_scope((yyvsp[(2) - (3)].sval));
    ;}
    break;

  case 33:

/* Line 1455 of yacc.c  */
#line 287 "parser.y"
    {
        tac_log("endfunc");
        tac_blank();
        exit_scope();
    ;}
    break;

  case 38:

/* Line 1455 of yacc.c  */
#line 305 "parser.y"
    {
        add_symbol((yyvsp[(2) - (2)].sval), "parameter", (yyvsp[(1) - (2)].sval), line_num);
        ast_log(2, "Param (name=%s, type=%s)  @%d", (yyvsp[(2) - (2)].sval), (yyvsp[(1) - (2)].sval), line_num);
    ;}
    break;

  case 39:

/* Line 1455 of yacc.c  */
#line 312 "parser.y"
    {
        char bname[32];
        sprintf(bname, "block@%d", line_num);
        enter_scope(bname);
        ast_log(2, "Block  @%d", line_num);
    ;}
    break;

  case 40:

/* Line 1455 of yacc.c  */
#line 317 "parser.y"
    {
        exit_scope();
    ;}
    break;

  case 45:

/* Line 1455 of yacc.c  */
#line 330 "parser.y"
    { ast_log(2, "ExprStmt  @%d", line_num); ;}
    break;

  case 46:

/* Line 1455 of yacc.c  */
#line 331 "parser.y"
    {
        char *l1 = new_label();
        tac_log("    ifFalse %s goto %s", (yyvsp[(3) - (4)].expr).place, l1);
        ast_log(2, "If  @%d", line_num);
    ;}
    break;

  case 48:

/* Line 1455 of yacc.c  */
#line 336 "parser.y"
    {
        char *ls = new_label();
        tac_log("%s:", ls);
        ast_log(2, "While  @%d", line_num);
    ;}
    break;

  case 49:

/* Line 1455 of yacc.c  */
#line 340 "parser.y"
    {
        char *le = new_label();
        tac_log("    ifFalse %s goto %s", (yyvsp[(4) - (5)].expr).place, le);
    ;}
    break;

  case 51:

/* Line 1455 of yacc.c  */
#line 344 "parser.y"
    {
        char fscope[32];
        sprintf(fscope, "for@%d", line_num);
        enter_scope(fscope);
        ast_log(2, "For  @%d", line_num);
    ;}
    break;

  case 52:

/* Line 1455 of yacc.c  */
#line 349 "parser.y"
    {
        exit_scope();
    ;}
    break;

  case 53:

/* Line 1455 of yacc.c  */
#line 352 "parser.y"
    {
        ast_log(2, "Return  @%d", line_num);
        if ((yyvsp[(2) - (3)].expr).place[0] != 0) {
            tac_log("    return %s", (yyvsp[(2) - (3)].expr).place);
            check_type_compat(current_fn_ret, (yyvsp[(2) - (3)].expr).type, line_num);
        } else {
            tac_log("    return");
        }
    ;}
    break;

  case 54:

/* Line 1455 of yacc.c  */
#line 361 "parser.y"
    { ast_log(2, "Break  @%d", line_num); tac_log("    break"); ;}
    break;

  case 55:

/* Line 1455 of yacc.c  */
#line 362 "parser.y"
    { ast_log(2, "Continue  @%d", line_num); tac_log("    continue"); ;}
    break;

  case 57:

/* Line 1455 of yacc.c  */
#line 364 "parser.y"
    { yyerrok; ;}
    break;

  case 63:

/* Line 1455 of yacc.c  */
#line 379 "parser.y"
    { (yyval.expr).place[0] = 0; strcpy((yyval.expr).type, "void"); ;}
    break;

  case 64:

/* Line 1455 of yacc.c  */
#line 380 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 65:

/* Line 1455 of yacc.c  */
#line 384 "parser.y"
    {
        add_symbol((yyvsp[(2) - (3)].sval), "variable", (yyvsp[(1) - (3)].sval), line_num);
        ast_log(2, "VarDecl (name=%s, type=%s)  @%d", (yyvsp[(2) - (3)].sval), (yyvsp[(1) - (3)].sval), line_num);
    ;}
    break;

  case 66:

/* Line 1455 of yacc.c  */
#line 388 "parser.y"
    {
        add_symbol((yyvsp[(2) - (5)].sval), "variable", (yyvsp[(1) - (5)].sval), line_num);
        ast_log(2, "VarDecl (name=%s, type=%s)  @%d", (yyvsp[(2) - (5)].sval), (yyvsp[(1) - (5)].sval), line_num);
        check_type_compat((yyvsp[(1) - (5)].sval), (yyvsp[(4) - (5)].expr).type, line_num);
        tac_log("    %s = %s", (yyvsp[(2) - (5)].sval), (yyvsp[(4) - (5)].expr).place);
    ;}
    break;

  case 67:

/* Line 1455 of yacc.c  */
#line 397 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 68:

/* Line 1455 of yacc.c  */
#line 401 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 69:

/* Line 1455 of yacc.c  */
#line 402 "parser.y"
    {
        const char *vt = lookup_symbol((yyvsp[(1) - (3)].sval), line_num);
        check_type_compat(vt, (yyvsp[(3) - (3)].expr).type, line_num);
        tac_log("    %s = %s", (yyvsp[(1) - (3)].sval), (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, (yyvsp[(1) - (3)].sval));
        strcpy((yyval.expr).type, vt);
    ;}
    break;

  case 70:

/* Line 1455 of yacc.c  */
#line 409 "parser.y"
    {
        const char *vt = lookup_symbol((yyvsp[(1) - (3)].sval), line_num);
        char *t = new_temp();
        char op = (yyvsp[(2) - (3)].sval)[0];
        tac_log("    %s = %s %c %s", t, (yyvsp[(1) - (3)].sval), op, (yyvsp[(3) - (3)].expr).place);
        tac_log("    %s = %s", (yyvsp[(1) - (3)].sval), t);
        strcpy((yyval.expr).place, (yyvsp[(1) - (3)].sval));
        strcpy((yyval.expr).type, vt);
    ;}
    break;

  case 71:

/* Line 1455 of yacc.c  */
#line 421 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 72:

/* Line 1455 of yacc.c  */
#line 422 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s && %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 73:

/* Line 1455 of yacc.c  */
#line 427 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s || %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 74:

/* Line 1455 of yacc.c  */
#line 435 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 75:

/* Line 1455 of yacc.c  */
#line 436 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s < %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 76:

/* Line 1455 of yacc.c  */
#line 441 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s > %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 77:

/* Line 1455 of yacc.c  */
#line 446 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s %s %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(2) - (3)].sval), (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 78:

/* Line 1455 of yacc.c  */
#line 451 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s %s %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(2) - (3)].sval), (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 79:

/* Line 1455 of yacc.c  */
#line 456 "parser.y"
    {
        tac_log("    out %s", (yyvsp[(3) - (3)].expr).place);
        (yyval.expr) = (yyvsp[(1) - (3)].expr);
    ;}
    break;

  case 80:

/* Line 1455 of yacc.c  */
#line 463 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 81:

/* Line 1455 of yacc.c  */
#line 464 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s + %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t);
        strcpy((yyval.expr).type, (strcmp((yyvsp[(1) - (3)].expr).type, "float") == 0 || strcmp((yyvsp[(3) - (3)].expr).type, "float") == 0) ? "float" : "int");
    ;}
    break;

  case 82:

/* Line 1455 of yacc.c  */
#line 470 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s - %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t);
        strcpy((yyval.expr).type, (strcmp((yyvsp[(1) - (3)].expr).type, "float") == 0 || strcmp((yyvsp[(3) - (3)].expr).type, "float") == 0) ? "float" : "int");
    ;}
    break;

  case 83:

/* Line 1455 of yacc.c  */
#line 479 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 84:

/* Line 1455 of yacc.c  */
#line 480 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s * %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, (yyvsp[(1) - (3)].expr).type);
    ;}
    break;

  case 85:

/* Line 1455 of yacc.c  */
#line 485 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s / %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, (yyvsp[(1) - (3)].expr).type);
    ;}
    break;

  case 86:

/* Line 1455 of yacc.c  */
#line 490 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = %s %% %s", t, (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "int");
    ;}
    break;

  case 87:

/* Line 1455 of yacc.c  */
#line 498 "parser.y"
    { (yyval.expr) = (yyvsp[(1) - (1)].expr); ;}
    break;

  case 88:

/* Line 1455 of yacc.c  */
#line 499 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = -%s", t, (yyvsp[(2) - (2)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, (yyvsp[(2) - (2)].expr).type);
    ;}
    break;

  case 89:

/* Line 1455 of yacc.c  */
#line 504 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = !%s", t, (yyvsp[(2) - (2)].expr).place);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, "bool");
    ;}
    break;

  case 90:

/* Line 1455 of yacc.c  */
#line 509 "parser.y"
    {
        const char *vt = lookup_symbol((yyvsp[(1) - (2)].sval), line_num);
        char *t = new_temp();
        tac_log("    %s = %s", t, (yyvsp[(1) - (2)].sval));
        tac_log("    %s = %s %c 1", (yyvsp[(1) - (2)].sval), (yyvsp[(1) - (2)].sval), (yyvsp[(2) - (2)].sval)[0]);
        strcpy((yyval.expr).place, t); strcpy((yyval.expr).type, vt);
    ;}
    break;

  case 91:

/* Line 1455 of yacc.c  */
#line 516 "parser.y"
    {
        const char *vt = lookup_symbol((yyvsp[(2) - (2)].sval), line_num);
        tac_log("    %s = %s %c 1", (yyvsp[(2) - (2)].sval), (yyvsp[(2) - (2)].sval), (yyvsp[(1) - (2)].sval)[0]);
        strcpy((yyval.expr).place, (yyvsp[(2) - (2)].sval)); strcpy((yyval.expr).type, vt);
    ;}
    break;

  case 92:

/* Line 1455 of yacc.c  */
#line 524 "parser.y"
    { strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval)); strcpy((yyval.expr).type, "int"); ;}
    break;

  case 93:

/* Line 1455 of yacc.c  */
#line 525 "parser.y"
    { strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval)); strcpy((yyval.expr).type, "float"); ;}
    break;

  case 94:

/* Line 1455 of yacc.c  */
#line 526 "parser.y"
    { strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval)); strcpy((yyval.expr).type, "string"); ;}
    break;

  case 95:

/* Line 1455 of yacc.c  */
#line 527 "parser.y"
    { strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval)); strcpy((yyval.expr).type, "char"); ;}
    break;

  case 96:

/* Line 1455 of yacc.c  */
#line 528 "parser.y"
    { strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval)); strcpy((yyval.expr).type, "bool"); ;}
    break;

  case 97:

/* Line 1455 of yacc.c  */
#line 529 "parser.y"
    { strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval)); strcpy((yyval.expr).type, "unknown"); ;}
    break;

  case 98:

/* Line 1455 of yacc.c  */
#line 530 "parser.y"
    {
        const char *vt = lookup_symbol((yyvsp[(1) - (1)].sval), line_num);
        strcpy((yyval.expr).place, (yyvsp[(1) - (1)].sval));
        strcpy((yyval.expr).type, vt);
    ;}
    break;

  case 99:

/* Line 1455 of yacc.c  */
#line 535 "parser.y"
    {
        sprintf((yyval.expr).place, "%s.%s", (yyvsp[(1) - (3)].expr).place, (yyvsp[(3) - (3)].sval));
        strcpy((yyval.expr).type, "unknown");
    ;}
    break;

  case 100:

/* Line 1455 of yacc.c  */
#line 539 "parser.y"
    {
        char *t = new_temp();
        tac_log("    %s = call %s", t, (yyvsp[(1) - (4)].expr).place);
        strcpy((yyval.expr).place, t);
        strcpy((yyval.expr).type, "unknown");
    ;}
    break;

  case 101:

/* Line 1455 of yacc.c  */
#line 545 "parser.y"
    { (yyval.expr) = (yyvsp[(2) - (3)].expr); ;}
    break;

  case 104:

/* Line 1455 of yacc.c  */
#line 554 "parser.y"
    { tac_log("    param %s", (yyvsp[(1) - (1)].expr).place); ;}
    break;

  case 105:

/* Line 1455 of yacc.c  */
#line 555 "parser.y"
    { tac_log("    param %s", (yyvsp[(3) - (3)].expr).place); ;}
    break;



/* Line 1455 of yacc.c  */
#line 2350 "parser.tab.c"
      default: break;
    }
  YY_SYMBOL_PRINT ("-> $$ =", yyr1[yyn], &yyval, &yyloc);

  YYPOPSTACK (yylen);
  yylen = 0;
  YY_STACK_PRINT (yyss, yyssp);

  *++yyvsp = yyval;

  /* Now `shift' the result of the reduction.  Determine what state
     that goes to, based on the state we popped back to and the rule
     number reduced by.  */

  yyn = yyr1[yyn];

  yystate = yypgoto[yyn - YYNTOKENS] + *yyssp;
  if (0 <= yystate && yystate <= YYLAST && yycheck[yystate] == *yyssp)
    yystate = yytable[yystate];
  else
    yystate = yydefgoto[yyn - YYNTOKENS];

  goto yynewstate;


/*------------------------------------.
| yyerrlab -- here on detecting error |
`------------------------------------*/
yyerrlab:
  /* If not already recovering from an error, report this error.  */
  if (!yyerrstatus)
    {
      ++yynerrs;
#if ! YYERROR_VERBOSE
      yyerror (YY_("syntax error"));
#else
      {
	YYSIZE_T yysize = yysyntax_error (0, yystate, yychar);
	if (yymsg_alloc < yysize && yymsg_alloc < YYSTACK_ALLOC_MAXIMUM)
	  {
	    YYSIZE_T yyalloc = 2 * yysize;
	    if (! (yysize <= yyalloc && yyalloc <= YYSTACK_ALLOC_MAXIMUM))
	      yyalloc = YYSTACK_ALLOC_MAXIMUM;
	    if (yymsg != yymsgbuf)
	      YYSTACK_FREE (yymsg);
	    yymsg = (char *) YYSTACK_ALLOC (yyalloc);
	    if (yymsg)
	      yymsg_alloc = yyalloc;
	    else
	      {
		yymsg = yymsgbuf;
		yymsg_alloc = sizeof yymsgbuf;
	      }
	  }

	if (0 < yysize && yysize <= yymsg_alloc)
	  {
	    (void) yysyntax_error (yymsg, yystate, yychar);
	    yyerror (yymsg);
	  }
	else
	  {
	    yyerror (YY_("syntax error"));
	    if (yysize != 0)
	      goto yyexhaustedlab;
	  }
      }
#endif
    }



  if (yyerrstatus == 3)
    {
      /* If just tried and failed to reuse lookahead token after an
	 error, discard it.  */

      if (yychar <= YYEOF)
	{
	  /* Return failure if at end of input.  */
	  if (yychar == YYEOF)
	    YYABORT;
	}
      else
	{
	  yydestruct ("Error: discarding",
		      yytoken, &yylval);
	  yychar = YYEMPTY;
	}
    }

  /* Else will try to reuse lookahead token after shifting the error
     token.  */
  goto yyerrlab1;


/*---------------------------------------------------.
| yyerrorlab -- error raised explicitly by YYERROR.  |
`---------------------------------------------------*/
yyerrorlab:

  /* Pacify compilers like GCC when the user code never invokes
     YYERROR and the label yyerrorlab therefore never appears in user
     code.  */
  if (/*CONSTCOND*/ 0)
     goto yyerrorlab;

  /* Do not reclaim the symbols of the rule which action triggered
     this YYERROR.  */
  YYPOPSTACK (yylen);
  yylen = 0;
  YY_STACK_PRINT (yyss, yyssp);
  yystate = *yyssp;
  goto yyerrlab1;


/*-------------------------------------------------------------.
| yyerrlab1 -- common code for both syntax error and YYERROR.  |
`-------------------------------------------------------------*/
yyerrlab1:
  yyerrstatus = 3;	/* Each real token shifted decrements this.  */

  for (;;)
    {
      yyn = yypact[yystate];
      if (yyn != YYPACT_NINF)
	{
	  yyn += YYTERROR;
	  if (0 <= yyn && yyn <= YYLAST && yycheck[yyn] == YYTERROR)
	    {
	      yyn = yytable[yyn];
	      if (0 < yyn)
		break;
	    }
	}

      /* Pop the current state because it cannot handle the error token.  */
      if (yyssp == yyss)
	YYABORT;


      yydestruct ("Error: popping",
		  yystos[yystate], yyvsp);
      YYPOPSTACK (1);
      yystate = *yyssp;
      YY_STACK_PRINT (yyss, yyssp);
    }

  *++yyvsp = yylval;


  /* Shift the error token.  */
  YY_SYMBOL_PRINT ("Shifting", yystos[yyn], yyvsp, yylsp);

  yystate = yyn;
  goto yynewstate;


/*-------------------------------------.
| yyacceptlab -- YYACCEPT comes here.  |
`-------------------------------------*/
yyacceptlab:
  yyresult = 0;
  goto yyreturn;

/*-----------------------------------.
| yyabortlab -- YYABORT comes here.  |
`-----------------------------------*/
yyabortlab:
  yyresult = 1;
  goto yyreturn;

#if !defined(yyoverflow) || YYERROR_VERBOSE
/*-------------------------------------------------.
| yyexhaustedlab -- memory exhaustion comes here.  |
`-------------------------------------------------*/
yyexhaustedlab:
  yyerror (YY_("memory exhausted"));
  yyresult = 2;
  /* Fall through.  */
#endif

yyreturn:
  if (yychar != YYEMPTY)
     yydestruct ("Cleanup: discarding lookahead",
		 yytoken, &yylval);
  /* Do not reclaim the symbols of the rule which action triggered
     this YYABORT or YYACCEPT.  */
  YYPOPSTACK (yylen);
  YY_STACK_PRINT (yyss, yyssp);
  while (yyssp != yyss)
    {
      yydestruct ("Cleanup: popping",
		  yystos[*yyssp], yyvsp);
      YYPOPSTACK (1);
    }
#ifndef yyoverflow
  if (yyss != yyssa)
    YYSTACK_FREE (yyss);
#endif
#if YYERROR_VERBOSE
  if (yymsg != yymsgbuf)
    YYSTACK_FREE (yymsg);
#endif
  /* Make sure YYID is used.  */
  return YYID (yyresult);
}



/* Line 1675 of yacc.c  */
#line 558 "parser.y"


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
