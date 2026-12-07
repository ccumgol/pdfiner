import { describe, expect, it } from "vitest";
import { canRedo, canUndo, emptyHistory, execute, redo, undo, type Command } from "./history";

function counterCommand(log: string[], name: string): Command {
  return {
    label: name,
    apply: async () => void log.push(`do ${name}`),
    revert: async () => void log.push(`undo ${name}`),
  };
}

describe("history", () => {
  it("undoes and redoes in order", async () => {
    const log: string[] = [];
    let h = await execute(emptyHistory, counterCommand(log, "a"));
    h = await execute(h, counterCommand(log, "b"));
    h = await undo(h);
    h = await undo(h);
    h = await redo(h);
    expect(log).toEqual(["do a", "do b", "undo b", "undo a", "do a"]);
    expect(h.past.map((c) => c.label)).toEqual(["a"]);
    expect(h.future.map((c) => c.label)).toEqual(["b"]);
  });

  it("clears redo after a new command", async () => {
    const log: string[] = [];
    let h = await execute(emptyHistory, counterCommand(log, "a"));
    h = await undo(h);
    expect(canRedo(h)).toBe(true);
    h = await execute(h, counterCommand(log, "c"));
    expect(canRedo(h)).toBe(false);
  });

  it("does not mutate earlier history values", async () => {
    const log: string[] = [];
    const h1 = await execute(emptyHistory, counterCommand(log, "a"));
    const h2 = await undo(h1);
    expect(h1.past).toHaveLength(1);
    expect(h2.past).toHaveLength(0);
    expect(emptyHistory.past).toHaveLength(0);
  });

  it("is a no-op when there is nothing to undo or redo", async () => {
    expect(canUndo(emptyHistory)).toBe(false);
    expect(await undo(emptyHistory)).toBe(emptyHistory);
    expect(await redo(emptyHistory)).toBe(emptyHistory);
  });

  it("keeps history unchanged when a command fails", async () => {
    const failing: Command = {
      label: "bad",
      apply: () => Promise.reject(new Error("nope")),
      revert: async () => {},
    };
    await expect(execute(emptyHistory, failing)).rejects.toThrow("nope");
    expect(emptyHistory.past).toHaveLength(0);
  });
});
