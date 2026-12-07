// Promise-based client for the PDF worker.
import type { EngineMethods, EngineRequest, EngineResponse, MethodName } from "./protocol";

const READY_TIMEOUT_MS = 30_000;

export class EngineError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "EngineError";
  }
}

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class PdfEngine {
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  private readonly ready: Promise<void>;

  constructor(private readonly worker: Worker) {
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new EngineError("worker", "PDF engine did not start")),
        READY_TIMEOUT_MS,
      );
      worker.onmessage = (event: MessageEvent<EngineResponse | { ready: true }>) => {
        if ("ready" in event.data) {
          clearTimeout(timer);
          resolve();
          return;
        }
        this.settle(event.data);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        const error = new EngineError("worker", event.message || "PDF engine failed");
        reject(error);
        this.failAll(error);
      };
    });
    // Avoid an unhandled rejection if nobody calls before a startup failure.
    this.ready.catch(() => {});
  }

  static create(): PdfEngine {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    return new PdfEngine(worker);
  }

  async call<M extends MethodName>(
    method: M,
    params: EngineMethods[M]["params"],
    transfer: Transferable[] = [],
  ): Promise<EngineMethods[M]["result"]> {
    await this.ready;
    const id = this.nextId++;
    const request: EngineRequest<M> = { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker.postMessage(request, transfer);
    });
  }

  terminate(): void {
    this.failAll(new EngineError("terminated", "Engine was terminated"));
    this.worker.terminate();
  }

  private settle(response: EngineResponse): void {
    const entry = this.pending.get(response.id);
    if (!entry) return;
    this.pending.delete(response.id);
    if (response.ok) entry.resolve(response.result);
    else entry.reject(new EngineError(response.error.code, response.error.message));
  }

  private failAll(error: Error): void {
    for (const entry of this.pending.values()) entry.reject(error);
    this.pending.clear();
  }
}
