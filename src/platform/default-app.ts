// PDFiner as the app that opens PDFs (src-tauri/src/default_app.rs).
import { invoke, isTauri } from "@tauri-apps/api/core";

export const canBeDefaultApp = isTauri();

/** True when PDFs open in PDFiner; null where that cannot be told (Windows). */
export const isDefaultPdfApp = () => invoke<boolean | null>("is_default_pdf_app");
/** Makes it so on a Mac; opens the Default apps page of Windows Settings there. */
export const makeDefaultPdfApp = () => invoke<void>("make_default_pdf_app");
