// Chooses the password saved files get: the one the files were opened with,
// none, or a new one (typed twice).
import { useState, type FormEvent } from "react";
import { useMessages } from "../../i18n/context";
import { passwordProblem, savePassword, type Protection } from "../../model/protection";
import { useModal } from "../useModal";

type Props = {
  open: boolean;
  protection: Protection;
  /** Passwords the open files were opened with (only whether one exists matters here). */
  opened: readonly { readonly password?: string }[];
  onDone: (next: Protection | null) => void;
};

type Mode = Protection["mode"];

export function ProtectDialog({ open, protection, opened, onDone }: Props) {
  const t = useMessages();
  const ref = useModal(open);
  const [mode, setMode] = useState<Mode>(protection.mode);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const problem = mode === "new" ? passwordProblem(password, again) : null;
  const keepsNone = savePassword({ mode: "keep" }, opened) === undefined;

  const close = (next: Protection | null) => {
    setPassword("");
    setAgain("");
    onDone(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (problem) return;
    close(mode === "new" ? { mode, password } : { mode });
  };
  const choice = (value: Mode, label: string) => (
    <label className="protect-choice">
      <input type="radio" name="protect" checked={mode === value} onChange={() => setMode(value)} />
      {label}
    </label>
  );

  return (
    <dialog ref={ref} className="split-dialog protect-dialog" onCancel={(e) => { e.preventDefault(); close(null); }}>
      <form onSubmit={submit}>
        <h2>{t.protectTitle}</h2>
        {choice("keep", t.protectKeep)}
        {mode === "keep" && keepsNone && <p className="muted">{t.protectKeepNone}</p>}
        {choice("none", t.protectNone)}
        {choice("new", t.protectNew)}
        {mode === "new" && (
          <div className="protect-new">
            <input type="password" value={password} autoComplete="new-password" aria-label={t.passwordLabel} onChange={(e) => setPassword(e.target.value)} />
            <input type="password" value={again} autoComplete="new-password" placeholder={t.protectAgain} aria-label={t.protectAgain} onChange={(e) => setAgain(e.target.value)} />
            {problem && password !== "" && <p className="status status-error">{t.protectProblems[problem]}</p>}
          </div>
        )}
        <p className="muted">{t.protectNote}</p>
        <div className="dialog-actions">
          <span className="spacer" />
          <button type="button" onClick={() => close(null)}>{t.protectCancel}</button>
          <button type="submit" className="primary" disabled={problem !== null}>{t.protectOk}</button>
        </div>
      </form>
    </dialog>
  );
}
