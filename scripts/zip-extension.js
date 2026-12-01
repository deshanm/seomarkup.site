// Zips app/ into dist/seomarkup-<version>.zip for the Chrome Web Store.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("app/manifest.json", "utf8"));
mkdirSync("dist", { recursive: true });
const out = `dist/seomarkup-${version}.zip`;
execFileSync("zip", ["-r", "-q", "-X", `../${out}`, ".", "-x", "README.md", "-x", "*.DS_Store"], { cwd: "app", stdio: "inherit" });
console.log(out);
