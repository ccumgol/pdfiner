// Web Worker that owns all mupdf documents, so heavy PDF work never blocks the UI.
import { EngineState, errorInfo, handlers } from "./handlers";
import { READY_MESSAGE, type EngineRequest, type EngineResponse, type MethodName } from "./protocol";

const state = new EngineState();
type WorkerScope = {
  onmessage: ((event: MessageEvent<EngineRequest>) => void) | null;
  postMessage(message: EngineResponse | typeof READY_MESSAGE, transfer?: Transferable[]): void;
};
const scope = self as unknown as WorkerScope;

function transferablesOf(result: unknown): Transferable[] {
  if (result && typeof result === "object") {
    const r = result as { bytes?: Uint8Array; png?: Uint8Array };
    const buf = r.bytes ?? r.png;
    if (buf) return [buf.buffer as ArrayBuffer];
  }
  return [];
}

scope.onmessage = (event) => {
  const { id, method, params } = event.data;
  let response: EngineResponse;
  try {
    const handler = handlers[method as MethodName] as (s: EngineState, p: unknown) => unknown;
    if (!handler) throw new Error(`Unknown method ${String(method)}`);
    const result = handler(state, params);
    response = { id, ok: true, result };
    scope.postMessage(response, transferablesOf(result));
  } catch (err) {
    response = { id, ok: false, error: errorInfo(err) };
    scope.postMessage(response);
  }
};

// mupdf loads with top-level await, so messages sent before this point would be
// dropped. The client waits for this signal before sending any request.
scope.postMessage(READY_MESSAGE);
