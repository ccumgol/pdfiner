import { describe, expect, it } from "vitest";
import {
  inkMarkFor,
  padPoint,
  loadSignatures,
  signatureFromStrokes,
  storeSignatures,
  withoutSignature,
  withSignature,
  type Signature,
} from "./signatures";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("drawn signatures", () => {
  it("normalises strokes into their own box", () => {
    const sig = signatureFromStrokes([[{ x: 10, y: 10 }, { x: 110, y: 60 }]]);
    expect(sig?.aspect).toBe(2);
    expect(sig?.strokes[0]).toEqual([{ x: 0, y: 0 }, { x: 1, y: 1 }]);
  });

  it("ignores an empty drawing", () => {
    expect(signatureFromStrokes([])).toBeNull();
    expect(signatureFromStrokes([[]])).toBeNull();
  });

  it("places the strokes inside a rect as a pen mark", () => {
    const sig = signatureFromStrokes([[{ x: 0, y: 0 }, { x: 20, y: 10 }]]);
    if (!sig) throw new Error("no signature");
    const mark = inkMarkFor(sig, { x: 100, y: 200, width: 40, height: 20 });
    expect(mark.strokes[0]).toEqual([{ x: 100, y: 200 }, { x: 140, y: 220 }]);
  });
});

describe("saved signatures", () => {
  it("round-trips through storage, newest first", () => {
    const store = memory();
    const a: Signature = { id: "a", kind: "image", dataUrl: "data:image/png;base64,AA", aspect: 3 };
    const b = signatureFromStrokes([[{ x: 0, y: 0 }, { x: 4, y: 2 }]]);
    if (!b) throw new Error("no signature");
    const list = withSignature(withSignature([], a), b);
    expect(storeSignatures(store, list)).toBe(true);
    expect(storeSignatures({ setItem: () => { throw new Error("full"); } }, list)).toBe(false);
    expect(loadSignatures(store).map((s) => s.id)).toEqual([b.id, "a"]);
    expect(withoutSignature(list, "a")).toHaveLength(1);
  });

  it("skips broken data instead of failing", () => {
    const store = memory();
    store.setItem("pdfiner.signatures", "{not json");
    expect(loadSignatures(store)).toEqual([]);
    store.setItem("pdfiner.signatures", JSON.stringify([{ id: 1 }, { id: "x", kind: "image", dataUrl: "http://x", aspect: 1 }]));
    expect(loadSignatures(store)).toEqual([]);
    const badPoint = { id: "y", kind: "ink", aspect: 2, strokes: [[{ x: 0, y: 0 }, { x: "1", y: null }]] };
    store.setItem("pdfiner.signatures", JSON.stringify([badPoint, { id: "z", kind: "ink", aspect: 2, strokes: "no" }]));
    expect(loadSignatures(store)).toEqual([]);
  });
});

describe("signatures on turned pages", () => {
  it("draws left-to-right on screen when the page is turned a quarter", () => {
    const sig = signatureFromStrokes([[{ x: 0, y: 0 }, { x: 20, y: 0 }]]);
    if (!sig) throw new Error("no signature");
    // Shown 40 x 20 on screen; the page-space rect is 20 x 40.
    const mark = inkMarkFor(sig, { x: 0, y: 0, width: 20, height: 40 }, 90);
    const [start, end] = mark.strokes[0];
    // On a page turned 90° clockwise, screen "right" is page "up".
    expect(start.y).toBeGreaterThan(end.y);
  });
});

describe("padPoint", () => {
  const pad = { width: 420, height: 150 };

  it("keeps the point as it is when the pad is shown at full size", () => {
    expect(padPoint({ x: 110, y: 70 }, { left: 10, top: 20, width: 420, height: 150 }, pad)).toEqual({ x: 100, y: 50 });
  });

  it("scales the point back when a narrow screen shows the pad smaller", () => {
    expect(padPoint({ x: 220, y: 95 }, { left: 10, top: 20, width: 210, height: 75 }, pad)).toEqual({ x: 420, y: 150 });
  });

  it("does not divide by zero before the pad is laid out", () => {
    expect(padPoint({ x: 5, y: 5 }, { left: 0, top: 0, width: 0, height: 0 }, pad)).toEqual({ x: 5, y: 5 });
  });
});
