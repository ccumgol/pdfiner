# PDF Toolbox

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

[AGPL-3.0-or-later](LICENSE). PDF Toolbox uses [MuPDF](https://mupdf.com/) (AGPL) through
[mupdf.js](https://github.com/ArtifexSoftware/mupdf.js).
