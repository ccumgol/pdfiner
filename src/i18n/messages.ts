// All UI strings live here. Add a key to `en` first; `ko` must match its shape.

export const en = {
  appName: "ScanTrim",
  open: "Open PDF…",
  saveAsNew: "Save as new file…",
  overwrite: "Overwrite original",
  undo: "Undo",
  redo: "Redo",
  pages: (n: number) => `${n} ${n === 1 ? "page" : "pages"}`,
  empty: "Open a PDF to start. Nothing leaves your computer.",
  loading: "Opening…",
  saved: (path: string) => `Saved to ${path}`,
  confirmOverwriteTitle: "Overwrite original?",
  confirmOverwrite: (name: string) =>
    `This replaces "${name}" with the edited version. This cannot be undone.`,
  errorOpen: (msg: string) => `Could not open the file: ${msg}`,
  errorSave: (msg: string) => `Could not save the file: ${msg}`,
  errorRender: "Could not draw this page.",
};

export type Messages = typeof en;

export const ko: Messages = {
  appName: "ScanTrim",
  open: "PDF 열기…",
  saveAsNew: "새 파일로 저장…",
  overwrite: "원본에 덮어쓰기",
  undo: "실행 취소",
  redo: "다시 실행",
  pages: (n) => `${n}페이지`,
  empty: "PDF를 열어 시작하세요. 파일은 내 컴퓨터 밖으로 나가지 않습니다.",
  loading: "여는 중…",
  saved: (path) => `저장했습니다: ${path}`,
  confirmOverwriteTitle: "원본에 덮어쓸까요?",
  confirmOverwrite: (name) => `"${name}" 파일을 편집한 내용으로 바꿉니다. 되돌릴 수 없습니다.`,
  errorOpen: (msg) => `파일을 열지 못했습니다: ${msg}`,
  errorSave: (msg) => `파일을 저장하지 못했습니다: ${msg}`,
  errorRender: "이 페이지를 그리지 못했습니다.",
};

export type Locale = "ko" | "en";

const catalogs: Record<Locale, Messages> = { ko, en };

/** Picks Korean for any ko* language tag, English otherwise. */
export function detectLocale(languages: readonly string[]): Locale {
  return languages.some((l) => l.toLowerCase().startsWith("ko")) ? "ko" : "en";
}

export function messagesFor(locale: Locale): Messages {
  return catalogs[locale];
}
