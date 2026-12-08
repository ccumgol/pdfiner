//! `PDFiner --mcp`: the process an AI assistant starts. It speaks MCP on
//! stdin/stdout and passes tool calls to the running PDFiner app over the
//! local link. It never opens a window or reads PDFs itself.

use super::link::{read_link, Link};
use super::protocol::handle;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(3);
/// Saving waits for the user to approve in the app.
const REPLY_TIMEOUT: Duration = Duration::from_secs(15 * 60);
const NOT_RUNNING: &str = "PDFiner is not running, or its AI assistant connection is off. \
Ask the user to open PDFiner and turn on \"AI assistant (MCP)\" in the app.";

struct AppLink {
    reader: BufReader<TcpStream>,
    writer: TcpStream,
    next_id: u64,
}

fn connect(link: &Link) -> Result<AppLink, String> {
    let addr = SocketAddr::from(([127, 0, 0, 1], link.port));
    let stream = TcpStream::connect_timeout(&addr, CONNECT_TIMEOUT).map_err(|_| NOT_RUNNING.to_string())?;
    stream.set_read_timeout(Some(REPLY_TIMEOUT)).map_err(|e| e.to_string())?;
    let mut writer = stream.try_clone().map_err(|e| e.to_string())?;
    writeln!(writer, "{}", json!({ "token": link.token })).map_err(|_| NOT_RUNNING.to_string())?;
    Ok(AppLink { reader: BufReader::new(stream), writer, next_id: 0 })
}

impl AppLink {
    fn call(&mut self, tool: &str, args: Value) -> std::io::Result<Result<Value, String>> {
        self.next_id += 1;
        writeln!(self.writer, "{}", json!({ "id": self.next_id, "tool": tool, "args": args }))?;
        let mut line = String::new();
        if self.reader.read_line(&mut line)? == 0 {
            return Err(std::io::ErrorKind::UnexpectedEof.into());
        }
        let reply: Value = serde_json::from_str(&line).map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
        Ok(if reply["ok"] == true {
            Ok(reply["result"].clone())
        } else {
            Err(reply["error"].as_str().unwrap_or("the app could not do it").to_string())
        })
    }
}

/// Calls the app, connecting (again) when needed.
fn call_app(link: &mut Option<AppLink>, tool: &str, args: Value) -> Result<Value, String> {
    for _attempt in 0..2 {
        if link.is_none() {
            *link = Some(connect(&read_link().ok_or(NOT_RUNNING)?)?);
        }
        let Some(app) = link.as_mut() else { break };
        match app.call(tool, args.clone()) {
            Ok(result) => return result,
            Err(_) => *link = None, // the app restarted or the link was turned off
        }
    }
    Err(NOT_RUNNING.to_string())
}

/// Serves MCP on stdin/stdout until the assistant closes stdin.
pub fn run() {
    let stdin = std::io::stdin();
    let mut stdout = std::io::stdout();
    let mut link: Option<AppLink> = None;
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let answer = match serde_json::from_str::<Value>(&line) {
            Ok(message) => handle(&message, &mut |tool, args| call_app(&mut link, tool, args)),
            Err(_) => Some(json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "parse error" } })),
        };
        if let Some(answer) = answer
            && writeln!(stdout, "{answer}").and_then(|_| stdout.flush()).is_err()
        {
            break;
        }
    }
}
