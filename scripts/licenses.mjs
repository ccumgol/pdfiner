// Writes public/help/licenses-full.html: the full licence texts of PDFiner
// (AGPL) and of everything built into the app, npm packages and Rust crates,
// for Mac and Windows. Run it after changing dependencies:
//   node scripts/licenses.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "public", "help", "licenses-full.html");
const TARGETS = ["aarch64-apple-darwin", "x86_64-apple-darwin", "x86_64-pc-windows-msvc"];
/** Packages with types only: nothing of them is in the app. */
const TYPES_ONLY = new Set(["@types/react", "csstype"]);
const LICENSE_FILE = /^(licen[cs]e|copying|notice|unlicense)/i;
const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;

const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

/** Crates packed without their licence file: the sibling from the same project that has it. */
const SIBLING = { selectors: "cssparser", "alloc-stdlib": "alloc-no-stdlib" };

const run = (cmd, args) => JSON.parse(execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", maxBuffer: MAX_OUTPUT_BYTES }));
const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** The same text with other line breaks or spacing counts as one. */
const normal = (s) => s.replace(/\s+/g, " ").trim();

function npmPackages() {
  return Object.values(run("pnpm", ["licenses", "list", "--prod", "--json"]))
    .flat()
    .filter((p) => !TYPES_ONLY.has(p.name) && p.name !== "mupdf")
    .flatMap((p) => p.paths.map((dir, i) => ({ name: p.name, version: p.versions[i], license: p.license, dir, by: p.author ?? "" })));
}

/** Crates linked into the app for one target (build and test tools left out). */
function cratesFor(target) {
  const data = run("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", target, "--manifest-path", "src-tauri/Cargo.toml"]);
  const packages = new Map(data.packages.map((p) => [p.id, p]));
  const nodes = new Map(data.resolve.nodes.map((n) => [n.id, n]));
  const seen = new Set();
  const visit = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    nodes.get(id).deps.filter((d) => d.dep_kinds.some((k) => k.kind === null)).forEach((d) => visit(d.pkg));
  };
  visit(data.resolve.root);
  seen.delete(data.resolve.root);
  return [...seen].map((id) => packages.get(id));
}

function crates() {
  const all = new Map(TARGETS.flatMap(cratesFor).map((p) => [p.id, p]));
  return [...all.values()].map((p) => ({
    name: p.name,
    version: p.version,
    license: p.license ?? "see text",
    dir: dirname(p.manifest_path),
    by: p.authors.join(", ") || p.repository || "",
  }));
}

/** The licence files that apply: the MIT one alone where MIT is a choice, else all. */
function licenseTexts({ dir, license }) {
  const files = readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && LICENSE_FILE.test(f.name)).map((f) => f.name);
  const mitIsAChoice = /\bMIT\b/.test(license) && !/\bAND\b/.test(license);
  const mit = mitIsAChoice ? files.filter((f) => /mit/i.test(f)) : [];
  return (mit.length > 0 ? mit : files).map((f) => readFileSync(join(dir, f), "utf8").trim());
}

function textsOf(pkg, all) {
  const own = licenseTexts(pkg);
  if (own.length > 0) return own;
  const sibling = all.find((p) => p.name === SIBLING[pkg.name]);
  if (sibling) return licenseTexts(sibling);
  if (/\bMIT\b/.test(pkg.license)) return [`${pkg.name}, by ${pkg.by} (used under the MIT License; the package has no licence file of its own)\n\n${MIT_TEXT}`];
  throw new Error(`No licence text found for ${pkg.name} ${pkg.version} (${pkg.license})`);
}

/** Packages sharing the same text, as one entry each. */
function grouped(packages) {
  const groups = new Map();
  for (const pkg of packages) {
    const label = `${pkg.name} ${pkg.version} (${pkg.license})`;
    for (const text of textsOf(pkg, packages)) {
      const key = normal(text);
      const found = groups.get(key);
      groups.set(key, { text: found?.text ?? text, labels: [...(found?.labels ?? []), label] });
    }
  }
  return [...groups.values()].sort((a, b) => a.labels[0].localeCompare(b.labels[0], "en"));
}

const entry = ({ text, labels }) =>
  `<details><summary>${escape([...new Set(labels)].join(", "))}</summary>\n<pre>${escape(text)}</pre></details>`;

function page(npm, rust) {
  const agpl = readFileSync(join(ROOT, "LICENSE"), "utf8").trimEnd();
  return `<!DOCTYPE html>
<!-- Made by scripts/licenses.mjs; do not edit by hand. -->
<html lang="en">
<head>
<meta charset="utf-8">
<title>Full licence texts · 라이선스 전문</title>
<link rel="stylesheet" href="help.css">
</head>
<body>
<p><a href="licenses.html">← Licenses · 라이선스</a></p>
<h1>Full licence texts · 라이선스 전문</h1>
<p>Click a name to read its licence. 이름을 누르면 전문이 열립니다.</p>

<h2>PDFiner, MuPDF — GNU Affero General Public License 3.0</h2>
<details><summary>AGPL-3.0</summary>
<pre>${escape(agpl)}</pre></details>

<h2>JavaScript packages</h2>
${grouped(npm).map(entry).join("\n")}

<h2>Rust crates</h2>
${grouped(rust).map(entry).join("\n")}
</body>
</html>
`;
}

if (!existsSync(join(ROOT, "node_modules"))) throw new Error("Run pnpm install first");
const npm = npmPackages();
const rust = crates();
// Some crates ship their licence with Windows line endings.
writeFileSync(OUT, (page(npm, rust)).replace(/\r\n?/g, "\n"));
process.stdout.write(`${OUT}: ${npm.length} npm packages, ${rust.length} crates\n`);
