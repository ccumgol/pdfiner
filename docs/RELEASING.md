# 배포 안내 (M8)

GitHub Actions(`.github/workflows/ci.yml`)가 `main`에 올릴 때마다 시험을 돌리고, 서명하지 않은 설치 파일을 만듭니다.

- 맥: Universal `.dmg`
- 윈도우: x64 `.exe`·`.msi`, ARM64 `.exe`

만든 파일은 해당 실행의 **Artifacts**에서 받을 수 있습니다.

> 비공개 저장소에서는 Actions 사용 시간이 무료 한도(월 2,000분)에서 빠집니다. macOS 실행기는 10배, Windows 실행기는 2배로 계산됩니다. 한 번 올릴 때 수십 분이 드니, 한도가 걱정되면 `build` 작업을 태그(`v*`)를 붙일 때만 돌리도록 바꾸세요.

## 1. 버전 올리기

다음 세 곳의 `version`을 같은 값으로 바꿉니다.

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

정보 창의 빌드 번호(커밋 수.커밋 id)는 자동으로 붙습니다.

## 2. 맥 서명·공증 (M8-2) — 사용자가 할 일

1. Apple Developer Program에 가입합니다(연 99달러).
2. **Developer ID Application** 인증서를 만들어 `.p12`로 내보냅니다.
3. GitHub 저장소 → Settings → Secrets and variables → Actions에 다음 값을 넣습니다.
   - `APPLE_CERTIFICATE`: `.p12` 파일을 base64로 바꾼 값
   - `APPLE_CERTIFICATE_PASSWORD`: `.p12` 암호
   - `APPLE_SIGNING_IDENTITY`: 예) `Developer ID Application: 이름 (TEAMID)`
   - `APPLE_ID`, `APPLE_PASSWORD`(앱 전용 암호), `APPLE_TEAM_ID`: 공증용
4. 그다음 맥 빌드 단계에 위 값을 `env`로 넘기도록 워크플로를 고칩니다. Claude에게 "맥 서명 단계 켜줘"라고 하면 됩니다.

비밀값은 코드나 이 문서에 적지 말고 GitHub Secrets에만 넣습니다.

## 3. 윈도우 배포 (M8-3) — 사용자가 할 일

- **GitHub 설치 파일**: 서명하지 않으면 SmartScreen 경고가 뜹니다. 코드 서명 인증서(또는 Azure Trusted Signing)를 마련하면 서명 단계를 붙입니다.
- **Microsoft Store**: Partner Center 개발자 계정(개인 약 19달러)이 필요합니다. AGPL과 Store 정책이 부딪히지 않는지(M8-4)도 먼저 확인합니다.

## 4. 자동 업데이트 (M8-5) — 보류

`tauri-plugin-updater`와 업데이트 서명 키가 필요합니다. 비공개 저장소의 릴리스는 일반 사용자가 받을 수 없으므로, 공개 배포 위치(공개 저장소의 릴리스나 웹 서버)를 먼저 정해야 합니다.
