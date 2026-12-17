# 배포 안내 (M8)

PDFiner은 무료 AGPL 앱으로 배포합니다.
- **맥**: Developer ID로 서명하고 Apple 공증을 받은 `.dmg`를 GitHub Releases에서 내려받게 합니다. 새 버전은 앱이 스스로 받아 설치합니다(Tauri updater).
- **윈도우**: Microsoft Store(MSIX). Store가 서명하고 업데이트도 맡습니다.

두 워크플로가 있습니다.

| 파일 | 언제 | 하는 일 |
|---|---|---|
| `.github/workflows/ci.yml` | `main`에 올릴 때마다 | 시험(맥·윈도우·리눅스 E2E), 서명하지 않은 설치 파일 |
| `.github/workflows/release.yml` | `v1.0.0` 같은 태그를 올릴 때 | 맥 앱 서명·공증, `.dmg`도 공증·staple(`scripts/notarize-dmg.sh`), 업데이트 파일·`latest.json`을 **초안(draft) 릴리스**로 올림. 윈도우 Store 패키지(`.msixbundle`) 만들기 |
| `.github/workflows/notarize-dmg.yml` | 손으로(Actions → Notarize release dmg) | 이미 나간 릴리스의 `.dmg`만 공증받아 바꿔 올림(v1.0.0처럼 예전 방식으로 만든 릴리스용) |
| 〃 (손으로 실행) | Actions → Release → Run workflow | 윈도우 Store 패키지만 시험으로 만들기 |

비밀값(인증서, 암호, 키)은 코드나 이 문서에 적지 말고 **GitHub Secrets에만** 넣습니다.

---

## 처음 한 번: 준비 (사용자가 할 일)

### 1. 업데이트 서명 키 만들기

프로젝트 폴더의 터미널에서:

```bash
pnpm tauri signer generate -w ~/.tauri/pdfiner-updater.key
```

- 암호를 정해 두 번 입력합니다.
- `~/.tauri/pdfiner-updater.key`(비밀 키)와 그 암호를 **비밀번호 관리자 같은 안전한 곳에 백업**합니다. 잃어버리면 이미 설치한 사람들에게 업데이트를 보낼 수 없습니다.
- `~/.tauri/pdfiner-updater.key.pub`(공개 키)의 내용을 `src-tauri/tauri.conf.json`의 `plugins.updater.pubkey`에 넣습니다(`REPLACE_WITH_UPDATER_PUBLIC_KEY` 자리). 공개 키는 비밀이 아니므로 저장소에 올라가도 됩니다. Claude에게 "공개 키 넣어 줘"라고 해도 됩니다.

### 2. Developer ID 인증서 만들기

1. Xcode → Settings → Accounts → 내 Apple ID → **Manage Certificates…** → 왼쪽 아래 `+` → **Developer ID Application**.
   (또는 developer.apple.com → Certificates에서 만들고 내려받아 두 번 눌러 키체인에 넣기)
2. **키체인 접근** 앱 → 로그인 → 내 인증서에서 `Developer ID Application: 이름 (TEAMID)`를 오른쪽 클릭 → **내보내기…** → `.p12`로 저장, 내보내기 암호를 정합니다.
3. 터미널에서 base64로 바꿔 클립보드에 복사합니다:

   ```bash
   base64 -i ~/Desktop/DeveloperID.p12 | pbcopy
   ```

### 3. 공증용 앱 전용 암호와 팀 ID

- account.apple.com → 로그인 및 보안 → **앱 전용 암호** → 새로 만들기(이름 예: `PDFiner notarize`).
- 팀 ID: developer.apple.com → Account → Membership details의 **Team ID**(영문·숫자 10자).

### 4. GitHub Secrets에 넣기

더 쉬운 방법: 터미널에서 `bash scripts/set-mac-secrets.sh ~/Desktop/DeveloperID.p12`를 실행하면 아래 값을 차례로 물어보고(입력 글자는 화면에 안 보임) 바로 넣습니다.

직접 넣으려면 github.com/ccumgol/pdfiner → Settings → Secrets and variables → Actions → **New repository secret**으로 하나씩 넣습니다.

| 이름 | 값 |
|---|---|
| `APPLE_CERTIFICATE` | 2-3에서 복사한 base64 글자 |
| `APPLE_CERTIFICATE_PASSWORD` | `.p12` 내보내기 암호 |
| `APPLE_SIGNING_IDENTITY` | `Developer ID Application: 이름 (TEAMID)` (키체인에 보이는 그대로) |
| `APPLE_ID` | Apple 계정 이메일 |
| `APPLE_PASSWORD` | 3의 앱 전용 암호 |
| `APPLE_TEAM_ID` | 팀 ID |
| `TAURI_SIGNING_PRIVATE_KEY` | `~/.tauri/pdfiner-updater.key` 파일 **내용 전체** (`cat ~/.tauri/pdfiner-updater.key \| pbcopy`) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 1에서 정한 암호 |

다 넣고 나면 `.p12` 파일은 지워도 됩니다(키체인에 인증서가 남아 있음).

