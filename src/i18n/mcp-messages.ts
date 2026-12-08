// Strings for the AI assistant connection (M9), merged into the main
// catalogs in messages.ts. Add a key to `mcpEn` first; `mcpKo` must match it.

export const mcpEn = {
  mcpButton: "AI assistant…",
  mcpTitle: "AI assistant connection (MCP)",
  mcpIntro: "Lets an AI assistant such as Claude Desktop or Claude Code use PDFiner: open PDFs, turn, delete, move, straighten and crop pages, and save. Changes show up here and can be undone.",
  mcpToggle: "Allow an AI assistant to use PDFiner",
  mcpPrivacy: "The assistant gets file names, page counts, page sizes and settings only, never the text or pictures of pages. What it gets may still go to the assistant's cloud model.",
  mcpSafety: "Saving asks you here every time. Only PDFs inside your home folder can be opened or saved, and existing files are never overwritten.",
  mcpSetupDesktop: "Claude Desktop: Settings → Developer → Edit Config, add this to claude_desktop_config.json, then restart Claude.",
  mcpSetupCode: "Claude Code: run this in a terminal.",
  mcpCopy: "Copy",
  mcpCopied: "Copied",
  mcpRecent: "Recent requests",
  mcpNoCalls: "No requests yet.",
  mcpFailed: "failed",
  mcpClose: "Close",
  mcpUnavailable: "Only the desktop app can connect to an AI assistant.",
  mcpError: (message: string) => `The connection could not start: ${message}`,
  mcpSaveAsk: (path: string, count: number) =>
    `The AI assistant wants to save ${count} page${count === 1 ? "" : "s"} as a new file:\n${path}\n\nAllow it?`,
};

export const mcpKo: typeof mcpEn = {
  mcpButton: "AI 연결…",
  mcpTitle: "AI 도우미 연결 (MCP)",
  mcpIntro: "Claude Desktop·Claude Code 같은 AI 도우미가 PDFiner로 PDF를 열고, 페이지를 돌리고·지우고·옮기고, 기울기를 바로잡고, 자르고, 저장할 수 있게 합니다. 바뀐 내용은 여기 바로 보이고 실행 취소할 수 있습니다.",
  mcpToggle: "AI 도우미가 PDFiner를 쓰도록 허용",
  mcpPrivacy: "AI 도우미에는 파일 이름·페이지 수·페이지 크기·설정만 전달되고, 페이지의 글자와 그림은 보내지 않습니다. 다만 도우미가 받은 내용은 그 도우미의 클라우드 모델로 갈 수 있습니다.",
  mcpSafety: "저장할 때는 매번 여기서 허락을 묻습니다. 홈 폴더 안의 PDF만 열고 저장할 수 있고, 이미 있는 파일은 덮어쓰지 않습니다.",
  mcpSetupDesktop: "Claude Desktop: 설정 → 개발자 → 설정 편집에서 claude_desktop_config.json에 아래 내용을 넣고 Claude를 다시 켜세요.",
  mcpSetupCode: "Claude Code: 터미널에서 아래 명령을 실행하세요.",
  mcpCopy: "복사",
  mcpCopied: "복사함",
  mcpRecent: "최근 요청",
  mcpNoCalls: "아직 요청이 없습니다.",
  mcpFailed: "실패",
  mcpClose: "닫기",
  mcpUnavailable: "AI 도우미 연결은 데스크톱 앱에서만 쓸 수 있습니다.",
  mcpError: (message: string) => `연결을 시작하지 못했습니다: ${message}`,
  mcpSaveAsk: (path: string, count: number) => `AI 도우미가 ${count}페이지를 새 파일로 저장하려고 합니다:\n${path}\n\n허락할까요?`,
};
