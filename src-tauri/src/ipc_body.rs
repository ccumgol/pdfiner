//! Reads the bytes a page sent with a command. On desktop they arrive as a
//! raw body; on Android, Tauri sends them through `postMessage`, which turns
//! a `Uint8Array` into a JSON array of numbers.
use std::borrow::Cow;

use serde_json::Value;
use tauri::ipc::InvokeBody;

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
}
