#!/usr/bin/env node
/**
 * Deploy whatever changed. The GitHub workflow runs this on every push;
 * you can run it locally too (after `npx wrangler login`).
 *
 *   node scripts/deploy.mjs                 deploy what changed since the previous commit
 *   node scripts/deploy.mjs --since <ref>   deploy what changed since <ref>
 *   node scripts/deploy.mjs --all           deploy everything
 *   node scripts/deploy.mjs --dry-run       only print the plan
 *
 * Rules:
 *   api/**                          -> migrate the D1 database, then deploy the api Worker
 *   games/<slug>/**                 -> build and deploy that release
 *   hub/**                          -> build and deploy the hub
 *   packages/**, ship.config.json, hub/src/releases.json (games suggest each other from it),
 *   package*.json, tsconfig.base.json -> rebuild and deploy every release and the hub
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const sinceIndex = args.indexOf("--since");
const since = sinceIndex >= 0 ? args[sinceIndex + 1] : process.env.DEPLOY_SINCE || "HEAD~1";
let all = args.includes("--all");

const games = existsSync(join(root, "games"))
  ? readdirSync(join(root, "games"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(root, "games", d.name, "wrangler.jsonc")))
      .map((d) => `games/${d.name}`)
  : [];
const frontends = [...games, "hub"];

function sh(command, cwd = root) {
  console.log(`  $ ${command}${cwd === root ? "" : `   (in ${cwd.slice(root.length + 1)})`}`);
  if (!dryRun) execSync(command, { cwd, stdio: "inherit", shell: true });
}

function changedFiles() {
  if (/^0+$/.test(since)) return null; // first push of a branch: no previous commit
  try {
    // Run git without a shell: cmd.exe on Windows treats ^ as an escape character.
    execFileSync("git", ["cat-file", "-e", `${since}^{commit}`], { cwd: root, stdio: "ignore" });
    return execFileSync("git", ["diff", "--name-only", since, "HEAD"], { cwd: root, encoding: "utf8" })
      .split(/\r?\n/)
      .filter(Boolean);
  } catch {
    return null;
  }
}

const targets = new Set();
if (!all) {
  const files = changedFiles();
  if (files === null) {
    console.log(`No usable base commit (${since}); deploying everything.`);
    all = true;
  } else {
    const shared = /^(packages\/|ship\.config\.json$|hub\/src\/releases\.json$|package(-lock)?\.json$|tsconfig\.base\.json$)/;
    for (const file of files) {
      if (shared.test(file)) frontends.forEach((t) => targets.add(t));
      else if (file.startsWith("api/")) targets.add("api");
      else if (file.startsWith("hub/")) targets.add("hub");
      else {
        const match = /^games\/([^/]+)\//.exec(file);
        if (match && games.includes(`games/${match[1]}`)) targets.add(`games/${match[1]}`);
      }
    }
  }
}
if (all) ["api", ...frontends].forEach((t) => targets.add(t));

// api first (new endpoints before the games that call them), hub last (it links to the games).
const order = (t) => (t === "api" ? 0 : t === "hub" ? 2 : 1);
const plan = [...targets].sort((a, b) => order(a) - order(b) || a.localeCompare(b));

if (plan.length === 0) {
  console.log("Nothing to deploy.");
  process.exit(0);
}
console.log(`Deploying: ${plan.join(", ")}${dryRun ? " (dry run)" : ""}\n`);

for (const target of plan) {
  const cwd = join(root, target);
  console.log(`> ${target}`);
  if (target === "api") {
    sh("npx wrangler d1 migrations apply ship-db --remote", cwd);
  } else {
    sh("npm run build", cwd);
  }
  sh("npx wrangler deploy", cwd);
  console.log("");
}
