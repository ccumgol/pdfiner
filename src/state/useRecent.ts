// The recent files of the File menu, kept in step between windows. Opening
// one fills this window when it is empty, else a new window.
import { useEffect, useState } from "react";
import type { OpenedFile } from "../platform/files";
import { clearRecent, hasRecent, onRecentChanged, openRecent, recentFiles, type RecentFile } from "../platform/recent";
import { newWindow } from "../platform/windows";

export type Recent = {
  readonly files: readonly RecentFile[];
  readonly open: (path: string) => void;
  readonly clear: () => void;
};

type Options = { empty: boolean; add: (files: OpenedFile[]) => Promise<void>; onError: (err: unknown) => void };

/** Null where there are none to keep (a browser). */
export function useRecent({ empty, add, onError }: Options): Recent | null {
  const [files, setFiles] = useState<readonly RecentFile[]>([]);

  useEffect(() => {
    if (!hasRecent) return;
    const load = () => void recentFiles().then(setFiles).catch(onError);
    load();
    const unlisten = onRecentChanged(load);
    return () => void unlisten.then((fn) => fn());
  }, [onError]);

  if (!hasRecent) return null;
  const open = async (path: string) => {
    const file = await openRecent(path);
    await (empty ? add([file]) : newWindow([file.id]));
  };
  return { files, open: (path) => void open(path).catch(onError), clear: () => void clearRecent().catch(onError) };
}
