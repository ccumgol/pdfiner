//! Google Fonts (M7-6): the list of families and their font files, fetched
//! only when the user opens the font search or picks a font. Both are kept
//! in the app's data folder, so a font is downloaded once and works offline
//! afterwards. Fonts come from fonts.gstatic.com (OFL / Apache licences).
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime};

use serde::Serialize;
use tauri::{AppHandle, Manager};

const METADATA_URL: &str = "https://fonts.google.com/metadata/fonts";
const CSS_URL: &str = "https://fonts.googleapis.com/css2";
const FONT_HOST: &str = "https://fonts.gstatic.com/";
const LIST_FILE: &str = "google-fonts.json";
const FONT_DIR: &str = "fonts";
/** The list is fetched again after a week; an older copy is still used when offline. */
const LIST_MAX_AGE: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const TIMEOUT: Duration = Duration::from_secs(60);
const MAX_LIST_BYTES: usize = 20 * 1024 * 1024;
const MAX_FONT_BYTES: usize = 40 * 1024 * 1024;
const MAX_FAMILY_CHARS: usize = 80;
const REGULAR_WEIGHT: &str = "400";

/// One family as the font search shows it.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FontEntry {
    family: String,
    category: String,
    /// Has Korean letters.
    korean: bool,
    /// 1 is the most used family.
    popularity: u64,
}

