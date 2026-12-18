# PDFiner

A free, open-source PDF editor for macOS and Windows. Its main job is cleaning up
flatbed scans: straighten tilted pages, then crop odd and even pages to a real paper
size (B5, A5, …). It also merges, splits, annotates, fills forms and edits text.

**[한국어 설명은 아래에 있습니다 ↓](#한국어)**

> Status: getting ready for the first release (1.0). See [ROADMAP.md](ROADMAP.md).

## Download

- **macOS** (11 or later): the `.dmg` from [Releases](https://github.com/ccumgol/pdfiner/releases), signed and notarized by Apple: it opens without the "unidentified developer" warning, so there is nothing to allow in Privacy & Security. The app updates itself.
- **Windows** (10 or 11): from the [Microsoft Store](https://apps.microsoft.com/detail/9NF4Q7HPPR1W). The Store keeps it up to date.

## User guide

Step-by-step instructions for every feature: **[User Guide (English)](docs/manual/en.md)** · [사용 설명서 (한국어)](docs/manual/ko.md)

## Privacy

All processing happens on your computer. PDF content is never uploaded. The only
network use is checking for updates on the Mac (can be turned off) and downloading
Google Fonts when you ask for them. See [PRIVACY.md](PRIVACY.md).

## AI assistant (MCP)

PDFiner can let an AI assistant on this computer use it through the
[Model Context Protocol](https://modelcontextprotocol.io): Claude Desktop, Claude Code,
Cursor, Gemini CLI, Antigravity, Codex CLI and other apps that run local (stdio) MCP
servers. It is **off by default**: turn it on with **AI assistant… → Allow an AI assistant
to use PDFiner**. The same dialog shows the exact settings to copy.

- Claude Desktop, Cursor (`~/.cursor/mcp.json`), Gemini CLI (`~/.gemini/settings.json`),
  Antigravity (MCP servers → raw config):

  ```json
  { "mcpServers": { "pdfiner": { "command": "/Applications/PDFiner.app/Contents/MacOS/pdfiner", "args": ["--mcp"] } } }
  ```

  On Windows (Microsoft Store app) the command is
  `%LOCALAPPDATA%\Microsoft\WindowsApps\pdfiner.exe`; the dialog shows it.

- Claude Code: `claude mcp add pdfiner -- "/Applications/PDFiner.app/Contents/MacOS/pdfiner" --mcp`
- Codex CLI (`~/.codex/config.toml`):

  ```toml
  [mcp_servers.pdfiner]
  command = '/Applications/PDFiner.app/Contents/MacOS/pdfiner'
  args = ["--mcp"]
  ```

ChatGPT accepts only MCP servers on the internet, so it cannot reach PDFiner.

The assistant starts `PDFiner --mcp`, which talks to the running app over 127.0.0.1 with a
random token (stored in the app's data folder, readable only by you). Tools:

- Pages: `get_status`, `open_pdf` (merge), `rotate_pages`, `delete_pages`, `duplicate_pages`,
  `move_pages`, `deskew_pages`, `crop_to_content`, `crop_pages`, `undo`, `save_pdf`
  (split by saving parts; optional password)
- Content: `get_page_text`, `find_text`, `render_page` (PNG picture), `run_ocr`,
  `get_form_fields`, `fill_form`
- Marks: `add_marks` (text, highlight, note, rectangle, ellipse, line, arrow, whiteout,
  Sign Here), `list_marks`, `remove_marks`, `list_stamps`, `place_stamp`

Edits show in the app and can be undone; **every save asks you in the app first**; only PDFs
inside your home folder can be opened or saved, and existing files are never overwritten.
Page text, pictures, form values and mark text are sent only after you also turn on
**Let the assistant read page text and pictures**; otherwise the assistant gets file names,
page counts, sizes and settings. What it gets may go to its cloud model.

## Development

Requirements: Node 22+, pnpm 10+, Rust (stable), and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```bash
pnpm install
pnpm tauri dev      # run the app
pnpm test           # TypeScript tests (Vitest)
pnpm test:rust      # Rust tests
pnpm typecheck
```

Android (phones and tablets, Android 8.0+): see [docs/ANDROID.md](docs/ANDROID.md) for building,
testing in the emulator, signing and publishing (Google Play and APK).

### Layout

| Path | What |
|---|---|
| `src/engine/` | PDF engine: mupdf.js running in a Web Worker (`worker.ts`), its client and pure operations (`pdf-ops.ts`) |
| `src/commands/` | Undo/Redo history; every edit is a command |
| `src/i18n/` | Korean and English UI strings |
| `src/platform/` | Calls into the Rust side |
| `src-tauri/src/files.rs` | File dialogs and file I/O. The web side never sees raw paths, only ids |
| `scripts/poc/` | Risk experiments (e.g. Korean text replacement) |

## License

[AGPL-3.0-or-later](LICENSE). PDFiner is built on [MuPDF](https://mupdf.com/),
© Artifex Software, Inc., used under the AGPL through
[mupdf.js](https://github.com/ArtifexSoftware/mupdf.js). Every release is built from a
tagged version of this repository, so its complete source is always here.
Third-party licences: Help → Licenses in the app ([public/help/licenses.html](public/help/licenses.html);
full texts in [licenses-full.html](public/help/licenses-full.html)).

---

## 한국어

PDFiner은 macOS와 Windows에서 쓰는 **무료 오픈소스 PDF 편집기**입니다. 평판 스캐너로 양면 스캔한
문서를 정리하는 일을 가장 잘하도록 만들었습니다. 비뚤어진 페이지를 바로 세우고, 홀수·짝수 페이지
여백을 B5·A5 같은 정규 용지 크기로 잘라 냅니다.

### 할 수 있는 일

- 스캔 정리: 기울기 바로잡기, 종이 크기에 맞춰 자르기, 홀수·짝수 페이지 따로 맞추기
- 페이지: 합치기, 범위로 나누기, 돌리기, 지우기, 순서 바꾸기
- 덧붙이기: 글 상자, 형광펜, 도형, 화살표, 메모, 서명, 도장
- 양식 채우기, 기존 글자 고치기, 텍스트 인식(OCR)
- 그림(JPG, PNG, TIFF, HEIC, WebP)을 PDF로, 스캐너에서 바로 읽기
- 한국어·영어 화면

### 사용 설명서

모든 기능을 따라 하기 쉽게 정리했습니다: **[사용 설명서 (한국어)](docs/manual/ko.md)** · [User Guide (English)](docs/manual/en.md)

### 내려받기

- **맥**(macOS 11 이상): [Releases](https://github.com/ccumgol/pdfiner/releases)의 `.dmg`. Apple의 서명·공증을 받아 "확인되지 않은 개발자" 경고 없이 바로 열리므로 보안 설정에서 따로 허용할 필요가 없고, 새 버전이 나오면 앱이 알려 주고 스스로 업데이트합니다.
- **윈도우**(10·11): [Microsoft Store](https://apps.microsoft.com/detail/9NF4Q7HPPR1W). 업데이트는 Store가 합니다.

### 개인정보

모든 작업은 내 컴퓨터 안에서 합니다. PDF 내용은 어디에도 올리지 않습니다. 인터넷은 맥 앱의
새 버전 확인(설정에서 끌 수 있음)과, 직접 고른 Google 글꼴을 받을 때만 씁니다.
자세한 내용은 [PRIVACY.md](PRIVACY.md)를 보세요.

### AI 도우미 연결(MCP)

Claude Desktop, Claude Code, Cursor 같은 AI 앱이 이 컴퓨터의 PDFiner을 쓰게 할 수 있습니다.
**기본으로 꺼져 있고**, 앱의 **AI 연결…**에서 켭니다. 그 창에 AI 앱에 붙여 넣을 설정이 그대로 나옵니다.

- 연결은 컴퓨터 안(127.0.0.1)에서만 이루어집니다.
- 저장은 매번 앱에서 허락을 묻고, 기존 파일은 덮어쓰지 않습니다.
- 페이지 글자·그림·양식 값은 **'AI 도우미가 페이지 글자와 그림도 읽도록 허용'**을 따로 켰을 때만 보냅니다. AI 앱에 간 내용은 그 앱의 클라우드 모델로 갈 수 있습니다.

### 개발

Node 22 이상, pnpm 10 이상, Rust(stable), 운영체제별 [Tauri 준비물](https://tauri.app/start/prerequisites/)이 필요합니다.
명령은 위 [Development](#development)와 같습니다. 출시 방법은 [docs/RELEASING.md](docs/RELEASING.md)에 있습니다. 안드로이드판 빌드·배포는 [docs/ANDROID.md](docs/ANDROID.md)를 보세요.

### 라이선스

[AGPL-3.0-or-later](LICENSE). PDF 엔진으로 [MuPDF](https://mupdf.com/)(© Artifex Software, Inc.)를
AGPL 조건으로, [mupdf.js](https://github.com/ArtifexSoftware/mupdf.js)를 통해 씁니다.
모든 출시본은 이 저장소의 태그에서 만들어지므로 전체 소스가 늘 여기에 있습니다.
함께 쓰는 다른 소프트웨어의 라이선스: 앱의 도움말 → 라이선스([전문](public/help/licenses-full.html)).
