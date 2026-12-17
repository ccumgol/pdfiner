import { describe, expect, it } from "vitest";
import type { PdfEngine } from "./client";
import { ThumbnailStore } from "./thumbnails";

type RenderArgs = { docId: number; index: number; scale: number };

function fakeEngine() {
  const calls: RenderArgs[] = [];
  const engine = {
    call: async (_method: "render", args: RenderArgs) => {
      calls.push(args);
      return { width: 10, height: 10, png: new Uint8Array([args.index]) };
    },
  } as unknown as PdfEngine;
  return { engine: () => engine, calls };
}

function makeStore(maxCached = 10) {
  const fake = fakeEngine();
  const revoked: string[] = [];
  let n = 0;
  const store = new ThumbnailStore(fake.engine, {
    concurrency: 1,
    maxCached,
    toUrl: (png) => `blob:${png[0]}-${++n}`,
    revoke: (url) => revoked.push(url),
  });
  return { store, calls: fake.calls, revoked };
}

describe("ThumbnailStore", () => {
  it("renders unrotated at the scale for the requested width", async () => {
    const { store, calls } = makeStore();
    await store.request(1, 2, 320, 640).promise;
    expect(calls).toEqual([{ docId: 1, index: 2, scale: 0.5 }]);
  });

  it("reuses a cached thumbnail instead of rendering again", async () => {
    const { store, calls } = makeStore();
    const first = await store.request(1, 0, 320, 612).promise;
    const second = await store.request(1, 0, 320, 612).promise;
    expect(second).toBe(first);
    expect(calls).toHaveLength(1);
  });

  it("keeps pictures with and without annotations apart", async () => {
    const { store, calls } = makeStore();
    const shown = await store.request(1, 0, 320, 640).promise;
    const hidden = await store.request(1, 0, 320, 640, 0, { annots: false, signed: true }).promise;
    expect(hidden).not.toBe(shown);
    expect(calls).toEqual([{ docId: 1, index: 0, scale: 0.5 }, { docId: 1, index: 0, scale: 0.5, shown: { annots: false, signed: true } }]);
  });

  it("keeps one URL when two requests for the same page race", async () => {
    const { store, calls, revoked } = makeStore();
    const [a, b] = await Promise.all([store.request(1, 0, 320, 612).promise, store.request(1, 0, 320, 612).promise]);
    expect(a).toBe(b);
    expect(calls).toHaveLength(2);
    expect(revoked).toEqual([]);
  });

  it("revokes evicted and cleared URLs", async () => {
    const { store, revoked } = makeStore(1);
    const first = await store.request(1, 0, 320, 612).promise;
    const second = await store.request(1, 1, 320, 612).promise;
    expect(revoked).toEqual([first]);
    store.clear();
    expect(revoked).toEqual([first, second]);
  });

  it("never renders a request cancelled while waiting", async () => {
    const { store, calls } = makeStore();
    const busy = store.request(1, 0, 320, 612);
    const skipped = store.request(1, 1, 320, 612);
    skipped.cancel();
    await busy.promise;
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.map((c) => c.index)).toEqual([0]);
  });
});
