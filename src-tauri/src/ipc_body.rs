//! Reads the bytes a page sent with a command. On desktop they arrive as a
//! raw body. On Android, Tauri sends them through `postMessage`, which turns
//! a `Uint8Array` into a JSON array of numbers: far too big for a large PDF
//! (the app ran out of memory). So the Android page sends big bytes ahead in
//! base64 parts (`upload_part`) and names the upload in an `x-upload-id` header.
use std::borrow::Cow;
use std::collections::BTreeMap;
use std::sync::Mutex;

use serde_json::Value;
use tauri::ipc::{InvokeBody, Request};

/// Unfinished uploads kept at most; older ones are dropped (a failed save).
const MAX_PENDING_UPLOADS: usize = 8;
/// The largest upload taken (a bigger PDF is not one this app makes).
const MAX_UPLOAD_BYTES: usize = 1 << 30;
const UPLOAD_HEADER: &str = "x-upload-id";

static UPLOADS: Mutex<Uploads> = Mutex::new(Uploads { next: 1, parts: BTreeMap::new() });

/// Bytes sent ahead of a command, by upload id.
#[derive(Debug)]
pub(crate) struct Uploads {
    next: u32,
    parts: BTreeMap<u32, Vec<u8>>,
}

impl Default for Uploads {
    fn default() -> Self {
        Self { next: 1, parts: BTreeMap::new() }
    }
}

impl Uploads {
    /// Adds `bytes` to upload `id`, or starts a new upload; returns its id.
    pub(crate) fn append(&mut self, id: Option<u32>, bytes: Vec<u8>) -> Result<u32, String> {
        let Some(id) = id else {
            while self.parts.len() >= MAX_PENDING_UPLOADS {
                self.parts.pop_first();
            }
            let id = self.next;
            self.next = self.next.wrapping_add(1).max(1);
            self.parts.insert(id, bytes);
            return Ok(id);
        };
        let held = self.parts.get_mut(&id).ok_or_else(|| format!("unknown upload {id}"))?;
        if held.len() + bytes.len() > MAX_UPLOAD_BYTES {
            self.parts.remove(&id);
            return Err("the file is too large".into());
        }
        held.extend_from_slice(&bytes);
        Ok(id)
    }

    /// The whole upload `id`, which is then gone.
    pub(crate) fn take(&mut self, id: u32) -> Option<Vec<u8>> {
        self.parts.remove(&id)
    }
}

/// Takes one base64 part of an upload (Android). `id` is null for the first part.
#[tauri::command]
pub fn upload_part(id: Option<u32>, data: String) -> Result<u32, String> {
    let bytes = decode_base64(&data).ok_or("bad upload data")?;
    UPLOADS.lock().map_err(|_| "upload store is unavailable".to_string())?.append(id, bytes)
}

/// The bytes sent with `request`: an upload it names, or else its body.
pub(crate) fn request_bytes<'a>(request: &'a Request<'_>) -> Option<Cow<'a, [u8]>> {
    match request.headers().get(UPLOAD_HEADER) {
        Some(value) => {
            let id: u32 = value.to_str().ok()?.parse().ok()?;
            UPLOADS.lock().ok()?.take(id).map(Cow::Owned)
        }
        None => body_bytes(request.body()),
    }
}

/// The body's bytes, or `None` when it holds anything other than bytes.
pub(crate) fn body_bytes(body: &InvokeBody) -> Option<Cow<'_, [u8]>> {
    match body {
        InvokeBody::Raw(bytes) => Some(Cow::Borrowed(bytes)),
        InvokeBody::Json(Value::Array(items)) => items
            .iter()
            .map(|item| item.as_u64().and_then(|n| u8::try_from(n).ok()))
            .collect::<Option<Vec<u8>>>()
            .map(Cow::Owned),
        InvokeBody::Json(_) => None,
    }
}

/// Standard base64 (padding optional), or `None` when it is not base64.
fn decode_base64(text: &str) -> Option<Vec<u8>> {
    let digits = text.trim_end_matches('=').as_bytes();
    if digits.len() % 4 == 1 {
        return None;
    }
    let mut out = Vec::with_capacity(digits.len() / 4 * 3 + 2);
    for group in digits.chunks(4) {
        let mut acc = 0u32;
        for (i, &c) in group.iter().enumerate() {
            acc |= u32::from(sextet(c)?) << (18 - 6 * i);
        }
        out.extend_from_slice(&acc.to_be_bytes()[1..group.len()]);
    }
    Some(out)
}

fn sextet(c: u8) -> Option<u8> {
    match c {
        b'A'..=b'Z' => Some(c - b'A'),
        b'a'..=b'z' => Some(c - b'a' + 26),
        b'0'..=b'9' => Some(c - b'0' + 52),
        b'+' => Some(62),
        b'/' => Some(63),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn raw_body_is_borrowed_as_is() {
        let body = InvokeBody::Raw(b"%PDF-1.7".to_vec());
        assert_eq!(body_bytes(&body).as_deref(), Some(&b"%PDF-1.7"[..]));
    }

    #[test]
    fn json_number_array_becomes_bytes() {
        let body = InvokeBody::Json(json!([37, 80, 68, 70, 45]));
        assert_eq!(body_bytes(&body).as_deref(), Some(&b"%PDF-"[..]));
    }

    #[test]
    fn anything_else_is_refused() {
        assert!(body_bytes(&InvokeBody::Json(json!([1, 256]))).is_none());
        assert!(body_bytes(&InvokeBody::Json(json!([1, "x"]))).is_none());
        assert!(body_bytes(&InvokeBody::Json(json!({"a": 1}))).is_none());
    }

    #[test]
    fn base64_parts_decode_to_bytes() {
        assert_eq!(decode_base64("JVBERi0=").as_deref(), Some(&b"%PDF-"[..]));
        assert_eq!(decode_base64("JVBERi0xLjc").as_deref(), Some(&b"%PDF-1.7"[..]));
        assert_eq!(decode_base64("").as_deref(), Some(&b""[..]));
    }

    #[test]
    fn broken_base64_is_refused() {
        assert!(decode_base64("JVB=ERi0").is_none());
        assert!(decode_base64("JVBER").is_none());
        assert!(decode_base64("JV*E").is_none());
    }

    #[test]
    fn uploaded_parts_are_joined_and_taken_once() {
        let mut uploads = Uploads::default();
        let id = uploads.append(None, b"%PDF".to_vec()).unwrap();
        assert_eq!(uploads.append(Some(id), b"-1.7".to_vec()), Ok(id));
        assert_eq!(uploads.take(id).as_deref(), Some(&b"%PDF-1.7"[..]));
        assert!(uploads.take(id).is_none());
        assert!(uploads.append(Some(id), b"x".to_vec()).is_err());
    }

    #[test]
    fn old_unfinished_uploads_are_dropped() {
        let mut uploads = Uploads::default();
        let first = uploads.append(None, vec![1]).unwrap();
        for _ in 0..MAX_PENDING_UPLOADS {
            uploads.append(None, vec![2]).unwrap();
        }
        assert!(uploads.take(first).is_none());
    }
}
