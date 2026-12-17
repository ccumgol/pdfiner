// The questions before a window closes: each document with unsaved changes is
// offered for saving. Any "cancel", or a save that did not happen, keeps the
// window open.

export type CloseAnswer = "save" | "discard" | "cancel";

/** What closing needs from one open document. */
export type Closable = {
  /** Finishes the edit in progress (typing, a straightening being tried). */
  settle: () => Promise<void>;
  hasUnsaved: () => boolean;
  /** Saves as a new file; false when cancelled or failed. */
  save: () => Promise<boolean>;
};

/** `docAt` gives the document as of now: saving needs what `settle` just changed. */
export async function mayClose(count: number, docAt: (i: number) => Closable, ask: (i: number) => Promise<CloseAnswer>): Promise<boolean> {
  for (let i = 0; i < count; i++) {
    await docAt(i).settle();
    if (!docAt(i).hasUnsaved()) continue;
    const answer = await ask(i);
    if (answer === "cancel") return false;
    if (answer === "save" && !(await docAt(i).save())) return false;
  }
  return true;
}
