// Checks every JSON-LD block in the built website (website/dist) with the
// extension's own rules, so the site never ships markup its product would flag.
// Usage: node scripts/check-site-jsonld.js [distDir]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { checkItem } from "../app/rules.js";

const dist = process.argv[2] || "website/dist";
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith(".html")) files.push(p);
  }
})(dist);

let blocks = 0;
let failures = 0;
const SCRIPT = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;

for (const file of files) {
  const html = readFileSync(file, "utf8");
  for (const match of html.matchAll(SCRIPT)) {
    blocks++;
    let parsed;
    try {
      parsed = JSON.parse(match[1]);
    } catch (e) {
      failures++;
      console.error(`✕ ${relative(dist, file)}: invalid JSON (${e.message})`);
      continue;
    }
    const roots = Array.isArray(parsed) ? parsed : [parsed];
    for (const root of roots) {
      const context = root["@context"];
      const items = Array.isArray(root["@graph"]) ? root["@graph"] : [root];
      for (const data of items) {
        const { issues } = checkItem({ data, context, format: "json-ld" });
        for (const issue of issues.filter((i) => i.level === "error")) {
          failures++;
          console.error(`✕ ${relative(dist, file)} ${data["@type"]}: ${issue.message}`);
        }
      }
    }
  }
}

console.log(`Checked ${blocks} JSON-LD blocks in ${files.length} pages: ${failures ? `${failures} errors` : "no errors"}.`);
process.exit(failures ? 1 : 0);
