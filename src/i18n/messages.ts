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
  addFiles: "Add PDFs…",
  rotateLeft: "Rotate left",
  rotateRight: "Rotate right",
  duplicate: "Duplicate",
  delete: "Delete",
  exportSelection: "Export selected…",
  split: "Split…",
  selectedCount: (n: number) => `${n} selected`,
  dropHint: "Drop PDFs here to add them",
  pageLabel: (n: number) => `Page ${n}`,
  savedMany: (n: number, folder: string) => `Saved ${n} files to ${folder}`,
  splitTitle: "Split into files",
  splitByRanges: "By page ranges",
  splitEvery: "Every N pages",
  rangesHint: "Example: 1-3, 5, 8-  (each group becomes one file)",
  everyHint: "Pages per file",
  splitPreview: (n: number) => `${n} ${n === 1 ? "file" : "files"} will be created`,
  rangeError: (kind: "empty" | "syntax" | "out-of-range" | "reversed", part: string) =>
    ({
      empty: "Enter at least one page or range.",
      syntax: `"${part}" is not a page or range.`,
      "out-of-range": `"${part}" is outside the document.`,
      reversed: `"${part}" goes backwards.`,
    })[kind],
  chooseFolder: "Choose folder and split",
  cancel: "Cancel",
  editLabels: {
    add: "Add files",
    rotate: "Rotate",
    delete: "Delete pages",
    duplicate: "Duplicate pages",
    move: "Move pages",
  },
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
  addFiles: "PDF 추가…",
  rotateLeft: "왼쪽으로 회전",
  rotateRight: "오른쪽으로 회전",
  duplicate: "복제",
  delete: "삭제",
  exportSelection: "선택 페이지 내보내기…",
  split: "나누기…",
  selectedCount: (n) => `${n}개 선택됨`,
  dropHint: "PDF를 여기에 끌어다 놓으면 추가됩니다",
  pageLabel: (n) => `${n}페이지`,
  savedMany: (n, folder) => `${n}개 파일을 저장했습니다: ${folder}`,
  splitTitle: "여러 파일로 나누기",
  splitByRanges: "페이지 범위로",
  splitEvery: "N페이지마다",
  rangesHint: "예: 1-3, 5, 8-  (쉼표로 나눈 묶음마다 파일 하나)",
  everyHint: "파일당 페이지 수",
  splitPreview: (n) => `파일 ${n}개가 만들어집니다`,
  rangeError: (kind, part) =>
    ({
      empty: "페이지나 범위를 하나 이상 입력하세요.",
      syntax: `"${part}"는 페이지나 범위 형식이 아닙니다.`,
      "out-of-range": `"${part}"는 문서 범위를 벗어납니다.`,
      reversed: `"${part}"는 순서가 거꾸로입니다.`,
    })[kind],
  chooseFolder: "폴더 고르고 나누기",
  cancel: "취소",
  editLabels: {
    add: "파일 추가",
    rotate: "회전",
    delete: "페이지 삭제",
    duplicate: "페이지 복제",
    move: "페이지 이동",
  },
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
