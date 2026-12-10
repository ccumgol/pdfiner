import { describe, expect, it } from "vitest";
import type { Mark } from "./marks";
import { canRestack, restackMark } from "./mark-order";

const mark = (id: string) => ({ id, kind: "rect" }) as unknown as Mark;
const ids = (marks: readonly Mark[]) => marks.map((m) => m.id).join("");
const abcd = ["a", "b", "c", "d"].map(mark);

describe("stacking order", () => {
  it("brings a mark to the front or sends it to the back", () => {
    expect(ids(restackMark("b", "front")(abcd))).toBe("acdb");
    expect(ids(restackMark("c", "back")(abcd))).toBe("cabd");
  });

  it("moves a mark one place up or down", () => {
    expect(ids(restackMark("b", "forward")(abcd))).toBe("acbd");
    expect(ids(restackMark("b", "backward")(abcd))).toBe("bacd");
  });

  it("leaves the list as it was at the ends and does not change it in place", () => {
    expect(ids(restackMark("d", "forward")(abcd))).toBe("abcd");
    expect(ids(restackMark("a", "back")(abcd))).toBe("abcd");
    expect(ids(abcd)).toBe("abcd");
  });

  it("says which moves are possible", () => {
    expect(canRestack(abcd, "d", "front")).toBe(false);
    expect(canRestack(abcd, "d", "backward")).toBe(true);
    expect(canRestack(abcd, "a", "back")).toBe(false);
    expect(canRestack(abcd, "x", "front")).toBe(false);
  });
});
