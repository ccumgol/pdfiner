# STATUS — ScanTrim (PDF 에디터)
> 마지막 갱신: 2026-12-07 · M0 기반 다지기 진행 중 (9개 중 5개 완료, 4개 진행 중). 앱 뼈대 실행 확인, 커밋 전

## 진행 중
- M0-2 mupdf.js 워커: 브라우저(Chromium)에서 열기·렌더·저장 확인. macOS 앱(WKWebView)에서 실제 PDF 열기는 사용자 확인 대기
- M0-4 파일 열기·저장: Rust 코드와 단위 테스트 완료, 실제 대화상자로 열기·저장은 사용자 확인 대기
- M0-7 테스트: Vitest 22개 + Rust 3개 통과. E2E는 미구성 (tauri-driver가 macOS를 지원하지 않아 방식 결정 필요)
- M0-8 CI: .github/workflows/ci.yml 작성, GitHub 원격 저장소가 없어 아직 실행 안 됨

## 남은 일 · 보류
- [ ] 첫 커밋과 GitHub 저장소 만들기 — 사용자 요청 대기 (12-07부터)
- [ ] E2E 방식 결정 (윈도우 tauri-driver + 맥은 수동/스크린샷) — M0-7 (12-07부터)
- [ ] 공식 상표 조회 (ScanTrim) — M8-1
- [ ] 윈도우 Store와 AGPL 충돌 확인 — M8-4

## 이슈
- mupdf가 top-level await로 로드되어, 워커 준비 전 보낸 메시지가 사라졌음 → 워커 "ready" 신호로 해결 (12-07)
- 대체 글꼴로 넣은 텍스트는 원본과 모양이 다를 수 있음 (설계상 허용, Q10)

## 최근 완료
- 12-07 M0-3 한글 텍스트 교체 PoC 성공 (scripts/poc/text-replace.mjs: 줄 삭제 + 원본에 없던 글자 포함 새 줄, 다른 줄 유지)
- 12-07 M0-1·5·6·9: Tauri 2 + React + TS 뼈대, Undo/Redo, 한/영 다국어, AGPL LICENSE·README
- 12-07 설계 Q1~Q30 확정, ROADMAP.md·대시보드 작성
