---
project: pdfiner
preset: soft-3d-light
preset_version: 1
seed: 1984074337
platforms: [macos, windows]
---

# 아이콘 brief — PDFiner

## 앱 한 줄 설명
맥·윈도우용 PDF 편집기. 스캔한 문서를 곧게 펴고(기울기 보정), 용지 크기로 자르고(크롭), 페이지를 나누고 합친다. 스캐너에서 바로 받을 수 있다.

## 핵심 상징 (4가지 방향)
1. 곧게 편 문서: a white paper document page with a red PDF corner tab, slightly tilted, with a straight blue alignment ruler beside it
   - 보조: , a small circular rotation arrow
2. 자르는 틀: a white paper document page with a red PDF corner tab
   - 보조: , blue crop marks frame corners overlapping the page
3. 스캔에서 문서로: a compact flatbed scanner lid slightly open
   - 보조: , a clean white paper page with a red PDF tab sliding out of it
4. 겹친 페이지 정리: a neat stack of three white paper pages fanned slightly
   - 보조: , a red PDF tab on the top page and a blue checkmark badge
- 강조색: PDF 빨강(red) + 정리의 파랑(cobalt blue)

## 피할 것
- Adobe Acrobat의 빨간 삼각 리본 모양, 글자 "PDF"(작은 크기에서 뭉개짐)

## 기존 아이콘의 문제
- Tauri 기본 아이콘을 그대로 쓰는 중 (처음 만드는 경우)

## 진행 기록
- 2026-12-07 방향 4가지 × 1장씩 후보 생성
- 2026-12-07 1차 4장: 모두 "PDF"/"PD" 글자가 깨져 들어감 → 문구에서 PDF를 빼고 "no text" 추가
- 2026-12-07 2차 4장: 1b 곧게 펴기(s1002656043), 2b 자르는 틀(s945256660), 3b 스캔(s1688339259, 스캐너가 안 보이고 글자 조각 → 실패), 4b 페이지 정리(s1589792066, 가장 깔끔). 선택 대기
- 2026-12-07 사용자: 원래 #2(빨간 PDF 라벨 + 크롭 모서리) 바탕으로 수정 원함, 흔한 PDF 아이콘과 비슷할까 걱정 → 크롭 모서리를 차별점으로
- 2026-12-07 3차 4장: 2c 정리판(s1984074337), 2d 기울기(s1984074337, 기운 문서 + 반듯한 크롭 틀, 가장 차별적), 2e 잘라내기(s136011069, "PK" 글자 섞여 실패), 2f 반짝임(s368625854). 선택 대기
