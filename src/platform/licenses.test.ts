import { describe, expect, it } from "vitest";
import cargoLock from "../../src-tauri/Cargo.lock?raw";
import license from "../../LICENSE?raw";
import packageJson from "../../package.json?raw";
import full from "../../public/help/licenses-full.html?raw";

const REMEDY = "run: node scripts/licenses.mjs";

/** Names and versions in Cargo.lock, as "name version". */
const locked = new Set([...cargoLock.matchAll(/name = "(.+)"\nversion = "(.+)"/g)].map(([, name, version]) => `${name} ${version}`));

describe("the licence texts shipped in the app", () => {
  it("hold the whole AGPL", () => {
    const agpl = license.trimEnd().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    expect(full.includes(agpl), REMEDY).toBe(true);
  });

  it("cover every npm package the app uses", () => {
    const { dependencies } = JSON.parse(packageJson) as { dependencies: Record<string, string> };
    const missing = Object.keys(dependencies).filter((name) => name !== "mupdf" && !full.includes(`${name} `));
    expect(missing, REMEDY).toEqual([]);
  });

  it("match the Rust crates in Cargo.lock", () => {
    const rust = full.slice(full.indexOf("<h2>Rust crates</h2>"));
    const listed = [...rust.matchAll(/<summary>(.+)<\/summary>/g)].flatMap(([, s]) => [...s.matchAll(/([\w-]+) (\d+\.\d+\.\d+[^\s]*) \(/g)].map(([, n, v]) => `${n} ${v}`));
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((crate) => !locked.has(crate)), REMEDY).toEqual([]);
  });
});
