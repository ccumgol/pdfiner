//! Text recognition with Windows.Media.Ocr. Korean needs the Korean
//! language pack; without it the user's own languages are used and the web
//! side tells the user how to add Korean.

use windows::Globalization::Language;
use windows::Graphics::Imaging::{BitmapDecoder, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::{OcrEngine, OcrLine as WinLine};
use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};
use windows::core::HSTRING;

use super::{OcrLine, OcrResult, clean_line};

const KOREAN: &str = "ko";

fn text(e: windows::core::Error) -> String {
    format!("text recognition failed: {}", e.message())
}

fn decode(png: &[u8]) -> windows::core::Result<SoftwareBitmap> {
    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream)?;
    writer.WriteBytes(png)?;
    writer.StoreAsync()?.join()?;
    writer.FlushAsync()?.join()?;
    writer.DetachStream()?;
    stream.Seek(0)?;
    let decoder = BitmapDecoder::CreateAsync(&stream)?.join()?;
    let bitmap = decoder.GetSoftwareBitmapAsync()?.join()?;
    SoftwareBitmap::Convert(&bitmap, BitmapPixelFormat::Bgra8)
}

/// The Korean engine when the language pack is there, else the user's languages.
fn engine() -> Result<(OcrEngine, bool), String> {
    let korean = Language::CreateLanguage(&HSTRING::from(KOREAN)).map_err(text)?;
    if OcrEngine::IsLanguageSupported(&korean).unwrap_or(false)
        && let Ok(engine) = OcrEngine::TryCreateFromLanguage(&korean)
    {
        return Ok((engine, false));
    }
    let engine = OcrEngine::TryCreateFromUserProfileLanguages()
        .map_err(|_| "no text recognition language is installed in Windows".to_string())?;
    Ok((engine, true))
}

fn line_of(line: &WinLine, width: f64, height: f64) -> windows::core::Result<Option<OcrLine>> {
    let (mut x0, mut y0, mut x1, mut y1) = (f64::MAX, f64::MAX, f64::MIN, f64::MIN);
    for word in line.Words()? {
        let r = word.BoundingRect()?;
        x0 = x0.min(f64::from(r.X));
        y0 = y0.min(f64::from(r.Y));
        x1 = x1.max(f64::from(r.X + r.Width));
        y1 = y1.max(f64::from(r.Y + r.Height));
    }
    if x1 <= x0 || y1 <= y0 {
        return Ok(None);
    }
    let text = line.Text()?.to_string_lossy();
    Ok(clean_line(&text, x0 / width, y0 / height, (x1 - x0) / width, (y1 - y0) / height))
}

pub fn recognize(png: &[u8]) -> Result<OcrResult, String> {
    let (engine, missing_korean) = engine()?;
    let bitmap = decode(png).map_err(text)?;
    let width = f64::from(bitmap.PixelWidth().map_err(text)?);
    let height = f64::from(bitmap.PixelHeight().map_err(text)?);
    let max = f64::from(OcrEngine::MaxImageDimension().map_err(text)?);
    if width > max || height > max {
        return Err("the page picture is too large for text recognition".into());
    }
    let found = engine.RecognizeAsync(&bitmap).and_then(|op| op.join()).map_err(text)?;
    let mut lines = Vec::new();
    for line in found.Lines().map_err(text)? {
        if let Some(l) = line_of(&line, width, height).map_err(text)? {
            lines.push(l);
        }
    }
    Ok(OcrResult { lines, missing_korean })
}