---

## 출시할 때마다

1. **버전 올리기**: 세 곳의 `version`을 같은 값으로 바꿉니다(예: `1.0.0`).
   - `package.json`
   - `src-tauri/tauri.conf.json`
   - `src-tauri/Cargo.toml`
   - npm 패키지나 Rust 크레이트가 바뀌었으면 `node scripts/licenses.mjs`로 앱에 넣는 라이선스 전문(`public/help/licenses-full.html`)도 새로 만듭니다.
   - `src/model/whats-new.ts`의 맨 위에 이번 버전의 소식을 한국어와 영어로 적습니다(업데이트한 뒤 처음 열면 앱이 보여 줍니다). 빠뜨리면 `pnpm test`가 실패합니다.
2. 커밋하고 올린 뒤, 같은 이름의 태그를 올립니다:

   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   ```

3. GitHub → Actions에서 **Release**가 끝날 때까지 기다립니다(서명·공증 포함 20~40분).
   - 태그와 앱 버전이 다르거나 공개 키가 비어 있으면 처음에 멈추고 이유를 알려 줍니다.
4. GitHub → Releases에 생긴 **초안**을 엽니다.
   - 변경 내용(릴리스 노트)을 적습니다. GitHub 릴리스 페이지에 보이는 글입니다.
   - **앱의 업데이트 창은 이 글이 아니라 `latest.json`의 `notes`를 보여 줍니다**(꾸밈 없는 글자 그대로). 초안의 `latest.json`을 받아 `notes`를 `**`·링크 없는 같은 내용으로 바꾼 뒤 `gh release upload v1.1.0 latest.json --clobber`로 다시 올립니다. 업데이트 서명은 앱 파일에만 걸려 있어 `notes`를 바꿔도 괜찮습니다.
   - `.dmg`를 받아 직접 설치해 열어 봅니다(경고 없이 열리면 서명·공증 성공).
5. **Publish release**를 누릅니다. 이때부터 설치된 앱들이 새 버전을 알아챕니다(하루 한 번 확인, 설정 → 새 버전 확인 → 지금 확인으로 바로 확인).

> 공개 저장소이므로 Actions 사용 시간은 무료입니다.

## 윈도우: Microsoft Store

### 처음 한 번 (사용자가 할 일)

1. **이름 예약**: partner.microsoft.com → Apps and games → **New product → MSIX or PWA app** → 이름 `PDFiner` 예약.
2. **패키지 ID 옮기기**: 그 앱 → Product management → **Product identity**에 보이는 세 값을 GitHub에 넣습니다. 비밀이 아니므로 Secrets가 아니라 **Variables** 탭에 넣습니다(Settings → Secrets and variables → Actions → **Variables** → New repository variable).

   | GitHub 변수 이름 | Partner Center 항목 | 예 |
   |---|---|---|
   | `MSSTORE_IDENTITY_NAME` | Package/Identity/Name | `12345Name.PDFiner` |
   | `MSSTORE_PUBLISHER` | Package/Identity/Publisher | `CN=ABCD1234-...` |
   | `MSSTORE_PUBLISHER_DISPLAY_NAME` | Package/Properties/PublisherDisplayName | 게시자 표시 이름 |

3. **스크린샷**: `design/store/ko/`, `design/store/en/`에 1920×1080 PNG 4장씩 있습니다(기울기·크롭, 합치기, 주석, 나누기). 화면이 바뀌면 개발 서버를 켠 채 다시 찍습니다:

   ```bash
   pnpm exec playwright test -c scripts/store-shots
   ```

### 올릴 때마다

1. 위 "출시할 때마다"처럼 버전을 올리고 태그를 올립니다. (윈도우만 먼저 올리려면 Actions → **Release** → **Run workflow**로도 됩니다. 이때 변수가 비어 있으면 시험용 값으로 만들어져 올릴 수 없습니다.)
2. 실행이 끝나면 그 실행 화면 아래 **Artifacts**의 `pdfiner-msstore`를 내려받아 압축을 풀면 `PDFiner_1.0.0.0.msixbundle`이 나옵니다.
3. Partner Center → PDFiner → **Start submission** →
   - **Pricing and availability**: 무료, 모든 시장(또는 원하는 나라)
   - **Properties**: 범주·개인정보 처리방침 URL 등 → [STORE-LISTING.md](STORE-LISTING.md)
   - **Age ratings**: 설문 답 → STORE-LISTING.md
   - **Packages**: `.msixbundle` 끌어 놓기
   - **Store listings**: 한국어·영어 설명·스크린샷 → STORE-LISTING.md
   - **Submission options → Notes for certification**에 STORE-LISTING.md의 runFullTrust 사유·참고 사항 붙여 넣기
4. **Submit to the Store**. 인증은 보통 1~3일 걸리고 결과는 이메일로 옵니다.

> Store 버전은 올릴 때마다 커져야 합니다(1.0.0 → 1.0.1). 네 번째 자리는 Store가 쓰므로 늘 0입니다.
