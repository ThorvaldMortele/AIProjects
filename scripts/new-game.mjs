#!/usr/bin/env node
/**
 * Create a new release from a template and list it on the hub.
 *
 *   npm run new-game -- <slug> "<Title>" "<one-line pitch>" [--tool] [--launch YYYY-MM-DD] [--unlisted]
 *
 * Examples:
 *   npm run new-game -- closer "Closer" "Is Lagos closer to Paris or to Rio? Keep the streak alive."
 *   npm run new-game -- patch-notes "Patch Notes Writer" "Commits in, player-facing patch notes out." --tool
 *
 * --tool      start from the tool template (input, run, output, copy) instead of the daily game template
 * --launch    puzzle #1 day, default today (UTC)
 * --unlisted  create it but keep it off the hub (private tools, experiments)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RESERVED = new Set(["api", "hub", "www", "daily", "assets", "templates"]);

function fail(message) {
  console.error(`\n  ${message}\n`);
  console.error('  Usage: npm run new-game -- <slug> "<Title>" "<one-line pitch>" [--tool] [--launch YYYY-MM-DD] [--unlisted]\n');
  process.exit(1);
}

const args = process.argv.slice(2);
const flags = { tool: false, unlisted: false, launch: new Date().toISOString().slice(0, 10) };
const positional = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--tool") flags.tool = true;
  else if (arg === "--unlisted") flags.unlisted = true;
  else if (arg === "--launch") flags.launch = args[++i] ?? "";
  else if (arg.startsWith("--")) fail(`Unknown option ${arg}`);
  else positional.push(arg);
}

const [slug, title, pitch = ""] = positional;
if (!slug || !title) fail("Need at least a slug and a title.");
if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug)) fail(`Slug "${slug}" must be lowercase letters, digits and dashes (max 40).`);
if (RESERVED.has(slug)) fail(`Slug "${slug}" is reserved.`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(flags.launch)) fail(`--launch "${flags.launch}" must be YYYY-MM-DD.`);

const dest = join(root, "games", slug);
if (existsSync(dest)) fail(`games/${slug} already exists.`);

const kind = flags.tool ? "tool" : "game";
const html = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const initial = (title.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();

function fill(text, file) {
  if (file.endsWith(".ts")) {
    // Inside TypeScript string literals: JSON-encode so quotes and backslashes stay valid.
    text = text.replaceAll('"__TITLE__"', JSON.stringify(title)).replaceAll('"__PITCH__"', JSON.stringify(pitch));
  }
  return text
    .replaceAll("__SLUG__", slug)
    .replaceAll("__LAUNCH__", flags.launch)
    .replaceAll("__INITIAL__", initial)
    .replaceAll("__TITLE__", html(title))
    .replaceAll("__PITCH__", html(pitch));
}

function copyTemplate(from, to) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const src = join(from, name);
    const out = join(to, name);
    if (statSync(src).isDirectory()) copyTemplate(src, out);
    else writeFileSync(out, fill(readFileSync(src, "utf8"), name));
  }
}

copyTemplate(join(root, "scripts", "templates", "common"), dest);
copyTemplate(join(root, "scripts", "templates", kind), dest);

const releasesPath = join(root, "hub", "src", "releases.json");
const releases = JSON.parse(readFileSync(releasesPath, "utf8"));
releases.push({ slug, title, pitch, kind, launched: flags.launch, listed: !flags.unlisted });
writeFileSync(releasesPath, `${JSON.stringify(releases, null, 2)}\n`);

const steps = [
  ["npm install", "link the new workspace"],
  [`npm run dev -w games/${slug}`, "play it locally"],
  [`edit games/${slug}/src/main.ts`, `replace the ${kind === "game" ? "GAME" : "TOOL"} section`],
  ["git push", "the deploy workflow builds and ships it"],
];
const width = Math.max(...steps.map(([cmd]) => cmd.length)) + 3;
console.log(`
  Created games/${slug} from the ${kind} template${flags.unlisted ? " (unlisted)" : " and listed it on the hub"}.

  Next:
${steps.map(([cmd, why]) => `    ${cmd.padEnd(width)}${why}`).join("\n")}
`);
