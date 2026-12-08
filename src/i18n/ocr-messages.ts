// Strings of text recognition (M10-7, M10-8), merged into the main catalogs
// in messages.ts. Add a key to `ocrEn` first; `ocrKo` must match it.
export const ocrEn = {
  ocrButton: "Recognize Text",
  ocrHint: "Finds the text in scanned pages (Korean and English) so it can be searched and copied. Pages that already have text are skipped.",
  ocrProgress: (done: number, total: number) => `Recognizing text… page ${done} of ${total}`,
  ocrStop: "Stop",
  ocrDone: (pages: number, skipped: number) =>
    `Recognized text on ${pages} page(s)${skipped > 0 ? `; ${skipped} page(s) already had text` : ""}. It is saved with the file.`,
  ocrStopped: (pages: number) => `Stopped. Text recognized on ${pages} page(s) is kept.`,
  ocrNothing: "Every page already has text; there was nothing to recognize.",
  ocrFailed: (msg: string) => `Text recognition failed: ${msg}`,
  ocrNoKorean:
    "Korean is not installed for text recognition in Windows, so only your other languages were used. Add Korean in Settings > Time & language > Language & region, then try again.",
  ocrBadge: "Text",
};

export type OcrMessages = typeof ocrEn;

export const ocrKo: OcrMessages = {
  ocrButton: "텍스트 인식",
  ocrHint: "스캔한 페이지의 글자(한국어·영어)를 찾아 검색하고 복사할 수 있게 합니다. 이미 글자가 있는 페이지는 건너뜁니다.",
  ocrProgress: (done, total) => `텍스트 인식 중… ${total}페이지 중 ${done}`,
  ocrStop: "중지",
  ocrDone: (pages, skipped) =>
    `${pages}페이지에서 글자를 인식했습니다${skipped > 0 ? ` (이미 글자가 있는 ${skipped}페이지는 건너뜀)` : ""}. 저장하면 파일에 함께 들어갑니다.`,
  ocrStopped: (pages) => `중지했습니다. 인식한 ${pages}페이지의 글자는 남겨 둡니다.`,
  ocrNothing: "모든 페이지에 이미 글자가 있어 인식할 것이 없습니다.",
  ocrFailed: (msg) => `텍스트 인식에 실패했습니다: ${msg}`,
  ocrNoKorean:
    "Windows에 한국어 인식 언어가 없어 다른 언어로만 인식했습니다. 설정 > 시간 및 언어 > 언어 및 지역에서 한국어를 추가한 뒤 다시 해 보세요.",
  ocrBadge: "글자",
};
