import { describe, expect, test, vi } from "vitest";
import { mayClose, type Closable, type CloseAnswer } from "./may-close";

const doc = (unsaved: boolean, saves = true) => {
  const save = vi.fn(async () => saves);
  const closable: Closable = { settle: async () => undefined, hasUnsaved: () => unsaved, save };
  return { closable, save };
};
const answer = (a: CloseAnswer) => vi.fn(async () => a);

describe("mayClose", () => {
  test("closes without asking when everything is saved", async () => {
    const ask = answer("cancel");
    expect(await mayClose(2, () => doc(false).closable, ask)).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  test("asks for each unsaved document, the hidden side of split view too", async () => {
    const docs = [doc(true), doc(true)];
    const ask = answer("discard");
    expect(await mayClose(2, (i) => docs[i].closable, ask)).toBe(true);
    expect(ask.mock.calls).toEqual([[0], [1]]);
    expect(docs[0].save).not.toHaveBeenCalled();
  });

  test("cancel keeps the window open and asks nothing more", async () => {
    const ask = answer("cancel");
    expect(await mayClose(2, () => doc(true).closable, ask)).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  test("a save that was cancelled or failed keeps the window open", async () => {
    expect(await mayClose(1, () => doc(true, true).closable, answer("save"))).toBe(true);
    expect(await mayClose(1, () => doc(true, false).closable, answer("save"))).toBe(false);
  });

  test("counts the edit that was still being typed", async () => {
    let typed = false;
    const closable: Closable = { settle: async () => void (typed = true), hasUnsaved: () => typed, save: async () => true };
    const ask = answer("cancel");
    expect(await mayClose(1, () => closable, ask)).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
