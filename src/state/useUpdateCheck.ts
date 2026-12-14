// Looks for a new version when the first window opens (at most once a day,
// when allowed in Settings), or right away when the person asks.
import { useCallback, useEffect, useState } from "react";
import { checkIsDue, LAST_CHECK_KEY, readLastCheck } from "../model/update-check";
import { findUpdate, isUpdateWindow, type FoundUpdate } from "../platform/updates";
import { useSettings } from "./settings-context";

export type UpdateState =
  | { readonly kind: "idle" }
  | { readonly kind: "checking" }
  | { readonly kind: "found"; readonly update: FoundUpdate }
  /** Shown only after a check the person asked for. */
  | { readonly kind: "latest" }
  | { readonly kind: "failed"; readonly message: string };

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function noteCheck(): void {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
  } catch (err) {
    // Only means the next start checks again.
    console.warn("could not keep the update check time", err);
  }
}

export function useUpdateCheck() {
  const { settings } = useSettings();
  const [state, setState] = useState<UpdateState>({ kind: "idle" });

  const run = useCallback(async (asked: boolean) => {
    setState({ kind: "checking" });
    try {
      const update = await findUpdate();
      noteCheck();
      setState(update ? { kind: "found", update } : asked ? { kind: "latest" } : { kind: "idle" });
    } catch (err) {
      // A quiet daily check that fails (offline) says nothing; it tries again next time.
      if (!asked) console.warn("update check failed", err);
      setState(asked ? { kind: "failed", message: errorText(err) } : { kind: "idle" });
    }
  }, []);

  useEffect(() => {
    if (!isUpdateWindow() || !checkIsDue(settings.updates, readLastCheck(localStorage), Date.now())) return;
    void run(false);
    // Once per start: turning the setting on later waits for the next start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    setState((s) => {
      if (s.kind === "found") void s.update.dismiss().catch((err: unknown) => console.warn("could not let go of the update", err));
      return { kind: "idle" };
    });
  }, []);

  return { state, checkNow: () => run(true), close };
}
