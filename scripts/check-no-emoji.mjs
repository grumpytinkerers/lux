#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const skipDirs = new Set([
  "node_modules",
  ".git",
  "dist",
  "data",
  ".vite",
  "coverage",
]);

const EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{1F1E0}-\u{1F1FF}]/gu;

const offenders = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (st.isFile()) {
      if (/\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|eot|db)$/i.test(name)) continue;
      const text = readFileSync(p, "utf8");
      if (EMOJI_RE.test(text)) {
        offenders.push(relative(root, p));
      }
      EMOJI_RE.lastIndex = 0;
    }
  }
}

walk(root);

if (offenders.length) {
  console.error("emoji found in:");
  for (const f of offenders) console.error("  " + f);
  process.exit(1);
}

console.log("no emoji");
