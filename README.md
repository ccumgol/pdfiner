# PDFiner

A free, open-source PDF editor for macOS and Windows. Its main job is cleaning up
flatbed scans: straighten tilted pages, then crop odd and even pages to a real paper
size (B5, A5, …). It also merges, splits, annotates, fills forms and edits text.

무료 오픈소스 PDF 편집기(macOS·Windows)입니다. 평판 스캐너로 양면 스캔한 문서의 기울기를
바로잡고, 홀수·짝수 페이지 여백을 정규 용지 크기로 잘라내는 일을 가장 잘하도록 만듭니다.

> Status: early development (milestone M0). See [ROADMAP.md](ROADMAP.md).

## Privacy

All processing happens on your computer. PDF content is never uploaded. The only
network use is checking for updates (can be turned off) and downloading fonts when you
ask for them.

## AI assistant (MCP)

PDFiner can let an AI assistant such as Claude Desktop or Claude Code use it through
the [Model Context Protocol](https://modelcontextprotocol.io). It is **off by default**:
turn it on with **AI assistant… → Allow an AI assistant to use PDFiner**. The same dialog
shows the exact settings to copy.

- Claude Desktop: add to `claude_desktop_config.json` (Settings → Developer → Edit Config)

  ```json
  { "mcpServers": { "pdfiner": { "command": "/Applications/PDFiner.app/Contents/MacOS/pdfiner", "args": ["--mcp"] } } }
  ```

- Claude Code: `claude mcp add pdfiner -- "/Applications/PDFiner.app/Contents/MacOS/pdfiner" --mcp`

The assistant starts `PDFiner --mcp`, which talks to the running app over 127.0.0.1 with a
random token (stored in the app's data folder, readable only by you). Tools: `get_status`,
`open_pdf`, `rotate_pages`, `delete_pages`, `move_pages`, `deskew_pages`, `crop_to_content`,
`crop_pages`, `undo`, `save_pdf`. Edits show in the app and can be undone; **every save asks
you in the app first**; only PDFs inside your home folder can be opened or saved, and
existing files are never overwritten. The assistant gets file names, page counts, sizes and
settings, never page text or pictures — but what it gets may go to its cloud model.

AI 도우미 연결은 기본으로 꺼져 있고, 앱의 'AI 연결…'에서 켭니다. 저장은 매번 앱에서 허락을 묻고,
페이지의 글자·그림은 보내지 않습니다.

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

[AGPL-3.0-or-later](LICENSE). PDFiner uses [MuPDF](https://mupdf.com/) (AGPL) through
[mupdf.js](https://github.com/ArtifexSoftware/mupdf.js).
