// Strings for the AI assistant connection (M9), merged into the main
// catalogs in messages.ts. Add a key to `mcpEn` first; `mcpKo` must match it.

export const mcpEn = {
  mcpButton: "AI assistant…",
  mcpTitle: "AI assistant connection (MCP)",
  mcpIntro:
    "Lets an AI assistant (Claude, Cursor, Gemini CLI, Antigravity, Codex and other MCP apps on this computer) use PDFiner: open and merge PDFs, turn, delete, duplicate, move, straighten and crop pages, add text, highlights, notes, shapes, whiteout, Sign Here flags and stamps, fill forms, recognize text, and save. Changes show up here and can be undone.",
  mcpToggle: "Allow an AI assistant to use PDFiner",
  mcpContentToggle: "Let the assistant read page text and pictures",
  mcpContentNote:
    "Needed for reading, searching and looking at pages, form values and added text (to proofread, summarize, or place marks by what the page says). The text and page pictures go to the assistant's cloud model.",
  mcpPrivacy: "Without it, the assistant gets file names, page counts, page sizes and settings only. What it gets may still go to the assistant's cloud model.",
  mcpSafety: "Saving asks you here every time. Only PDFs inside your home folder can be opened or saved, and existing files are never overwritten.",
  mcpSetupJson: "Claude Desktop (Settings → Developer → Edit Config), Cursor (~/.cursor/mcp.json), Gemini CLI (~/.gemini/settings.json) and Antigravity (MCP servers → raw config): add this, then restart the app.",
  mcpSetupCode: "Claude Code: run this in a terminal.",
  mcpSetupCodex: "Codex CLI: add this to ~/.codex/config.toml.",
  mcpCopy: "Copy",
  mcpCopied: "Copied",
  mcpRecent: "Recent requests",
  mcpNoCalls: "No requests yet.",
  mcpFailed: "failed",
  mcpClose: "Close",
  mcpUnavailable: "Only the desktop app can connect to an AI assistant.",
  mcpError: (message: string) => `The connection could not start: ${message}`,
  mcpSaveAsk: (path: string, count: number, locked: boolean) =>
    `The AI assistant wants to save ${count} page${count === 1 ? "" : "s"} as a new file${locked ? " locked with a password it chose" : ""}:\n${path}\n\nAllow it?`,
};

export const mcpKo: typeof mcpEn = {
  mcpButton: "AI 연결…",
  mcpTitle: "AI 도우미 연결 (MCP)",
  mcpIntro:
    "이 컴퓨터의 AI 도우미(Claude, Cursor, Gemini CLI, Antigravity, Codex 등 MCP 앱)가 PDFiner로 PDF를 열고 합치고, 페이지를 돌리고·지우고·복제하고·옮기고, 기울기를 바로잡고 자르고, 글상자·형광펜·메모·도형·화이트아웃·Sign Here·스탬프를 넣고, 양식을 채우고, 글자를 인식하고, 저장할 수 있게 합니다. 바뀐 내용은 여기 바로 보이고 실행 취소할 수 있습니다.",
  mcpToggle: "AI 도우미가 PDFiner를 쓰도록 허용",
  mcpContentToggle: "AI 도우미가 페이지 글자와 그림도 읽도록 허용",
  mcpContentNote:
    "페이지 글자 읽기·찾기, 페이지 그림 보기, 양식 값과 넣은 글 보기에 필요합니다(교정, 요약, 내용에 맞춰 표시 넣기 등). 글자와 페이지 그림이 AI 도우미의 클라우드 모델로 갑니다.",
  mcpPrivacy: "이 항목을 끄면 AI 도우미에는 파일 이름·페이지 수·페이지 크기·설정만 전달됩니다. 다만 도우미가 받은 내용은 그 도우미의 클라우드 모델로 갈 수 있습니다.",
  mcpSafety: "저장할 때는 매번 여기서 허락을 묻습니다. 홈 폴더 안의 PDF만 열고 저장할 수 있고, 이미 있는 파일은 덮어쓰지 않습니다.",
  mcpSetupJson: "Claude Desktop(설정 → 개발자 → 설정 편집), Cursor(~/.cursor/mcp.json), Gemini CLI(~/.gemini/settings.json), Antigravity(MCP 서버 → 직접 설정): 아래 내용을 넣고 앱을 다시 켜세요.",
  mcpSetupCode: "Claude Code: 터미널에서 아래 명령을 실행하세요.",
  mcpSetupCodex: "Codex CLI: ~/.codex/config.toml에 아래 내용을 넣으세요.",
  mcpCopy: "복사",
  mcpCopied: "복사함",
  mcpRecent: "최근 요청",
  mcpNoCalls: "아직 요청이 없습니다.",
  mcpFailed: "실패",
  mcpClose: "닫기",
  mcpUnavailable: "AI 도우미 연결은 데스크톱 앱에서만 쓸 수 있습니다.",
  mcpError: (message: string) => `연결을 시작하지 못했습니다: ${message}`,
  mcpSaveAsk: (path: string, count: number, locked: boolean) =>
    `AI 도우미가 ${count}페이지를 새 파일로 저장하려고 합니다${locked ? "(도우미가 정한 암호로 잠금)" : ""}:\n${path}\n\n허락할까요?`,
};
