// A picture chosen for a new signature or stamp, before it is kept: shown in
// the dialog, with its background removed or not.
import { useEffect, useState } from "react";
import { NORMAL_STRENGTH } from "../../model/stamps";
import { stampPicture, type StampPicture } from "./stamp-picture";

export function usePictureDraft(describe: (message: string) => string) {
  const [file, setFile] = useState<File | null>(null);
  const [clear, setClear] = useState(false);
  const [strength, setStrength] = useState(NORMAL_STRENGTH);
  const [picture, setPicture] = useState<StampPicture | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    let stale = false;
    stampPicture(file, clear ? strength : null).then(
      (next) => {
        if (stale) return;
        setPicture(next);
        setError(null);
      },
      (err: unknown) => {
        if (stale) return;
        setPicture(null);
        setError(describe(err instanceof Error ? err.message : String(err)));
      },
    );
    return () => {
      stale = true;
    };
    // `describe` only words the message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, clear, strength]);

  const choose = (next: File | null) => {
    setFile(next);
    setPicture(null);
    setError(null);
    setStrength(NORMAL_STRENGTH);
  };
  return { file, picture, error, clear, setClear, strength, setStrength, choose };
}

export type PictureDraft = ReturnType<typeof usePictureDraft>;