fn client() -> Result<reqwest::Client, String> {
    static PROVIDER: OnceLock<()> = OnceLock::new();
    PROVIDER.get_or_init(|| {
        // ring builds on every target we ship (aws-lc-rs needs extra tools on Windows ARM64);
        // it lacks post-quantum key exchange, which font downloads do not need.
        // Another part of the app may have installed a provider already; either is fine.
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
    });
    reqwest::Client::builder()
        .tls_backend_rustls()
        .timeout(TIMEOUT)
        .user_agent(concat!("PDFiner/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| format!("could not start the download: {e}"))
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| format!("no data folder: {e}"))
}

async fn fetch(url: &str, limit: usize) -> Result<Vec<u8>, String> {
    let res = client()?.get(url).send().await.map_err(|e| format!("could not reach Google Fonts: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("Google Fonts answered {}", res.status()));
    }
    let bytes = res.bytes().await.map_err(|e| format!("the download stopped: {e}"))?;
    if bytes.len() > limit {
        return Err("the download was larger than expected".into());
    }
    Ok(bytes.to_vec())
}

fn is_fresh(path: &Path) -> bool {
    let age = std::fs::metadata(path).and_then(|m| m.modified()).ok().and_then(|t| SystemTime::now().duration_since(t).ok());
    matches!(age, Some(a) if a < LIST_MAX_AGE)
}

/// Families from the metadata JSON (Google may put a `)]}'` guard line first).
fn parse_list(raw: &[u8]) -> Result<Vec<FontEntry>, String> {
    let text = String::from_utf8_lossy(raw);
    let json = text.trim_start_matches(")]}'").trim_start();
    let value: serde_json::Value = serde_json::from_str(json).map_err(|e| format!("the font list is unreadable: {e}"))?;
    let list = value.get("familyMetadataList").and_then(|l| l.as_array()).ok_or("the font list has no families")?;
    let mut out: Vec<FontEntry> = list.iter().filter_map(entry).collect();
    out.sort_by_key(|e| e.popularity);
    Ok(out)
}

fn entry(v: &serde_json::Value) -> Option<FontEntry> {
    let family = v.get("family")?.as_str()?.to_string();
    let has = |key: &str| v.get("fonts").and_then(|f| f.get(key)).is_some();
    if !has(REGULAR_WEIGHT) || !valid_family(&family) {
        return None;
    }
    let subsets = v.get("subsets").and_then(|s| s.as_array());
    let korean = subsets.is_some_and(|s| s.iter().any(|x| x.as_str() == Some("korean")));
    Some(FontEntry {
        category: v.get("category").and_then(|c| c.as_str()).unwrap_or("").to_string(),
        popularity: v.get("popularity").and_then(|p| p.as_u64()).unwrap_or(u64::MAX),
        korean,
        family,
    })
}

/// Family names are letters, digits, spaces and a few marks; anything else is refused.
fn valid_family(family: &str) -> bool {
    !family.is_empty()
        && family.chars().count() <= MAX_FAMILY_CHARS
        && family.chars().all(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_' | '.'))
}

/// The font search list: from the data folder when fresh, else downloaded.
#[tauri::command]
pub async fn google_fonts_list(app: AppHandle) -> Result<Vec<FontEntry>, String> {
    let path = data_dir(&app)?.join(LIST_FILE);
    let cached = || std::fs::read(&path).ok().and_then(|raw| parse_list(&raw).ok());
    if let Some(list) = is_fresh(&path).then(cached).flatten() {
        return Ok(list);
    }
    match fetch(METADATA_URL, MAX_LIST_BYTES).await {
        Ok(raw) => {
            let list = parse_list(&raw)?;
            write_file(&path, &raw)?;
            Ok(list)
        }
        // Offline: an old list is better than none.
        Err(err) => cached().ok_or(err),
    }
}

fn write_file(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("could not make the font folder: {e}"))?;
    }
    let part = path.with_extension("part");
    std::fs::write(&part, bytes).and_then(|_| std::fs::rename(&part, path)).map_err(|e| format!("could not keep the download: {e}"))
}

/// The address of the regular font file in Google's CSS (TrueType for a plain client).
fn font_url(css: &str) -> Option<String> {
    let start = css.find("url(")? + 4;
    let end = start + css[start..].find(')')?;
    let url = css[start..end].trim_matches(|c| c == '"' || c == '\'');
    url.starts_with(FONT_HOST).then(|| url.to_string())
}

fn is_font_file(bytes: &[u8]) -> bool {
    matches!(bytes.get(..4), Some([0, 1, 0, 0]) | Some(b"OTTO") | Some(b"true"))
}

fn file_name(family: &str) -> String {
    format!("{}.ttf", family.replace(' ', "_"))
}

/// The regular font file of `family`, downloaded the first time.
#[tauri::command]
pub async fn google_font_file(app: AppHandle, family: String) -> Result<tauri::ipc::Response, String> {
    if !valid_family(&family) {
        return Err("that is not a font family name".into());
    }
    let path = data_dir(&app)?.join(FONT_DIR).join(file_name(&family));
    if let Some(bytes) = std::fs::read(&path).ok().filter(|b| is_font_file(b)) {
        return Ok(tauri::ipc::Response::new(bytes));
    }
    let query = format!("{CSS_URL}?family={}:wght@{REGULAR_WEIGHT}", family.replace(' ', "+"));
    let css = String::from_utf8_lossy(&fetch(&query, MAX_LIST_BYTES).await?).into_owned();
    let url = font_url(&css).ok_or("Google Fonts did not offer a font file")?;
    let bytes = fetch(&url, MAX_FONT_BYTES).await?;
    if !is_font_file(&bytes) {
        return Err("the downloaded file is not a font".into());
    }
    write_file(&path, &bytes)?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_families_with_a_regular_weight_most_used_first() {
        let raw = br#")]}'
{"familyMetadataList":[
 {"family":"Roboto","category":"Sans Serif","subsets":["latin"],"popularity":2,"fonts":{"400":{},"700":{}}},
 {"family":"Noto Sans KR","category":"Sans Serif","subsets":["korean","latin"],"popularity":1,"fonts":{"400":{}}},
 {"family":"Thin Only","category":"Display","subsets":["latin"],"popularity":3,"fonts":{"100":{}}}
]}"#;
        let list = parse_list(raw).unwrap();
        assert_eq!(list.iter().map(|e| e.family.as_str()).collect::<Vec<_>>(), ["Noto Sans KR", "Roboto"]);
        assert!(list[0].korean && !list[1].korean);
    }

    #[test]
    fn takes_only_font_files_from_google() {
        let css = "@font-face { src: url(https://fonts.gstatic.com/s/x/v1/a.ttf) format('truetype'); }";
        assert_eq!(font_url(css).as_deref(), Some("https://fonts.gstatic.com/s/x/v1/a.ttf"));
        assert_eq!(font_url("src: url(https://evil.example/a.ttf)"), None);
    }

    #[test]
    fn refuses_odd_family_names() {
        assert!(valid_family("Noto Sans KR") && valid_family("Nanum Pen Script"));
        assert!(!valid_family("../x") && !valid_family("a&b=c") && !valid_family(""));
        assert_eq!(file_name("Noto Sans KR"), "Noto_Sans_KR.ttf");
    }

    /// Reaches Google over the network: `cargo test -- --ignored google`.
    #[test]
    #[ignore]
    fn downloads_the_list_and_a_font_over_https() {
        tauri::async_runtime::block_on(async {
            let list = parse_list(&fetch(METADATA_URL, MAX_LIST_BYTES).await.unwrap()).unwrap();
            assert!(list.iter().any(|e| e.family == "Noto Sans KR" && e.korean));
            let css = fetch(&format!("{CSS_URL}?family=Nanum+Pen+Script:wght@400"), MAX_LIST_BYTES).await.unwrap();
            let font = fetch(&font_url(&String::from_utf8_lossy(&css)).unwrap(), MAX_FONT_BYTES).await.unwrap();
            assert!(is_font_file(&font));
        });
    }
}
