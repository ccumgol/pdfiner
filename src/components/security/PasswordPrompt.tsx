// Asks for the password of a protected file while it is being opened.
// `ask` returns a promise that settles when the user opens or skips.
import { useCallback, useState, type FormEvent } from "react";
import { useMessages } from "../../i18n/context";
import type { AskPassword } from "../../state/open-file";
import { useModal } from "../useModal";

type Pending = { readonly fileName: string; readonly wrong: boolean; readonly resolve: (password: string | null) => void };

function PasswordDialog({ pending }: { pending: Pending | null }) {
  const t = useMessages();
  const ref = useModal(pending !== null);
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const answer = (value: string | null) => {
    setPassword("");
    pending?.resolve(value);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password !== "") answer(password);
  };
  return (
    <dialog ref={ref} className="split-dialog password-dialog" onCancel={(e) => { e.preventDefault(); answer(null); }}>
      <form onSubmit={submit}>
        <h2>{t.passwordTitle}</h2>
        <p>{pending && t.passwordAsk(pending.fileName)}</p>
        {pending?.wrong && <p className="status status-error" role="alert">{t.passwordWrong}</p>}
        <label className="password-field">
          {t.passwordLabel}
          <input
            key={pending?.fileName}
            type={shown ? "text" : "password"}
            value={password}
            autoFocus
            autoComplete="off"
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="annotate-field">
          <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />
          {t.passwordShow}
        </label>
        <div className="dialog-actions">
          <span className="spacer" />
          <button type="button" onClick={() => answer(null)}>{t.passwordCancel}</button>
          <button type="submit" className="primary" disabled={password === ""}>{t.passwordOpen}</button>
        </div>
      </form>
    </dialog>
  );
}

/** A stable `ask` for the workspace, and the dialog element to render. */
export function usePasswordPrompt() {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback<AskPassword>(
    (fileName, wrong) =>
      new Promise((resolve) => {
        setPending({
          fileName,
          wrong,
          resolve: (value) => {
            setPending(null);
            resolve(value);
          },
        });
      }),
    [],
  );
  return { ask, dialog: <PasswordDialog pending={pending} /> };
}
