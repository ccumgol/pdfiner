# 안드로이드판 (빌드·시험·배포)

PDFiner 안드로이드판은 데스크톱판과 **같은 코드**(React 화면 + mupdf.js 엔진 + Rust)를 씁니다.
Tauri 2가 안드로이드 앱 껍데기(`src-tauri/gen/android`)를 만들고, 그 안의 WebView에서 화면이 돕니다.

- 앱 ID: `app.pdfiner.android` (Play에 한 번 올리면 바꿀 수 없음)
- 최소 버전: Android 8.0 (API 26), 폰·태블릿 모두
- 설정: `src-tauri/tauri.android.conf.json`이 `tauri.conf.json` 위에 덧씌워집니다

## 무엇이 다른가

| 기능 | 안드로이드 |
|---|---|
| 열기 | 시스템 문서 선택 창. 고른 파일은 앱 전용 폴더로 복사해 엽니다 |
| 다른 이름으로 저장 | 시스템 '저장 위치' 창. 앱 전용 폴더에 쓴 뒤 고른 곳으로 복사합니다 |
| 원본에 덮어쓰기 | 연 문서에 다시 씁니다(그 앱이 쓰기를 허락할 때. 예: Google Drive 읽기 전용 파일은 안 됨) |
| 나누기·그림으로 내보내기 | 폴더를 고르면 그 안에 파일을 만듭니다(이름이 겹치면 그 폴더가 이름을 바꿈) |
| 공유 | 툴바의 공유 버튼 → 편집한 PDF를 다른 앱(메일, 메신저, Drive)으로 보냅니다. 공유 창의 '인쇄'로 인쇄도 됩니다 |
| 빠진 것 | 인쇄, 여러 창, 끌어서 내보내기, AI 앱 연결(MCP), 기본 앱 지정, 자동 업데이트, 스캐너, 텍스트 인식(OCR), Google Fonts, 메뉴 막대 |

좁은 화면(폭 720px 이하)에서는 페이지 목록과 페이지 작업 패널이 화면 위에 겹쳐 뜨고, 툴바의
**페이지 작업** 버튼으로 엽니다. 터치 화면에서는 썸네일을 **길게 누른 뒤** 끌면 순서가 바뀝니다
(그냥 쓸면 스크롤).

코드에서 어디가 갈리는지:
- `src/platform/os.ts` — `isDesktopApp` / `isAndroidApp`. 데스크톱 전용 기능은 `isDesktopApp`을 봅니다
- `src-tauri/src/picker/` — 파일 고르기. `desktop.rs`(기존 대화상자)와 `android.rs`(아래 Kotlin 호출)
- `src-tauri/gen/android/app/src/main/java/app/pdfiner/android/FilesPlugin.kt` — 문서 선택·저장·공유
- `src-tauri/capabilities/desktop.json` — 업데이트 권한은 데스크톱에만
- `src/narrow.css` — 좁은 화면과 터치 화면
- `src-tauri/src/ipc_body.rs`, `src/platform/upload.ts` — 화면이 보낸 PDF 바이트 받기. 안드로이드는 바이트를 통째로 보내면 숫자 배열(JSON)로 바뀌어 큰 PDF에서 메모리가 모자라 앱이 꺼집니다. 그래서 768KB씩 base64로 나눠 미리 보내고(`upload_part`), 명령은 `x-upload-id` 헤더로 그 묶음을 가리킵니다
- `src-tauri/tauri.android.conf.json` — 앱 ID, 최소 버전, 그리고 파일 연결(`fileAssociations`)을 끈 설정

## 처음 한 번: 개발 도구

Android Studio(또는 command-line tools)로 다음을 설치합니다. 이 맥에는 이미 있습니다.

- Android SDK Platform 36 이상, Build-Tools, Platform-Tools, **NDK**
- Rust 안드로이드 대상: `rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`
- 에뮬레이터: `emulator` 패키지와 시스템 이미지(예: `system-images;android-35;google_apis;arm64-v8a`)

> 이 맥에는 Homebrew의 `rust`도 깔려 있어서 `cargo`가 그쪽을 먼저 찾습니다. Homebrew Rust에는
> 안드로이드용 표준 라이브러리가 없으니, 안드로이드 명령 앞에 `PATH=$HOME/.cargo/bin:$PATH`를 붙입니다.

가상 기기 만들기(한 번):

```bash
avdmanager create avd -n PDFiner_Phone -k "system-images;android-35;google_apis;arm64-v8a" -d pixel_9
```

```bash
avdmanager create avd -n PDFiner_Tablet -k "system-images;android-35;google_apis;arm64-v8a" -d pixel_tablet
```

## 개발하며 돌려 보기

에뮬레이터를 켜고(`emulator -avd PDFiner_Phone`), 프로젝트 폴더에서:

```bash
PATH=$HOME/.cargo/bin:$PATH pnpm tauri android dev
```

화면 코드를 고치면 바로 반영됩니다. WebView 콘솔은 크롬에서 `chrome://inspect`로 봅니다.

시험용 APK만 만들어 설치하려면:

```bash
PATH=$HOME/.cargo/bin:$PATH pnpm tauri android build --debug --apk --target aarch64
```

