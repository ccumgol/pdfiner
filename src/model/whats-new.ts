// What each version added, shown once after an update and from the Help
// menu. Add an entry here for every release (docs/RELEASING.md).
export type News = { readonly version: string; readonly items: { readonly ko: readonly string[]; readonly en: readonly string[] } };

/** Newest first. */
export const NEWS: readonly News[] = [
  {
    version: "1.1.2",
    items: {
      ko: ["안드로이드: 홈 화면과 앱 목록에 PDFiner 아이콘이 제대로 보입니다"],
      en: ["Android: the home screen and app list show the PDFiner icon"],
    },
  },
  {
    version: "1.1.1",
    items: {
      ko: [
        "안드로이드: 파일·메일·메신저 앱의 PDF를 'PDFiner로 열기'와 '공유'로 열고, PDF 기본 앱으로 정할 수 있습니다",
        "글자 고치기에서 고친 줄 아래에 원래 글자의 아랫부분이 밑줄처럼 비치던 문제를 고쳤습니다",
      ],
      en: [
        "Android: open PDFs from file, mail and chat apps with Open with or Share, and make PDFiner your default PDF app",
        "Edit text: the bottoms of the old letters no longer show under a rewritten line like an underline",
      ],
    },
  },
  {
    version: "1.1.0",
    items: {
      ko: [
        "PDF의 기본 앱으로 지정할 수 있습니다: 설정 → PDF 기본 앱",
        "입력칸 만들기: 글자 칸, 체크 상자, 선택 목록을 그려 채울 수 있는 양식을 만듭니다",
        "주석을 만든 직후 손잡이로 크기를 바꿉니다. Sign Here 표시는 끌어서 원하는 크기로 넣습니다",
        "내 도구: 별 단추로 자주 쓰는 주석 도구를 막대 맨 앞에 모읍니다",
        "서명·스탬프 단추에 마우스를 올리면 저장한 것이 나타나고, 누르거나 끌어서 바로 넣습니다",
        "서명·스탬프 그림을 미리 보면서 배경을 제거합니다",
        "⌘(Ctrl) + 마우스 휠로 확대·축소하고, 주석·크롭 화면에서도 왼쪽 막대의 너비를 바꿉니다",
        "파일 메뉴에서 최근에 연 파일을 다시 엽니다",
        "저장하지 않은 채 창을 닫으면 저장할지 묻습니다",
        "문서에서 글자 찾기(⌘F, Ctrl+F)",
        "주석과 서명을 따로 숨기고, 인쇄할 때도 고릅니다",
        "보내기용 사본: 서명을 고정하고 편집을 막은 PDF로 저장합니다",
      ],
      en: [
        "PDFiner can be your default PDF app: Settings → Default PDF app",
        "Make forms: draw text fields, check boxes and drop-down lists for others to fill in",
        "Resize a mark by its handle right after making it, and drag to place a Sign Here flag at any size",
        "My tools: press the star to gather the tools you use often at the front of the bar",
        "Rest the pointer on the signature or stamp button to see the saved ones, then click or drag one onto the page",
        "See the picture of a new signature or stamp first, and remove its background",
        "Zoom with ⌘ (Ctrl) and the mouse wheel, and resize the sidebar while annotating and cropping too",
        "Reopen recent files from the File menu",
        "Closing a window with unsaved changes asks whether to save",
        "Find text in the document (⌘F, Ctrl+F)",
        "Hide annotations and signatures apart, also when printing",
        "A copy to send: signatures fixed in the page and editing locked",
      ],
    },
  },
];

export const SEEN_VERSION_KEY = "pdfiner.seenVersion";
/** The first version out did not keep which version ran; its settings tell that it did. */
const FIRST_VERSION = "1.0.0";
const OWN_PREFIX = "pdfiner.";

const numbers = (v: string) => v.split(".").map((n) => Number.parseInt(n, 10) || 0);

/** Negative when `a` is older than `b`. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** The news after `seen` up to `current` (all up to `current` when `seen` is null). */
export const newsBetween = (seen: string | null, current: string, news: readonly News[] = NEWS): News[] =>
  news.filter((n) => compareVersions(n.version, current) <= 0 && (seen === null || compareVersions(n.version, seen) > 0));

/** The version used before this start; null when PDFiner is new on this computer. */
export function lastVersion(storage: Pick<Storage, "getItem" | "key" | "length">): string | null {
  const seen = storage.getItem(SEEN_VERSION_KEY);
  if (seen) return seen;
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  return keys.some((k) => k?.startsWith(OWN_PREFIX)) ? FIRST_VERSION : null;
}
