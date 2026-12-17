import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import { compareVersions, lastVersion, NEWS, newsBetween, SEEN_VERSION_KEY, type News } from "./whats-new";

const news = (version: string): News => ({ version, items: { ko: ["새 기능"], en: ["new"] } });
const LIST = [news("1.10.0"), news("1.2.0"), news("1.1.0")];
const storage = (data: Record<string, string>) => ({
  getItem: (k: string) => data[k] ?? null,
  key: (i: number) => Object.keys(data)[i] ?? null,
  length: Object.keys(data).length,
});

describe("what is new", () => {
  it("compares versions by number", () => {
    expect(compareVersions("1.10.0", "1.9.9")).toBeGreaterThan(0);
    expect(compareVersions("1.1", "1.1.0")).toBe(0);
  });
  it("lists what came after the version used before", () => {
    expect(newsBetween("1.1.0", "1.10.0", LIST).map((n) => n.version)).toEqual(["1.10.0", "1.2.0"]);
    expect(newsBetween("1.2.0", "1.2.0", LIST)).toEqual([]);
    expect(newsBetween(null, "1.2.0", LIST).map((n) => n.version)).toEqual(["1.2.0", "1.1.0"]);
  });
  it("knows a computer that ran the first version from a new one", () => {
    expect(lastVersion(storage({}))).toBeNull();
    expect(lastVersion(storage({ "pdfiner.view": "{}" }))).toBe("1.0.0");
    expect(lastVersion(storage({ [SEEN_VERSION_KEY]: "1.2.0" }))).toBe("1.2.0");
  });
  it("has an entry for the version being released, in both languages", () => {
    if (compareVersions(pkg.version, "1.0.0") > 0) expect(NEWS[0].version).toBe(pkg.version);
    for (const n of NEWS) expect(n.items.ko).toHaveLength(n.items.en.length);
  });
});
