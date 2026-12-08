//! The MCP side facing the AI assistant: JSON-RPC 2.0 messages over stdio
//! (one JSON object per line), with the tool list PDFiner offers. Tool calls
//! are passed to `call`, which forwards them to the running app.

use serde_json::{json, Value};

pub const PROTOCOL_VERSION: &str = "2025-06-18";
const SUPPORTED_VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS: &str = "PDFiner edits PDF pages in the PDFiner app that is open on this computer. \
Page numbers are 1-based positions in the app's current page list (get_status shows it). \
Edits appear in the app at once and can be undone there. Saving asks the user in the app first. \
Only PDF files inside the user's home folder can be opened or saved, and a save never overwrites an existing file. \
The text and pictures of pages are never sent; only file names, page counts, sizes and settings.";

fn pages_schema(what: &str) -> Value {
    json!({ "type": "array", "items": { "type": "integer", "minimum": 1 }, "description": what })
}

/// The tools, in the shape `tools/list` returns.
pub fn tools() -> Value {
    let pages = |what: &str| pages_schema(what);
    json!([
        { "name": "get_status", "description": "Lists the open files and every page (number, size in points, rotation, crop, deskew angle, number of added marks).",
          "inputSchema": { "type": "object", "properties": {} } },
        { "name": "open_pdf", "description": "Opens PDF files and adds their pages to the end of the page list (merging). Paths must be absolute, inside the user's home folder.",
          "inputSchema": { "type": "object", "properties": { "paths": { "type": "array", "items": { "type": "string" }, "minItems": 1 } }, "required": ["paths"] } },
        { "name": "rotate_pages", "description": "Turns pages by 90, 180 or 270 degrees clockwise (the paper turns with them).",
          "inputSchema": { "type": "object", "properties": { "pages": pages("Pages to turn"), "degrees": { "type": "integer", "enum": [90, 180, 270] } }, "required": ["pages", "degrees"] } },
        { "name": "delete_pages", "description": "Removes pages from the page list.",
          "inputSchema": { "type": "object", "properties": { "pages": pages("Pages to remove") }, "required": ["pages"] } },
        { "name": "move_pages", "description": "Moves pages (keeping their order) before page `before`, or to the end when `before` is omitted.",
          "inputSchema": { "type": "object", "properties": { "pages": pages("Pages to move"), "before": { "type": "integer", "minimum": 1 } }, "required": ["pages"] } },
        { "name": "deskew_pages", "description": "Straightens slightly tilted scanned pages by measuring each page's tilt. Pages that cannot be measured are left alone and reported.",
          "inputSchema": { "type": "object", "properties": { "pages": pages("Pages to straighten; all pages when omitted") } } },
        { "name": "crop_to_content", "description": "Crops pages to their printed content plus a margin, removing scanner borders and empty edges.",
          "inputSchema": { "type": "object", "properties": { "pages": pages("Pages to crop; all pages when omitted"), "margin": { "type": "number", "minimum": 0, "maximum": 144, "description": "Margin around the content in points (72 = 1 inch); default 18" } } } },
        { "name": "crop_pages", "description": "Crops pages to a rectangle given in points from the top-left corner of the unrotated page. Use remove: true to take the crop away.",
          "inputSchema": { "type": "object", "properties": { "pages": pages("Pages to crop"),
            "rect": { "type": "object", "properties": { "x": { "type": "number" }, "y": { "type": "number" }, "width": { "type": "number", "exclusiveMinimum": 0 }, "height": { "type": "number", "exclusiveMinimum": 0 } }, "required": ["x", "y", "width", "height"] },
            "remove": { "type": "boolean" } }, "required": ["pages"] } },
        { "name": "undo", "description": "Undoes the last change in the app.", "inputSchema": { "type": "object", "properties": {} } },
        { "name": "save_pdf", "description": "Saves pages as a new PDF file after the user approves it in the app. To split a document, save different pages to different files. The path must be absolute, inside the user's home folder, and must not exist yet.",
          "inputSchema": { "type": "object", "properties": { "path": { "type": "string" }, "pages": pages("Pages to save; all pages when omitted") }, "required": ["path"] } }
    ])
}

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

/// A tool result: the app's answer as JSON text, or the reason it failed.
fn tool_result(outcome: Result<Value, String>) -> Value {
    match outcome {
        Ok(value) => json!({ "content": [{ "type": "text", "text": value.to_string() }], "structuredContent": value }),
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
}
