import { describe, expect, it } from "vitest";
import { KEEP, passwordProblem, savePassword } from "./protection";

describe("savePassword", () => {
  const opened = [{}, { password: "first" }, { password: "second" }];

  it("keeps the password of the first protected file by default", () => {
    expect(savePassword(KEEP, opened)).toBe("first");
    expect(savePassword(KEEP, [{}])).toBeUndefined();
  });

  it("follows the user's choice", () => {
    expect(savePassword({ mode: "none" }, opened)).toBeUndefined();
    expect(savePassword({ mode: "new", password: "new" }, [{}])).toBe("new");
  });
});

describe("passwordProblem", () => {
  it("accepts a typed-twice password", () => expect(passwordProblem("비밀 1", "비밀 1")).toBeNull());
  it("rejects empty, comma and mismatch", () => {
    expect(passwordProblem("", "")).toBe("empty");
    expect(passwordProblem("a,b", "a,b")).toBe("comma");
    expect(passwordProblem("ab", "ac")).toBe("mismatch");
  });
});
