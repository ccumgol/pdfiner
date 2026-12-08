//! Which files an AI assistant may open or save through MCP: PDF files in
//! the user's home folder only, named by an absolute path. Symbolic links
//! are resolved first, so a link cannot point outside the home folder.

use std::path::{Component, Path, PathBuf};

/// Why a path was refused; the text goes back to the assistant.
#[derive(Debug, PartialEq, Eq)]
pub enum PathError {
    NotAbsolute,
    NotPdf,
    OutsideHome,
    Missing,
    Exists,
    NoFolder,
}

impl std::fmt::Display for PathError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::NotAbsolute => "the path must be absolute",
            Self::NotPdf => "only .pdf files are allowed",
            Self::OutsideHome => "only files inside the user's home folder are allowed",
            Self::Missing => "the file does not exist",
            Self::Exists => "a file with that name already exists; choose another name",
            Self::NoFolder => "the folder does not exist",
        })
    }
}

fn is_pdf(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
}

/// No `..` or `.` parts: the path must say plainly where it points.
fn is_plain(path: &Path) -> bool {
    path.components().all(|c| matches!(c, Component::Prefix(_) | Component::RootDir | Component::Normal(_)))
}

fn check_shape(path: &Path) -> Result<(), PathError> {
    if !path.is_absolute() || !is_plain(path) {
        return Err(PathError::NotAbsolute);
    }
    if !is_pdf(path) {
        return Err(PathError::NotPdf);
    }
    Ok(())
}

fn inside(home: &Path, real: &Path) -> Result<(), PathError> {
    let home = home.canonicalize().map_err(|_| PathError::OutsideHome)?;
    if real.starts_with(&home) {
        Ok(())
    } else {
        Err(PathError::OutsideHome)
    }
}

/// An existing PDF in `home` that may be opened.
pub fn readable_pdf(home: &Path, path: &str) -> Result<PathBuf, PathError> {
    let path = Path::new(path);
    check_shape(path)?;
    let real = path.canonicalize().map_err(|_| PathError::Missing)?;
    if !real.is_file() || !is_pdf(&real) {
        return Err(PathError::NotPdf);
    }
    inside(home, &real)?;
    Ok(real)
}

/// A new PDF file in an existing folder of `home` that may be written.
/// Existing files are never overwritten through MCP.
pub fn writable_pdf(home: &Path, path: &str) -> Result<PathBuf, PathError> {
    let path = Path::new(path);
    check_shape(path)?;
    let (Some(folder), Some(name)) = (path.parent(), path.file_name()) else {
        return Err(PathError::NotAbsolute);
    };
    let folder = folder.canonicalize().map_err(|_| PathError::NoFolder)?;
    if !folder.is_dir() {
        return Err(PathError::NoFolder);
    }
    inside(home, &folder)?;
    let real = folder.join(name);
    if real.symlink_metadata().is_ok() {
        return Err(PathError::Exists);
    }
    Ok(real)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    struct Scratch(PathBuf);
    impl Scratch {
        fn new(tag: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("pdfiner-mcp-{tag}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(dir.join("home/docs")).unwrap();
            fs::create_dir_all(dir.join("elsewhere")).unwrap();
            fs::write(dir.join("home/docs/a.pdf"), b"%PDF-1.7").unwrap();
            fs::write(dir.join("home/docs/notes.txt"), b"hi").unwrap();
            fs::write(dir.join("elsewhere/b.pdf"), b"%PDF-1.7").unwrap();
            Self(dir)
        }
        fn home(&self) -> PathBuf {
            self.0.join("home")
        }
        fn path(&self, rel: &str) -> String {
            self.0.join(rel).to_string_lossy().into_owned()
        }
    }
    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn opens_pdfs_in_home_only() {
        let s = Scratch::new("read");
        assert!(readable_pdf(&s.home(), &s.path("home/docs/a.pdf")).is_ok());
        assert_eq!(readable_pdf(&s.home(), &s.path("home/docs/notes.txt")), Err(PathError::NotPdf));
        assert_eq!(readable_pdf(&s.home(), &s.path("elsewhere/b.pdf")), Err(PathError::OutsideHome));
        assert_eq!(readable_pdf(&s.home(), &s.path("home/docs/gone.pdf")), Err(PathError::Missing));
        assert_eq!(readable_pdf(&s.home(), "docs/a.pdf"), Err(PathError::NotAbsolute));
        assert_eq!(readable_pdf(&s.home(), &s.path("home/docs/../../elsewhere/b.pdf")), Err(PathError::NotAbsolute));
    }

    #[cfg(unix)]
    #[test]
    fn a_link_cannot_lead_out_of_home() {
        let s = Scratch::new("link");
        std::os::unix::fs::symlink(s.0.join("elsewhere/b.pdf"), s.0.join("home/docs/link.pdf")).unwrap();
        assert_eq!(readable_pdf(&s.home(), &s.path("home/docs/link.pdf")), Err(PathError::OutsideHome));
        std::os::unix::fs::symlink(s.0.join("elsewhere"), s.0.join("home/out")).unwrap();
        assert_eq!(writable_pdf(&s.home(), &s.path("home/out/new.pdf")), Err(PathError::OutsideHome));
    }

    #[test]
    fn saves_new_pdfs_in_home_only() {
        let s = Scratch::new("write");
        assert!(writable_pdf(&s.home(), &s.path("home/docs/new.pdf")).is_ok());
        assert_eq!(writable_pdf(&s.home(), &s.path("home/docs/a.pdf")), Err(PathError::Exists));
        assert_eq!(writable_pdf(&s.home(), &s.path("home/missing/new.pdf")), Err(PathError::NoFolder));
        assert_eq!(writable_pdf(&s.home(), &s.path("elsewhere/new.pdf")), Err(PathError::OutsideHome));
        assert_eq!(writable_pdf(&s.home(), &s.path("home/docs/new.txt")), Err(PathError::NotPdf));
    }
}
