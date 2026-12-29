// Wording for the Android app on a phone or tablet: a finger instead of a
// mouse, the device instead of the computer, no keyboard keys. Only the texts
// that differ are here; every other one comes from the desktop catalog.
import type { Messages } from "./messages";

type Nested = "markHint" | "settingsLanguages";

export type DeviceWording = Partial<Omit<Messages, Nested>> & {
  readonly markHint?: Partial<Messages["markHint"]>;
  readonly settingsLanguages?: Partial<Messages["settingsLanguages"]>;
};

/** The catalog with the device wording laid over it; nested groups keep their other texts. */
export function withDeviceWording(messages: Messages, wording: DeviceWording): Messages {
  return {
    ...messages,
    ...wording,
    markHint: { ...messages.markHint, ...wording.markHint },
    settingsLanguages: { ...messages.settingsLanguages, ...wording.settingsLanguages },
  };
}

export const deviceEn: DeviceWording = {
  empty: "Open a PDF or a picture to start. Nothing leaves your device.",
  unreadablePicture: "this device cannot read this kind of picture (save it as JPEG or PNG first)",
  cropHint: "Drag the frame to move it, and drag the round handle outside a corner to turn the page. Press Apply when it fits.",
  signatureLocal: "Signatures are kept only on this device.",
  stampLocal: "Stamps are kept only on this device.",
  favEditDone: "Tap a tool to add it to the front of the bar or take it out, then press the star again.",
  settingsTooltipsHint: "A short description appears when a stylus rests on a button (not when you tap it)",
  settingsLanguages: { auto: "Same as the device" },
  settingsLocal: "Settings are kept on this device.",
  outlineRename: "Rename (double-tap)",
  viewZoomHint: "Size compared with the fit; tap to go back to it",
  propsNoSelection: "Tap a page to see what you can do with it.",
  skewIntro: "Detect the tilt of every page, then check the pages marked ⚠. Tap a page to fix it here.",
  placeMoveHint: "Each tap on an arrow moves the page 1 mm.",
  markHint: {
    select: "Tap a mark to select it, drag to move, drag the corner to resize. Double-tap text or a note to edit.",
    text: "Tap where the text box goes, then type. For a name or date on a form, turn on \"Part of the page\".",
    note: "Tap where the note goes, then type.",
    ink: "Draw with your finger or a stylus.",
    marker: "Draw over the text like a real highlighter. Choose the colour and thickness above.",
    signature: "Press the button to pick a saved signature or make a new one.",
    signhere: "Tap, or drag to size it, where the signer should sign to put a yellow \"Sign Here\" flag. It always reads in English.",
    stamp: "Press the button to pick a saved stamp or add a new one.",
    badge: "Tap to place the next number (1, 2, 3...). The text size sets how big it is.",
    edittext: "Tap a line of the page's text to rewrite it there. New text keeps the line's own font when it has every character, otherwise a Nanum font; on a scan the spot is covered in paper colour.",
    field: "Choose a kind above, then tap where the field goes or drag its size. Save and open the file to fill it in; a saved field cannot be moved any more.",
  },
};

export const deviceKo: DeviceWording = {
  empty: "PDF나 그림 파일을 열어 시작하세요. 파일은 이 기기 밖으로 나가지 않습니다.",
  unreadablePicture: "이 기기에서는 이 형식의 그림을 읽을 수 없습니다 (JPEG나 PNG로 바꿔 저장한 뒤 열어 주세요)",
  cropHint: "틀을 끌어 옮기고, 모퉁이 밖 동그란 핸들을 끌어 페이지를 돌립니다. 맞으면 '적용'을 누르세요.",
  signatureLocal: "서명은 이 기기에만 저장됩니다.",
  stampLocal: "스탬프는 이 기기에만 저장됩니다.",
  settingsTooltipsHint: "펜을 버튼 위에 대고 있으면 짧은 설명이 나옵니다 (손가락으로 누를 때는 나오지 않습니다)",
  settingsLanguages: { auto: "기기 설정과 같게" },
  settingsLocal: "설정은 이 기기에 저장됩니다.",
  placeMoveHint: "화살표를 한 번 누를 때마다 1mm씩 옮깁니다.",
  markHint: {
    ink: "손가락이나 펜으로 그리세요.",
    marker: "진짜 형광펜처럼 글자 위에 죽 그으세요. 색과 굵기는 위에서 고릅니다.",
    signature: "단추를 눌러 저장한 서명을 고르거나 새로 만드세요.",
    stamp: "단추를 눌러 저장한 스탬프를 고르거나 새로 추가하세요.",
  },
};
