// Strings for forms and passwords (M6), merged into the main catalogs in
// messages.ts. Add a key to `formsEn` first; `formsKo` must match it.
import type { PasswordProblem } from "../model/protection";

export const formsEn = {
  xfaNotice: (names: string) =>
    `${names}: this PDF has an XFA form, which PDFiner cannot show or fill. Its fields may be missing or look different; open it in Adobe Acrobat to fill it.`,
  skippedProtected: (names: string) => `Not opened (no password given): ${names}.`,
  passwordTitle: "Password needed",
  passwordAsk: (name: string) => `"${name}" is protected. Type its password to open it.`,
  passwordWrong: "That password is not right. Try again.",
  passwordLabel: "Password",
  passwordOpen: "Open",
  passwordCancel: "Skip this file",
  passwordShow: "Show",
  protect: "Password…",
  protectTitle: "Password for saved files",
  protectKeep: "Same password as when opened",
  protectKeepNone: "(no open file had a password, so files are saved without one)",
  protectNone: "No password",
  protectNew: "New password:",
  protectAgain: "Type it again",
  protectNote: "The password is kept only while PDFiner is open. Anyone with the password can open the saved file; without it, nobody can, so keep it somewhere safe.",
  protectProblems: { empty: "Type a password.", comma: "A password cannot contain a comma (,).", mismatch: "The two passwords are not the same." } satisfies Record<PasswordProblem, string>,
  protectOk: "OK",
  protectCancel: "Cancel",
  formNone: "This page has no form fields.",
  formReadOnly: "Read-only field",
};

export const formsKo: typeof formsEn = {
  xfaNotice: (names: string) =>
    `${names}: 이 PDF에는 XFA 양식이 들어 있어 PDFiner로는 보거나 채울 수 없습니다. 양식 칸이 안 보이거나 다르게 보일 수 있으니, 채우려면 Adobe Acrobat에서 여세요.`,
  skippedProtected: (names: string) => `암호를 넣지 않아 열지 않았습니다: ${names}`,
  passwordTitle: "암호가 필요합니다",
  passwordAsk: (name: string) => `"${name}" 파일은 암호로 잠겨 있습니다. 열려면 암호를 입력하세요.`,
  passwordWrong: "암호가 맞지 않습니다. 다시 입력하세요.",
  passwordLabel: "암호",
  passwordOpen: "열기",
  passwordCancel: "이 파일 건너뛰기",
  passwordShow: "보이기",
  protect: "암호…",
  protectTitle: "저장할 파일의 암호",
  protectKeep: "열 때 쓴 암호 그대로",
  protectKeepNone: "(암호로 연 파일이 없어 지금은 암호 없이 저장됩니다)",
  protectNone: "암호 없음",
  protectNew: "새 암호:",
  protectAgain: "한 번 더 입력",
  protectNote: "암호는 PDFiner를 켜 둔 동안에만 기억합니다. 저장한 파일은 이 암호가 있어야만 열 수 있으니 따로 잘 적어 두세요.",
  protectProblems: { empty: "암호를 입력하세요.", comma: "암호에는 쉼표(,)를 쓸 수 없습니다.", mismatch: "두 암호가 서로 다릅니다." },
  protectOk: "확인",
  protectCancel: "취소",
  formNone: "이 페이지에는 양식 칸이 없습니다.",
  formReadOnly: "읽기 전용 칸",
};
