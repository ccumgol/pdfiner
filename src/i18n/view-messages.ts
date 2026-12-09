// Strings of the window layout and view options (M11), merged into the main
// catalogs in messages.ts. Add a key to `viewEn` first; `viewKo` must match it.
export const viewEn = {
  viewSidebar: "Page Panel",
  viewSidebarHint: "Show thumbnails at the side and the pages in the middle; hide it to see all thumbnails",
  viewFitPage: "Fit Page",
  viewFitWidth: "Fit Width",
  viewContinuous: "Continuous",
  viewTwoUp: "Two Pages",
  viewPrev: "Previous page",
  viewNext: "Next page",
  panelPages: "Pages",
  panelProperties: "Properties",
  propsNoSelection: "Click a page to see what you can do with it.",
  propsSelected: (n: number) => `${n} page(s) selected`,
  propsSize: (w: number, h: number) => `${w} × ${h} mm`,
  propsRotation: (deg: number) => `Turned ${deg}°`,
  propsPageActions: "Page",
  propsDocActions: "Document",
  viewLabels: "Show Button Names",
  viewLabelsHint: "Show names next to the icons of the tool buttons",
};

export type ViewMessages = typeof viewEn;

export const viewKo: ViewMessages = {
  viewSidebar: "페이지 패널",
  viewSidebarHint: "옆에 썸네일, 가운데 실제 페이지를 보여 줍니다. 숨기면 전체 썸네일을 봅니다",
  viewFitPage: "쪽 맞춤",
  viewFitWidth: "폭 맞춤",
  viewContinuous: "연속 보기",
  viewTwoUp: "2쪽 펼침",
  viewPrev: "이전 페이지",
  viewNext: "다음 페이지",
  panelPages: "페이지",
  panelProperties: "속성",
  propsNoSelection: "페이지를 누르면 그 페이지로 할 수 있는 일이 여기 나옵니다.",
  propsSelected: (n) => `${n}페이지 선택됨`,
  propsSize: (w, h) => `${w} × ${h} mm`,
  propsRotation: (deg) => `${deg}° 돌림`,
  propsPageActions: "페이지",
  propsDocActions: "문서",
  viewLabels: "버튼에 이름 표시",
  viewLabelsHint: "도구 버튼의 아이콘 옆에 이름을 함께 보여 줍니다",
};
