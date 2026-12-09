// Strings of the menu bar and split view (M11-3, M11-5), merged into the
// main catalogs in messages.ts. Add a key to `menuEn` first; `menuKo` must match it.
export const menuEn = {
  menuFile: "File",
  menuEdit: "Edit",
  menuView: "View",
  menuPage: "Page",
  menuTools: "Tools",
  menuWindow: "Window",
  menuOpenNewWindow: "Open in New Window…",
  menuSelectAll: "Select All Pages",
  menuDeselect: "Deselect",
  menuSplitView: "Split View (Two Documents)",
  splitOpenHint: "Open a PDF here, or drag pages from the other side.",
  splitClose: "Close This Side",
  splitViewButton: "Split View",
  menuHelp: "Help",
  helpManual: "PDFiner Help",
  helpLicenses: "Licenses",
  helpClose: "Close",
  /** The manual page in public/help for this language. */
  helpPage: "help/en.html",
};

export type MenuMessages = typeof menuEn;

export const menuKo: MenuMessages = {
  menuFile: "파일",
  menuEdit: "편집",
  menuView: "보기",
  menuPage: "페이지",
  menuTools: "도구",
  menuWindow: "윈도우",
  menuOpenNewWindow: "새 창에서 열기…",
  menuSelectAll: "모든 페이지 선택",
  menuDeselect: "선택 해제",
  menuSplitView: "분할 보기 (두 문서)",
  splitOpenHint: "여기에 PDF를 열거나, 반대쪽에서 페이지를 끌어오세요.",
  splitClose: "이쪽 닫기",
  splitViewButton: "분할 보기",
  menuHelp: "도움말",
  helpManual: "PDFiner 사용 설명서",
  helpLicenses: "라이선스",
  helpClose: "닫기",
  helpPage: "help/ko.html",
};
