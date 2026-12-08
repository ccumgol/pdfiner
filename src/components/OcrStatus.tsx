// Progress line of text recognition, with Stop; then its result.
import { useMessages } from "../i18n/context";
import type { OcrState } from "../state/useOcr";

type Props = { state: OcrState; onStop: () => void; onDismiss: () => void };

export function OcrStatus({ state, onStop, onDismiss }: Props) {
  const t = useMessages();
  if (state.kind === "idle") return null;
  if (state.kind === "running") {
    return (
      <p className="status ocr-status" role="status">
        <progress max={state.total} value={state.done - 1} />
        {t.ocrProgress(state.done, state.total)}
        <button onClick={onStop}>{t.ocrStop}</button>
      </p>
    );
  }
  return (
    <p className={`status ocr-status ${state.error ? "status-error" : ""}`} role="status">
      {state.message}
      <button onClick={onDismiss} aria-label="OK">OK</button>
    </p>
  );
}
