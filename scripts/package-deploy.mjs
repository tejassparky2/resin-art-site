// Builds deploy/dist/sparky3d.tar.gz — everything the server needs, nothing
// secret (no .env files, no local database, no node_modules).
//   npm run package:deploy
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const outDir = path.join(root, "deploy", "dist");
// Stage outside the project (a folder can't be copied into itself).
const stageRoot = path.join(os.tmpdir(), `sparky3d-stage-${process.pid}`);
const stage = path.join(stageRoot, "sparky3d");
const archive = path.join(outDir, "sparky3d.tar.gz");

const SKIP_DIRS = new Set(["node_modules", ".next", ".data", ".git", "test-results", "playwright-report", ".claude"]);

rmSync(stageRoot, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });

cpSync(root, stage, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(root, src);
    if (!rel) return true;
    const parts = rel.split(path.sep);
    if (parts.some((p) => SKIP_DIRS.has(p))) return false;
    if (rel.startsWith(path.join("deploy", "dist"))) return false;
    const name = parts[parts.length - 1];
    if (name.startsWith(".env") && name !== ".env.example") return false; // never ship secrets
    if (name.endsWith(".tsbuildinfo") || name === "next-env.d.ts") return false;
    return true;
  },
});

// Shell scripts must have Unix line endings to run on the server.
const fixLineEndings = (dir) => {
  for (const entry of readdirSync(dir)) {
    const p = path.join(dir, entry);
    if (statSync(p).isDirectory()) fixLineEndings(p);
    else if (p.endsWith(".sh")) writeFileSync(p, readFileSync(p, "utf8").replace(/\r\n/g, "\n"));
  }
};
fixLineEndings(stage);

mkdirSync(outDir, { recursive: true });
rmSync(archive, { force: true });
// On Windows use the built-in bsdtar (GNU tar from Git Bash mistakes "C:" for a remote host).
const winTar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const tarBin = process.platform === "win32" && existsSync(winTar) ? winTar : "tar";
execFileSync(tarBin, ["-czf", archive, "-C", stageRoot, "sparky3d"], { stdio: "inherit" });
rmSync(stageRoot, { recursive: true, force: true });

const mb = (statSync(archive).size / 1024 / 1024).toFixed(1);
console.log(`\nPackage ready: ${path.relative(root, archive)} (${mb} MB)\n`);
console.log("Upload it and install (replace KEY and IP):");
console.log("  scp -i KEY deploy/dist/sparky3d.tar.gz ubuntu@IP:~");
console.log("  ssh -i KEY ubuntu@IP 'tar xzf sparky3d.tar.gz && sudo bash sparky3d/deploy/install.sh'\n");
