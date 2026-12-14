//! AI assistant connection (MCP). Off until the user turns it on in the app.
//! When on, the app listens on 127.0.0.1 for the `PDFiner --mcp` process
//! (started by an MCP app such as Claude, Cursor, Gemini CLI or Codex), checks its token, and hands
//! each tool call to the web side ("mcp-call" event), which does it on the
//! open workspace and answers with `mcp_reply`.

mod link;
pub mod paths;
mod protocol;
pub mod stdio;
mod tools;

use crate::files::{self, FileRegistry, OpenedFile, SaveTarget};
use link::{new_token, remove_link, same_token, write_link, Link};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;

pub const CALL_EVENT: &str = "mcp-call";
/// Long enough for the user to read and answer a save approval.
const CALL_TIMEOUT: Duration = Duration::from_secs(10 * 60);
/// A request line longer than this is not a tool call.
const MAX_LINE_BYTES: usize = 64 * 1024;

type Pending = Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>;

#[derive(Default)]
pub struct McpBridge {
    server: Mutex<Option<JoinHandle<()>>>,
    pending: Pending,
    next_call: Arc<Mutex<u64>>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CallEvent {
    call_id: u64,
    tool: String,
    args: Value,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpInfo {
    enabled: bool,
    /// The program Claude Desktop / Claude Code should start (with `--mcp`).
    command: String,
}

/// The name the Microsoft Store package gives the app on the command line
/// (its App Execution Alias in AppxManifest.xml).
const STORE_ALIAS: &str = "pdfiner.exe";

/// For the Microsoft Store app, the stable alias in `%LOCALAPPDATA%\Microsoft\WindowsApps`:
/// the real program sits in a locked `WindowsApps` folder whose name changes with
/// every update, so other programs cannot start it from there.
fn store_alias(exe: &std::path::Path, local_app_data: Option<std::path::PathBuf>) -> Option<std::path::PathBuf> {
    let packaged = exe.components().any(|c| c.as_os_str().eq_ignore_ascii_case("WindowsApps"));
    packaged.then(|| local_app_data.map(|d| d.join("Microsoft").join("WindowsApps").join(STORE_ALIAS)))?
}

fn command_path() -> String {
    let Ok(exe) = std::env::current_exe() else { return String::new() };
    let path = if cfg!(windows) { store_alias(&exe, dirs::data_local_dir()).unwrap_or(exe) } else { exe };
    path.to_string_lossy().into_owned()
}

/// Reads one line, refusing endless ones.
async fn read_line(reader: &mut BufReader<tokio::net::tcp::OwnedReadHalf>) -> Option<String> {
    let mut line = String::new();
    let n = reader.read_line(&mut line).await.ok()?;
    (n > 0 && line.len() <= MAX_LINE_BYTES).then_some(line)
}

async fn ask_web(app: &AppHandle, bridge: (&Pending, &Arc<Mutex<u64>>), tool: String, args: Value) -> Result<Value, String> {
    let (pending, counter) = bridge;
    let call_id = {
        let mut next = counter.lock().map_err(|_| "busy")?;
        *next += 1;
        *next
    };
    let (tx, rx) = oneshot::channel();
    pending.lock().map_err(|_| "busy")?.insert(call_id, tx);
    let window = crate::doc_window::target(app);
    if app.emit_to(window.as_str(), CALL_EVENT, CallEvent { call_id, tool, args }).is_err() {
        pending.lock().map_err(|_| "busy")?.remove(&call_id);
        return Err("the PDFiner window is not ready".into());
    }
    match tokio::time::timeout(CALL_TIMEOUT, rx).await {
        Ok(Ok(result)) => result,
        _ => {
            if let Ok(mut p) = pending.lock() {
                p.remove(&call_id);
            }
            Err("no answer from PDFiner in time".into())
        }
    }
}

async fn serve(app: AppHandle, stream: TcpStream, token: String, pending: Pending, counter: Arc<Mutex<u64>>) {
    let (read, mut write) = stream.into_split();
    let mut reader = BufReader::new(read);
    let Some(hello) = read_line(&mut reader).await else { return };
    let given: Value = serde_json::from_str(&hello).unwrap_or(Value::Null);
    if !same_token(given["token"].as_str().unwrap_or(""), &token) {
        return;
    }
    while let Some(line) = read_line(&mut reader).await {
        let Ok(request) = serde_json::from_str::<Value>(&line) else { break };
        let tool = request["tool"].as_str().unwrap_or("").to_string();
        let args = request.get("args").cloned().unwrap_or_else(|| json!({}));
        let answer = match ask_web(&app, (&pending, &counter), tool, args).await {
            Ok(result) => json!({ "id": request["id"], "ok": true, "result": result }),
            Err(error) => json!({ "id": request["id"], "ok": false, "error": error }),
        };
        if write.write_all(format!("{answer}\n").as_bytes()).await.is_err() {
            break;
        }
    }
}

async fn start(app: AppHandle, pending: Pending, counter: Arc<Mutex<u64>>) -> Result<JoinHandle<()>, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|e| format!("cannot listen: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let token = new_token()?;
    write_link(&Link { port, token: token.clone() })?;
    Ok(tauri::async_runtime::spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            let (app, token, pending, counter) = (app.clone(), token.clone(), pending.clone(), counter.clone());
            tauri::async_runtime::spawn(serve(app, stream, token, pending, counter));
        }
    }))
}

