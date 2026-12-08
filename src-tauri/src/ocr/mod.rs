//! Text recognition (M10-7) with the system's own engine: Vision on macOS,
//! Windows.Media.Ocr on Windows. The web side sends one page picture (PNG)
//! and gets the text lines back with where they are on the picture; it
//! writes them into the PDF as invisible text.

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};

#[cfg(target_os = "macos")]
#[path = "mac.rs"]
mod platform;
#[cfg(target_os = "windows")]
#[path = "win.rs"]
mod platform;
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
mod platform {
    pub fn recognize(_png: &[u8]) -> Result<super::OcrResult, String> {
        Err("text recognition is not available on this system".into())
    }
}

const PNG_MAGIC: &[u8] = b"\x89PNG\r\n\x1a\n";

/// One recognized line. The box is a share of the picture (0..1), measured
/// from its top-left corner.
#[derive(Serialize, Debug, PartialEq)]
pub struct OcrLine {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct OcrResult {
    pub lines: Vec<OcrLine>,
    /// Korean could not be used (Windows without the Korean language pack).
    pub missing_korean: bool,
}

fn png_body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
    match request.body() {
        InvokeBody::Raw(bytes) if bytes.starts_with(PNG_MAGIC) => Ok(bytes),
        _ => Err("expected a PNG picture of the page".into()),
    }
}

/// Recognizes the text on one page picture (PNG in the body).
#[tauri::command]
pub async fn ocr_image(request: Request<'_>) -> Result<OcrResult, String> {
    let png = png_body(&request)?.to_vec();
    tauri::async_runtime::spawn_blocking(move || platform::recognize(&png))
        .await
        .map_err(|e| format!("text recognition stopped: {e}"))?
}

/// Lines with no text are dropped; boxes are kept inside the picture.
#[cfg_attr(not(any(target_os = "macos", target_os = "windows", test)), allow(dead_code))]
fn clean_line(text: &str, x: f64, y: f64, w: f64, h: f64) -> Option<OcrLine> {
    let text = text.trim();
    if text.is_empty() || !(w > 0.0 && h > 0.0) {
        return None;
    }
    let x0 = x.clamp(0.0, 1.0);
    let y0 = y.clamp(0.0, 1.0);
    Some(OcrLine {
        text: text.to_string(),
        x: x0,
        y: y0,
        w: (x + w).clamp(0.0, 1.0) - x0,
        h: (y + h).clamp(0.0, 1.0) - y0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drops_empty_lines() {
        assert_eq!(clean_line("  ", 0.1, 0.1, 0.2, 0.05), None);
        assert_eq!(clean_line("a", 0.1, 0.1, 0.0, 0.05), None);
    }

    #[test]
    fn keeps_boxes_inside_the_picture() {
        let line = clean_line(" 안녕 ", -0.1, 0.9, 0.5, 0.2).expect("a line");
        assert_eq!(line.text, "안녕");
        assert_eq!((line.x, line.y), (0.0, 0.9));
        assert!((line.w - 0.4).abs() < 1e-9 && (line.h - 0.1).abs() < 1e-9);
    }
}