```bash
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

## 출시용 서명 키 (처음 한 번, 사용자가 할 일)

APK·AAB는 **같은 키로 계속 서명**해야 업데이트가 됩니다. 키를 잃어버리면 직접 배포한 APK는 더 이상
업데이트할 수 없습니다(Play는 'Play 앱 서명'이 실제 키를 맡으므로 업로드 키만 다시 만들 수 있음).

1. 키 만들기(암호를 두 번 묻습니다):

   ```bash
   keytool -genkey -v -keystore ~/.android-keys/pdfiner-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias pdfiner
   ```

2. `src-tauri/gen/android/keystore.properties` 파일을 만듭니다(저장소에 올라가지 않음):

   ```properties
   storeFile=/Users/<사용자>/.android-keys/pdfiner-upload.jks
   storePassword=<키 저장소 암호>
   keyAlias=pdfiner
   keyPassword=<키 암호>
   ```

3. `.jks` 파일과 암호를 비밀번호 관리자 같은 안전한 곳에 백업합니다.

`keystore.properties`가 없으면 출시 빌드는 서명되지 않은 채로 나옵니다(설치 불가).

## 출시 빌드

버전은 `tauri.conf.json`의 `version`을 따라갑니다(versionCode는 Tauri가 자동 계산).
`pdfiner-<버전>`처럼 맥·윈도우와 같은 번호를 씁니다.

```bash
PATH=$HOME/.cargo/bin:$PATH pnpm tauri android build --aab
```

```bash
PATH=$HOME/.cargo/bin:$PATH pnpm tauri android build --apk
```

결과물:
- Play용: `src-tauri/gen/android/app/build/outputs/bundle/universalRelease/app-universal-release.aab`
- 직접 배포용: `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`

> 이 맥의 'App Store Compliance Guard' 훅은 출시 빌드 명령을 검사합니다. 명령을 위처럼 **한 줄로만**
> 실행하면 안드로이드 전용으로 판단해 애플 규칙은 빼고 봅니다.

## 배포 1: Google Play

스토어에 붙여 넣을 글, 정책 설문 답, 그림 파일, 비공개 테스트(12명·14일) 순서는 [PLAY-LISTING.md](PLAY-LISTING.md)에 있습니다.

1. play.google.com/console에서 개발자 계정을 만듭니다(한 번 $25). 신원 확인이 끝나야 앱을 만들 수 있습니다.
2. **앱 만들기** → 이름 PDFiner, 무료. 패키지 이름은 첫 AAB를 올릴 때 `app.pdfiner.android`로 정해집니다.
3. 개인 계정이면 프로덕션 전에 **비공개 테스트에 테스터 12명 이상이 14일 연속** 참여해야 합니다.
4. 스토어 등록정보: 설명, 스크린샷(폰·7인치·10인치 태블릿), 아이콘 512px, 그래픽 이미지 1024×500.
5. 앱 콘텐츠: **개인정보처리방침 URL**(저장소의 `PRIVACY.md`를 홈페이지에 올린 주소), 데이터 보안
   (수집·공유 없음), 광고 없음, 대상 연령, 콘텐츠 등급 설문.
6. 테스트 트랙에 AAB를 올리고 검토를 받습니다. **Play 앱 서명**을 켜 두면 Google이 배포 키를 맡습니다.

주의: 앱 안 도움말의 후원 링크(Buy Me a Coffee)는 Play 결제 정책에 걸릴 수 있어 **맥에서만** 보입니다
(`src/components/HelpDialog.tsx`). 안드로이드에서 다시 보이게 하지 마세요.

## 배포 2: APK 직접 배포 (GitHub 릴리스)

1. 위 출시 빌드로 APK를 만들고 `PDFiner-<버전>.apk`로 이름을 바꿉니다.
2. GitHub 릴리스에 첨부하고, 릴리스 노트에 SHA-256을 적습니다:

   ```bash
   shasum -a 256 PDFiner-1.1.0.apk
   ```

3. 받는 사람은 휴대폰에서 APK를 열고 '이 출처의 앱 설치 허용'을 켜야 합니다.
4. Play판과 같은 키로 서명하지 않았다면(Play 앱 서명 사용 시) 두 판은 서로 덮어 설치되지 않습니다.
   한쪽을 지우고 설치해야 한다고 안내합니다.

APK판은 자동 업데이트가 없습니다. 새 버전은 릴리스에서 다시 받아 설치합니다.

## 앱 아이콘

홈 화면 아이콘은 `src-tauri/gen/android/app/src/main/res/`에 있습니다. 맥·윈도우 아이콘을 바꿀 때 함께
바꾸지 않으면 Tauri 기본 아이콘이 남습니다(1.1.1까지 그랬음).

- `mipmap-*/ic_launcher.png`, `ic_launcher_round.png`: 옛 방식 아이콘(48dp). 원본 `design/icon/final/master-tight.png`를 꽉 차게.
- `mipmap-*/ic_launcher_foreground.png` + `mipmap-anydpi-v26/*.xml`: 적응형 아이콘(108dp). 기기가 동그라미·둥근 사각형으로
  자르므로 그림은 가운데 54%에 두고, 배경색은 `values/colors.xml`의 `ic_launcher_background`(맥 아이콘 바탕과 같은 회청색).
- `pnpm tauri icon`은 맥·윈도우 아이콘까지 덮어쓰므로 안드로이드만 바꿀 때는 쓰지 않습니다.

## 알려진 한계 (다음 버전 후보)

- 앱 안의 인쇄 버튼(지금은 공유 창의 '인쇄'로 대신)
- 텍스트 인식(OCR), Google Fonts
- 휴대폰 화면에 맞춘 도움말

> 에뮬레이터 태블릿 화면에서 툴바 위에 옅은 회색 줄이 보일 수 있는데, 에뮬레이터 화면 합성 문제입니다
> (앱 화면을 WebView 안에서 찍으면 없음).
