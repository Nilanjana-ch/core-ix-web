import { NextResponse } from "next/server";
import { spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { parseCompilerDiagnostics } from "../../../lib/compiler/semantic.js";
import { optimizeTAC } from "../../../lib/compiler/optimizer.js";

export const runtime = "nodejs";

const TIMEOUT_MS = 5000;
const MAX_OUTPUT = 100 * 1024;

function runCommand(cmd, args, { cwd, input = "", timeout = TIMEOUT_MS }) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let child;

    try {
      child = spawn(cmd, args, { cwd });
    } catch (e) {
      return resolve({ stdout: "", stderr: e.message, code: -1, timedOut: false });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeout);

    child.stdout.on("data", (d) => { if (stdout.length < MAX_OUTPUT) stdout += d.toString(); });
    child.stderr.on("data", (d) => { if (stderr.length < MAX_OUTPUT) stderr += d.toString(); });

    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr: `'${cmd}' chalano jayni: ${e.message}\n(Tool install ba PATH check koro)`,
        code: -1,
        timedOut: false,
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code, timedOut });
    });

    child.stdin.on("error", () => {});
    child.stdin.write(input);
    child.stdin.end();
  });
}

// assembly theke directive line bad diye clean kora
function cleanAsm(text) {
  return text
    .split("\n")
    .filter((l) => !/^\s+\.(?!string|ascii|long|quad|zero|byte|value|double|float)\w+/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Flex + Bison binary output theke alada section ber kora
function extractSection(raw, name) {
  const marker = `===SECTION_${name}===\n`;
  const start = raw.indexOf(marker);
  if (start === -1) return "";
  const contentStart = start + marker.length;
  const nextMarker = raw.indexOf("===SECTION_", contentStart);
  return (nextMarker === -1 ? raw.slice(contentStart) : raw.slice(contentStart, nextMarker)).trim();
}

export async function POST(req) {
  const { language, code, stdin = "" } = await req.json();

  if (!["c", "cpp", "java"].includes(language)) {
    return NextResponse.json({ output: "Unsupported language" }, { status: 400 });
  }

  const isWin = process.platform === "win32";

  // ===== Phase 1-6: Flex + Bison native compiler front-end =====
  const nativeBin = path.join(
    process.cwd(),
    "compiler-core",
    isWin ? "mycompiler.exe" : "mycompiler"
  );

  const frontRes = await runCommand(nativeBin, [language], {
    cwd: process.cwd(),
    input: code,
    timeout: 5000,
  });

  const rawFront = (frontRes.stdout || "").replace(/\r\n/g, "\n");
  const tokensText = extractSection(rawFront, "TOKENS") || frontRes.stderr || "Lexer failed.";
  const parseText = extractSection(rawFront, "PARSE") || frontRes.stderr || `Parser failed (code ${frontRes.code}).`;
  const astText = extractSection(rawFront, "AST");
  const symbolsText = extractSection(rawFront, "SYMBOLS");
  const ownSemanticText = extractSection(rawFront, "SEMANTIC");
  const ownTac = extractSection(rawFront, "TAC");

  const phases = {
    tokens: tokensText,
    parse: parseText,
    ast: astText,
    symbols: symbolsText,
  };

  // ===== Real compile + run =====
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "compiler-"));
  let output = "";
  let compilerDiags = [];
  let backendIR = "";

  try {
    let compile;
    let runCmd;
    let runArgs;

    if (language === "c" || language === "cpp") {
      const file = language === "c" ? "main.c" : "main.cpp";
      const cc = language === "c" ? "gcc" : "g++";
      const exe = isWin ? "main.exe" : "main";
      await fs.writeFile(path.join(dir, file), code);

      compile = await runCommand(cc, [file, "-Wall", "-o", exe, "-lm"], { cwd: dir, timeout: 15000 });
      runCmd = path.join(dir, exe);
      runArgs = [];

      if (compile.code === 0) {
        const s = await runCommand(cc, ["-S", "-O0", file, "-o", "main.s"], { cwd: dir, timeout: 15000 });
        if (s.code === 0) {
          const asm = await fs.readFile(path.join(dir, "main.s"), "utf8");
          backendIR = `==== Real compiler output: assembly (${cc} -S) ====\n` + cleanAsm(asm);
        }
      }
    } else {
      const match = code.match(/public\s+class\s+(\w+)/);
      const className = match ? match[1] : "Main";
      await fs.writeFile(path.join(dir, `${className}.java`), code);

      compile = await runCommand("javac", ["-Xlint", `${className}.java`], { cwd: dir, timeout: 15000 });
      runCmd = "java";
      runArgs = ["-cp", dir, className];

      if (compile.code === 0) {
        const jp = await runCommand("javap", ["-c", "-p", "-cp", dir, className], { cwd: dir, timeout: 15000 });
        backendIR = "==== Real compiler output: JVM bytecode (javap -c) ====\n" + (jp.stdout || jp.stderr);
      }
    }

    compilerDiags = parseCompilerDiagnostics(compile.stderr);

    if (compile.code !== 0) {
      output = "Compilation Error:\n" + (compile.stderr || compile.stdout);
    } else {
      const result = await runCommand(runCmd, runArgs, { cwd: dir, input: stdin });
      output = result.stdout;
      if (result.stderr) output += "\n" + result.stderr;
      if (result.timedOut) output += "\n[Time limit exceeded: 5s]";
      else if (result.code !== 0) output += `\n[Exit code: ${result.code}]`;
    }
  } catch (e) {
    output = "Server error: " + e.message;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }

  const semLines = [
    "== Our semantic analyzer (Flex + Bison) ==",
    ownSemanticText,
    "",
    "== Real compiler diagnostics (gcc / g++ / javac) ==",
  ];
  if (!compilerDiags || compilerDiags.length === 0) {
    semLines.push("No errors or warnings from the real compiler.");
  } else {
    for (const d of compilerDiags) {
      const pos = d.line ? `line ${d.line}${d.col ? ":" + d.col : ""}` : "link";
      semLines.push(`  ${d.severity.toUpperCase()} at ${pos}: ${d.message}`);
    }
  }

  phases.semantic = semLines.join("\n");
  phases.tac = "==== Three Address Code (generated by Bison) ====\n" + ownTac;
  phases.optimize = optimizeTAC(ownTac);
  phases.assembly =
    backendIR ||
    "No assembly or bytecode was generated.\nThe real compiler rejected the code, so fix the compilation errors first.";

  return NextResponse.json({ output, phases });
}