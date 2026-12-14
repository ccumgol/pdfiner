// Opens one file in the engine. A password-protected file asks the user for
// its password (again after a wrong one) until it opens or they give up.
import { EngineError, type PdfEngine } from "../engine/client";
import type { OpenedDoc } from "../engine/protocol";
import { readablePicture } from "../platform/decode-picture";
import { readOpened, type OpenedFile } from "../platform/files";

/** Asks for a file's password; null when the user gives up. `wrong` says the last one failed. */
export type AskPassword = (fileName: string, wrong: boolean) => Promise<string | null>;

export type OpenResult = { readonly doc: OpenedDoc; readonly password?: string } | null;

const isPasswordError = (err: unknown, code: string) => err instanceof EngineError && err.code === code;

/** The opened document (with the password that opened it), or null when the user gave up. */
export async function openFile(engine: PdfEngine, file: OpenedFile, ask: AskPassword): Promise<OpenResult> {
  let password: string | undefined;
  for (;;) {
    // Read again on every try: the bytes are handed over to the worker.
    // WebP and HEIC pictures are turned into PNG/JPEG here; the engine cannot read them.
    const bytes = await readablePicture(await readOpened(file.id));
    try {
      const doc = await engine.call("open", { bytes, password }, [bytes.buffer as ArrayBuffer]);
      return password === undefined ? { doc } : { doc, password };
    } catch (err) {
      if (!isPasswordError(err, "needs-password") && !isPasswordError(err, "wrong-password")) throw err;
      const answer = await ask(file.name, password !== undefined);
      if (answer === null) return null;
      password = answer;
    }
  }
}
