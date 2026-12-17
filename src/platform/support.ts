// The page where people can support PDFiner. Links in the help frame cannot
// leave the app, so it is opened in the web browser (src-tauri/src/support.rs).
import { invoke, isTauri } from "@tauri-apps/api/core";

const SUPPORT_URL = "https://buymeacoffee.com/ccumgol";

export async function openSupportPage(): Promise<void> {
  if (isTauri()) await invoke<void>("open_support_page");
  else window.open(SUPPORT_URL, "_blank", "noopener");
}
