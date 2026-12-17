// Page thumbnails as object URLs. Renders go through a RenderQueue (newest
// first, cancellable) and finished images are kept in an LRU cache, so
// scrolling back, undo and duplicated pages reuse them instead of decoding
// the page again (a 300dpi scan page takes ~70ms to decode).
// Thumbnails are always rendered unrotated; the UI rotates them with CSS.
import { ALL_SHOWN, type Shown } from "../model/annots-shown";
import type { PdfEngine } from "./client";
import { LruCache } from "./lru-cache";
import type { DocId } from "./protocol";
import { RenderQueue } from "./render-queue";

export type ThumbRequest = { promise: Promise<string>; cancel: () => void };

export type ThumbnailStoreOptions = {
  concurrency: number;
  maxCached: number;
  toUrl?: (png: Uint8Array) => string;
  revoke?: (url: string) => void;
};

const pngToUrl = (png: Uint8Array) => URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));

export class ThumbnailStore {
  private readonly engine: () => PdfEngine;
  private readonly queue: RenderQueue;
  private readonly cache: LruCache<string>;
  private readonly toUrl: (png: Uint8Array) => string;

  constructor(engine: () => PdfEngine, options: ThumbnailStoreOptions) {
    this.engine = engine;
    this.queue = new RenderQueue(options.concurrency);
    this.toUrl = options.toUrl ?? pngToUrl;
    this.cache = new LruCache(options.maxCached, options.revoke ?? ((url) => URL.revokeObjectURL(url)));
  }

  /**
   * Thumbnail `widthPx` pixels wide of page `index` (whose width is
   * `pageWidth` points). Higher `priority` renders first; only the
   * `shown` annotations of the file are drawn.
   */
  request(docId: DocId, index: number, widthPx: number, pageWidth: number, priority = 0, shown: Shown = ALL_SHOWN): ThumbRequest {
    const all = shown.annots && shown.signed;
    const key = `${docId}:${index}:${widthPx}${all ? "" : `:${+shown.annots}${+shown.signed}`}`;
    const cached = this.cache.get(key);
    if (cached) return { promise: Promise.resolve(cached), cancel: () => {} };

    const scale = widthPx / pageWidth;
    const job = this.queue.enqueue(() => this.engine().call("render", { docId, index, scale, ...(all ? {} : { shown }) }), priority);
    const promise = job.promise.then(({ png }) => {
      const raced = this.cache.get(key); // another request for the same page finished first
      if (raced) return raced;
      const url = this.toUrl(png);
      this.cache.set(key, url);
      return url;
    });
    return { promise, cancel: job.cancel };
  }

  /** Drops every cached image (e.g. when the engine and its doc ids go away). */
  clear(): void {
    this.cache.clear();
  }
}
