//! The MCP side facing the AI assistant: JSON-RPC 2.0 messages over stdio
//! (one JSON object per line), with the tool list PDFiner offers. Tool calls
//! are passed to `call`, which forwards them to the running app.

use super::tools::{tools, INSTRUCTIONS};
use serde_json::{json, Value};

pub const PROTOCOL_VERSION: &str = "2025-06-18";
const SUPPORTED_VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

fn reply(id: &Value, result: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

fn error(id: &Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

fn initialize(id: &Value, params: &Value) -> Value {
    let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or(PROTOCOL_VERSION);
    let version = if SUPPORTED_VERSIONS.contains(&asked) { asked } else { PROTOCOL_VERSION };
    reply(id, json!({
        "protocolVersion": version,
        "capabilities": { "tools": {} },
        "serverInfo": { "name": "pdfiner", "version": env!("CARGO_PKG_VERSION") },
        "instructions": INSTRUCTIONS,
    }))
}

/// A result carrying `image: { base64, mimeType }` becomes an image block
/// followed by the rest as text.
fn with_picture(mut value: Value) -> Value {
    let image = value.as_object_mut().and_then(|o| o.remove("image"));
    let picture = image.as_ref().and_then(|i| Some((i.get("base64")?.as_str()?, i.get("mimeType")?.as_str()?)));
    let text = json!({ "type": "text", "text": value.to_string() });
    let content = match picture {
        Some((data, mime)) => json!([{ "type": "image", "data": data, "mimeType": mime }, text]),
        None => json!([text]),
    };
    json!({ "content": content, "structuredContent": value })
}

/// A tool result: the app's answer as JSON text, or the reason it failed.
fn tool_result(outcome: Result<Value, String>) -> Value {
    match outcome {
        Ok(value) => with_picture(value),
        Err(message) => json!({ "content": [{ "type": "text", "text": message }], "isError": true }),
    }
}

fn call_tool(id: &Value, params: &Value, call: &mut dyn FnMut(&str, Value) -> Result<Value, String>) -> Value {
    let Some(name) = params.get("name").and_then(Value::as_str) else {
        return error(id, -32602, "tools/call needs a tool name");
    };
    let known = tools().as_array().is_some_and(|list| list.iter().any(|t| t["name"] == name));
    if !known {
        return error(id, -32602, &format!("unknown tool {name}"));
    }
    let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
    reply(id, tool_result(call(name, args)))
}

/// Answers one message; notifications (no id) get no answer.
pub fn handle(message: &Value, call: &mut dyn FnMut(&str, Value) -> Result<Value, String>) -> Option<Value> {
    let id = message.get("id")?;
    let method = message.get("method").and_then(Value::as_str).unwrap_or("");
    let params = message.get("params").cloned().unwrap_or_else(|| json!({}));
    Some(match method {
        "initialize" => initialize(id, &params),
        "ping" => reply(id, json!({})),
        "tools/list" => reply(id, json!({ "tools": tools() })),
        "tools/call" => call_tool(id, &params, call),
        _ => error(id, -32601, &format!("method not found: {method}")),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn no_app(_: &str, _: Value) -> Result<Value, String> {
        Err("PDFiner is not running".into())
    }

    #[test]
    fn introduces_itself() {
        let msg = json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-03-26" } });
        let out = handle(&msg, &mut no_app).unwrap();
        assert_eq!(out["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(out["result"]["serverInfo"]["name"], "pdfiner");
        let odd = json!({ "id": 2, "method": "initialize", "params": { "protocolVersion": "1999-01-01" } });
        assert_eq!(handle(&odd, &mut no_app).unwrap()["result"]["protocolVersion"], PROTOCOL_VERSION);
    }

    #[test]
    fn ignores_notifications_and_lists_tools() {
        assert!(handle(&json!({ "method": "notifications/initialized" }), &mut no_app).is_none());
        let out = handle(&json!({ "id": 3, "method": "tools/list" }), &mut no_app).unwrap();
        let names: Vec<&str> = out["result"]["tools"].as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap()).collect();
        assert!(names.contains(&"save_pdf") && names.contains(&"get_status"));
    }

    #[test]
    fn passes_calls_to_the_app() {
        let mut seen = Vec::new();
        let mut app = |name: &str, args: Value| {
            seen.push((name.to_string(), args));
            Ok(json!({ "pages": 3 }))
        };
        let msg = json!({ "id": 4, "method": "tools/call", "params": { "name": "delete_pages", "arguments": { "pages": [2] } } });
        let out = handle(&msg, &mut app).unwrap();
        assert_eq!(out["result"]["structuredContent"]["pages"], 3);
        assert_eq!(seen, vec![("delete_pages".to_string(), json!({ "pages": [2] }))]);
    }

    #[test]
    fn reports_failures_as_tool_errors() {
        let msg = json!({ "id": 5, "method": "tools/call", "params": { "name": "undo" } });
        let out = handle(&msg, &mut no_app).unwrap();
        assert_eq!(out["result"]["isError"], true);
        let unknown = json!({ "id": 6, "method": "tools/call", "params": { "name": "rm_rf" } });
        assert_eq!(handle(&unknown, &mut no_app).unwrap()["error"]["code"], -32602);
        assert_eq!(handle(&json!({ "id": 7, "method": "nope" }), &mut no_app).unwrap()["error"]["code"], -32601);
    }

    #[test]
    fn sends_pictures_as_image_blocks() {
        let mut app = |_: &str, _: Value| Ok(json!({ "image": { "base64": "iVBORw==", "mimeType": "image/png" }, "page": 1 }));
        let msg = json!({ "id": 8, "method": "tools/call", "params": { "name": "render_page", "arguments": { "page": 1 } } });
        let out = handle(&msg, &mut app).unwrap();
        assert_eq!(out["result"]["content"][0]["type"], "image");
        assert_eq!(out["result"]["content"][0]["data"], "iVBORw==");
        assert_eq!(out["result"]["structuredContent"], json!({ "page": 1 }));
    }
}