fn stop(bridge: &McpBridge) {
    if let Ok(mut server) = bridge.server.lock()
        && let Some(handle) = server.take()
    {
        handle.abort();
    }
    remove_link();
    if let Ok(mut pending) = bridge.pending.lock() {
        for (_, tx) in pending.drain() {
            let _ = tx.send(Err("the AI assistant connection was turned off".into()));
        }
    }
}

/// Turns the connection on or off; returns what the setup guide shows.
#[tauri::command]
pub async fn mcp_set_enabled(enabled: bool, app: AppHandle, bridge: State<'_, McpBridge>) -> Result<McpInfo, String> {
    stop(&bridge);
    if enabled {
        let handle = start(app, bridge.pending.clone(), bridge.next_call.clone()).await?;
        *bridge.server.lock().map_err(|_| "busy")? = Some(handle);
    }
    Ok(McpInfo { enabled, command: command_path() })
}

/// The web side's answer to one tool call.
#[tauri::command]
pub fn mcp_reply(call_id: u64, ok: bool, result: Option<Value>, error: Option<String>, bridge: State<'_, McpBridge>) -> Result<(), String> {
    let tx = bridge.pending.lock().map_err(|_| "busy")?.remove(&call_id);
    if let Some(tx) = tx {
        let _ = tx.send(if ok { Ok(result.unwrap_or(Value::Null)) } else { Err(error.unwrap_or_default()) });
    }
    Ok(())
}

fn home() -> Result<std::path::PathBuf, String> {
    dirs::home_dir().ok_or_else(|| "no home folder".to_string())
}

/// Registers a PDF the assistant asked to open, if it is allowed.
#[tauri::command]
pub fn mcp_open_path(path: String, registry: State<'_, FileRegistry>) -> Result<OpenedFile, String> {
    let real = paths::readable_pdf(&home()?, &path).map_err(|e| e.to_string())?;
    files::register_checked_open(&registry, real)
}

/// Registers a new file to save to; the web side asks the user before calling this.
#[tauri::command]
pub fn mcp_save_target(path: String, registry: State<'_, FileRegistry>) -> Result<SaveTarget, String> {
    let real = paths::writable_pdf(&home()?, &path).map_err(|e| e.to_string())?;
    files::register_checked_target(&registry, real)
}

/// Removes the link file when the app quits, so the assistant hears "not running".
pub fn shutdown(bridge: &McpBridge) {
    stop(bridge);
}

#[cfg(test)]
mod tests {
    use super::store_alias;
    use std::path::{Path, PathBuf};

    #[test]
    fn store_app_hands_out_its_alias() {
        let exe = Path::new("/Program Files/WindowsApps/PDFiner_1.0.0.0_x64__abc/pdfiner.exe");
        let local = PathBuf::from("/Users/me/AppData/Local");
        assert_eq!(store_alias(exe, Some(local.clone())), Some(local.join("Microsoft").join("WindowsApps").join("pdfiner.exe")));
    }

    #[test]
    fn installed_app_keeps_its_own_path() {
        let exe = Path::new("/Program Files/PDFiner/pdfiner.exe");
        assert_eq!(store_alias(exe, Some(PathBuf::from("/Users/me/AppData/Local"))), None);
    }
}
