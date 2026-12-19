import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function parseTargetArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--target" && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg.startsWith("--target=")) {
      return arg.slice("--target=".length);
    }
  }
  return process.env.AGYFAST4DSH_SYNC_TARGET || "";
}

const rawTarget = parseTargetArg(process.argv.slice(2));
if (!rawTarget) {
  console.error(
    "Usage: node scripts/sync-target.mjs --target <dir> (or set AGYFAST4DSH_SYNC_TARGET)",
  );
  process.exit(1);
}

const targetDir = path.resolve(rawTarget);
if (targetDir === rootDir) {
  console.error("Target directory matches repository root; nothing to sync.");
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });

const filesToCopy = ["package.json", "cordis.patch.yml", "README.md", "LICENSE"];
const dirsToCopy = ["dist", "docs"];

for (const relFile of filesToCopy) {
  const src = path.join(rootDir, relFile);
  const dst = path.join(targetDir, relFile);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
  }
}

for (const relDir of dirsToCopy) {
  const src = path.join(rootDir, relDir);
  const dst = path.join(targetDir, relDir);
  if (fs.existsSync(src)) {
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, { recursive: true });
  }
}

console.log(`Synced agyfast4dsh artifacts to ${targetDir}`);
