import { describe, expect, it } from "vitest";
import { RenderQueue } from "./render-queue";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("RenderQueue", () => {
  it("runs at most `concurrency` jobs, newest waiting job first", async () => {
    const q = new RenderQueue(1);
    const started: string[] = [];
    const gate = deferred();
    const job = (name: string, wait?: Promise<void>) => async () => {
      started.push(name);
      await wait;
      return name;
    };
    q.enqueue(job("a", gate.promise));
    q.enqueue(job("b"));
    const c = q.enqueue(job("c"));
    expect(started).toEqual(["a"]);
    gate.resolve();
    await expect(c.promise).resolves.toBe("c");
    await tick();
    expect(started).toEqual(["a", "c", "b"]);
  });

  it("runs higher-priority jobs first, newest first within a priority", async () => {
    const q = new RenderQueue(1);
    const started: string[] = [];
    const gate = deferred();
    const job = (name: string, wait?: Promise<void>) => async () => {
      started.push(name);
      await wait;
    };
    q.enqueue(job("busy", gate.promise));
    q.enqueue(job("visible-1"), 1);
    q.enqueue(job("visible-2"), 1);
    const last = q.enqueue(job("preload"));
    gate.resolve();
    await last.promise;
    expect(started).toEqual(["busy", "visible-2", "visible-1", "preload"]);
  });

  it("skips jobs cancelled before they start", async () => {
    const q = new RenderQueue(1);
    const gate = deferred();
    const started: string[] = [];
    q.enqueue(async () => {
      started.push("a");
      await gate.promise;
    });
    const b = q.enqueue(async () => void started.push("b"));
    b.cancel();
    expect(q.pending).toBe(0);
    gate.resolve();
    await tick();
    await tick();
    expect(started).toEqual(["a"]);
  });

  it("keeps going after a job fails", async () => {
    const q = new RenderQueue(1);
    const bad = q.enqueue(() => Promise.reject(new Error("x")));
    const good = q.enqueue(async () => 1);
    await expect(bad.promise).rejects.toThrow("x");
    await expect(good.promise).resolves.toBe(1);
  });
});
