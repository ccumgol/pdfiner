//! How the `--mcp` process finds the running app: a small file in the app's
//! data folder with the local port and a random token (readable by this user
//! only). The token keeps other programs from driving PDFiner.

use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::PathBuf;

/// Same as "identifier" in tauri.conf.json (the app's data folder name).
const APP_ID: &str = "app.pdfiner.desktop";
const LINK_FILE: &str = "mcp-bridge.json";
const TOKEN_BYTES: usize = 32;

#[derive(Serialize, Deserialize, Debug, PartialEq, Eq, Clone)]
pub struct Link {
    pub port: u16,
    pub token: String,
}

pub fn link_path() -> Option<PathBuf> {
    dirs::data_dir().map(|d| d.join(APP_ID).join(LINK_FILE))
}

pub fn new_token() -> Result<String, String> {
    let mut bytes = [0u8; TOKEN_BYTES];
    getrandom::fill(&mut bytes).map_err(|e| format!("no random numbers: {e}"))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// Writes the link file so only this user can read it.
pub fn write_link(link: &Link) -> Result<(), String> {
    let path = link_path().ok_or("no data folder")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("cannot make the data folder: {e}"))?;
    }
    let _ = fs::remove_file(&path);
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&path).map_err(|e| format!("cannot write {}: {e}", path.display()))?;
    let text = serde_json::to_string(link).map_err(|e| e.to_string())?;
    file.write_all(text.as_bytes()).map_err(|e| format!("cannot write the link: {e}"))
}

pub fn read_link() -> Option<Link> {
    let text = fs::read_to_string(link_path()?).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn remove_link() {
    if let Some(path) = link_path() {
        let _ = fs::remove_file(path);
    }
}

/// Compares tokens without stopping at the first difference.
pub fn same_token(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_are_long_and_different() {
        let (a, b) = (new_token().unwrap(), new_token().unwrap());
        assert_eq!(a.len(), TOKEN_BYTES * 2);
        assert_ne!(a, b);
        assert!(same_token(&a, &a.clone()));
        assert!(!same_token(&a, &b));
        assert!(!same_token(&a, "short"));
    }
}
