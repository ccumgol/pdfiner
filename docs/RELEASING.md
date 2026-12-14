# 배포 안내 (M8)

PDFiner은 무료 AGPL 앱으로 배포합니다.
- **맥**: Developer ID로 서명하고 Apple 공증을 받은 `.dmg`를 GitHub Releases에서 내려받게 합니다. 새 버전은 앱이 스스로 받아 설치합니다(Tauri updater).
- **윈도우**: Microsoft Store(MSIX). 업데이트는 Store가 합니다. (MSIX 만들기는 다음 단계에서 붙입니다.)

두 워크플로가 있습니다.

| 파일 | 언제 | 하는 일 |
|---|---|---|
| `.github/workflows/ci.yml` | `main`에 올릴 때마다 | 시험(맥·윈도우·리눅스 E2E), 서명하지 않은 설치 파일 |
| `.github/workflows/release.yml` | `v1.0.0` 같은 태그를 올릴 때 | 맥 앱 서명·공증, 업데이트 파일·`latest.json`을 **초안(draft) 릴리스**로 올림 |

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

github.com/ccumgol/pdfiner → Settings → Secrets and variables → Actions → **New repository secret**으로 하나씩 넣습니다.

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
2. 커밋하고 올린 뒤, 같은 이름의 태그를 올립니다:

   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   ```

3. GitHub → Actions에서 **Release**가 끝날 때까지 기다립니다(서명·공증 포함 20~40분).
   - 태그와 앱 버전이 다르거나 공개 키가 비어 있으면 처음에 멈추고 이유를 알려 줍니다.
4. GitHub → Releases에 생긴 **초안**을 엽니다.
   - 변경 내용(릴리스 노트)을 적습니다. 이 글이 앱의 업데이트 창에 그대로 보입니다.
   - `.dmg`를 받아 직접 설치해 열어 봅니다(경고 없이 열리면 서명·공증 성공).
5. **Publish release**를 누릅니다. 이때부터 설치된 앱들이 새 버전을 알아챕니다(하루 한 번 확인, 설정 → 새 버전 확인 → 지금 확인으로 바로 확인).

> 공개 저장소이므로 Actions 사용 시간은 무료입니다.

## 윈도우 Store (다음 단계)

Microsoft Store에 MSIX로 올리는 단계는 아직 붙이지 않았습니다. Store가 무료로 서명하고 업데이트도 맡습니다. Partner Center 개발자 계정은 이미 있습니다.
