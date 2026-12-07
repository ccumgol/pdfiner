// Undo/Redo history. Every edit in the app is a Command with do/undo.
// The History value itself is immutable: each operation returns a new one.

export type Command = {
  /** Short label shown in menus, e.g. "Rotate page 3". */
  readonly label: string;
  readonly apply: () => Promise<void>;
  readonly revert: () => Promise<void>;
};

export type History = {
  readonly past: readonly Command[];
  readonly future: readonly Command[];
};

export const emptyHistory: History = { past: [], future: [] };

export const canUndo = (h: History): boolean => h.past.length > 0;
export const canRedo = (h: History): boolean => h.future.length > 0;

/** Runs a new command. Clears the redo stack. Unlimited depth (Q15). */
export async function execute(h: History, cmd: Command): Promise<History> {
  await cmd.apply();
  return { past: [...h.past, cmd], future: [] };
}

export async function undo(h: History): Promise<History> {
  const cmd = h.past.at(-1);
  if (!cmd) return h;
  await cmd.revert();
  return { past: h.past.slice(0, -1), future: [cmd, ...h.future] };
}

export async function redo(h: History): Promise<History> {
  const [cmd, ...rest] = h.future;
  if (!cmd) return h;
  await cmd.apply();
  return { past: [...h.past, cmd], future: rest };
}
