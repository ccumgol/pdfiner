import { describe, expect, it } from "vitest";
import { EngineError, PdfEngine } from "./client";
import type { EngineRequest } from "./protocol";

/** Minimal stand-in for a Worker: records posts and lets tests reply. */
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  posted: EngineRequest[] = [];
  terminated = false;
  postMessage(msg: EngineRequest) {
    this.posted.push(msg);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const worker = new FakeWorker();
  const engine = new PdfEngine(worker as unknown as Worker);
  return { worker, engine };
}

describe("PdfEngine", () => {
  it("waits for the ready signal before sending", async () => {
    const { worker, engine } = setup();
    const result = engine.call("close", { docId: 1 });
    await tick();
    expect(worker.posted).toHaveLength(0);
    worker.reply({ ready: true });
    await tick();
    expect(worker.posted).toHaveLength(1);
    worker.reply({ id: worker.posted[0].id, ok: true, result: null });
    await expect(result).resolves.toBeNull();
  });

  it("turns error responses into EngineError with the code", async () => {
    const { worker, engine } = setup();
    worker.reply({ ready: true });
    const result = engine.call("render", { docId: 1, index: 5, scale: 1 });
    await tick();
    worker.reply({ id: worker.posted[0].id, ok: false, error: { code: "page-out-of-range", message: "no" } });
    await expect(result).rejects.toMatchObject({ code: "page-out-of-range" });
  });

  it("rejects pending calls when terminated", async () => {
    const { worker, engine } = setup();
    worker.reply({ ready: true });
    const result = engine.call("close", { docId: 1 });
    await tick();
    engine.terminate();
    await expect(result).rejects.toBeInstanceOf(EngineError);
    expect(worker.terminated).toBe(true);
  });

  it("rejects calls when the worker fails to start", async () => {
    const { worker, engine } = setup();
    worker.onerror?.({ message: "boom" } as ErrorEvent);
    await expect(engine.call("close", { docId: 1 })).rejects.toThrow("boom");
  });
});
