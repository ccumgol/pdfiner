// Strings of the stamp library (M10-5), merged into the main catalogs in
// messages.ts. Add a key to `stampsEn` first; `stampsKo` must match it.
export const stampsEn = {
  stampTitle: "Stamps",
  stampIntro: "Keep pictures you use often, such as a signature scan or a logo, and put them on any page.",
  stampNone: "No stamps yet. Add a PNG or JPEG picture.",
  stampAdd: "Add a picture…",
  stampFromPicture: "New stamp from a picture",
  stampKeep: "Save Only",
  pictureChosen: "The chosen picture",
  pictureOther: "Another Picture…",
  pictureClear: "Remove the background",
  pictureClearNote: "Makes the paper see-through and cuts the empty edges. Good for scans and photos of signatures and seals; leave it off for logos with white parts.",
  pictureStrength: "Strength",
  stampName: "Name",
  stampUse: "Use",
  stampRemove: "Remove",
  stampClose: "Close",
  stampLocal: "Stamps are kept only on this computer.",
  stampNotSaved: "The stamp could not be kept for next time (storage is full). Remove some stamps or use smaller pictures.",
};

export type StampsMessages = typeof stampsEn;

export const stampsKo: StampsMessages = {
  stampTitle: "스탬프",
  stampIntro: "서명 스캔본이나 기관 로고처럼 자주 쓰는 그림을 보관해 두고 어느 페이지에나 넣습니다.",
  stampNone: "아직 스탬프가 없습니다. PNG나 JPEG 그림을 추가하세요.",
  stampAdd: "그림 추가…",
  stampFromPicture: "그림으로 새 스탬프 만들기",
  stampKeep: "저장만",
  pictureChosen: "고른 그림",
  pictureOther: "다른 그림…",
  pictureClear: "배경 제거",
  pictureClearNote: "종이 색을 투명하게 하고 빈 가장자리를 잘라냅니다. 스캔하거나 사진으로 찍은 서명·도장에 좋습니다. 흰 부분이 있는 로고라면 끄세요.",
  pictureStrength: "세기",
  stampName: "이름",
  stampUse: "넣기",
  stampRemove: "삭제",
  stampClose: "닫기",
  stampLocal: "스탬프는 이 컴퓨터에만 저장됩니다.",
  stampNotSaved: "저장 공간이 가득 차 스탬프를 보관하지 못했습니다. 안 쓰는 스탬프를 지우거나 더 작은 그림을 쓰세요.",
};
