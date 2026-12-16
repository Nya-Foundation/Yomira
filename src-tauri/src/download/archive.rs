//! Gallery archives: one zip the site builds for GP or credits, downloaded as
//! a single file and unpacked into the gallery's folder as ordinary pages.
//!
//! The partial zip doubles as the marker that a gallery downloads by archive,
//! so a pause, a failure or a restart continues the same archive.

use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::core::error::EhError;

use super::den::GalleryDen;

/// "org" (original images) or "res" (resampled).
pub const RESOLUTIONS: [&str; 2] = ["org", "res"];

/// Largest page read into memory; anything bigger is not a gallery image.
const MAX_PAGE_BYTES: u64 = 256 << 20;

/// Bytes of an archive download so far; `total` is 0 until the server says.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct ArchiveProgress {
    pub received: u64,
    pub total: u64,
}

pub fn part_path(dir: &Path, resolution: &str) -> PathBuf {
    dir.join(format!(".archive-{resolution}.zip.part"))
}

/// The resolution this gallery is downloading its archive at, if any.
pub fn pending(dir: &Path) -> Option<&'static str> {
    RESOLUTIONS
        .into_iter()
        .find(|resolution| part_path(dir, resolution).is_file())
}

pub fn progress(dir: &Path) -> Option<ArchiveProgress> {
    let resolution = pending(dir)?;
    let received = fs::metadata(part_path(dir, resolution)).map_or(0, |m| m.len());
    Some(ArchiveProgress { received, total: 0 })
}

/// Make the gallery download its archive at `resolution`, dropping a partial
/// archive at the other one.
pub fn mark(dir: &Path, resolution: &str) -> Result<(), EhError> {
    if !RESOLUTIONS.contains(&resolution) {
        return Err(EhError::Eh(format!(
            "invalid archive resolution {resolution:?}"
        )));
    }
    fs::create_dir_all(dir)?;
    for other in RESOLUTIONS.into_iter().filter(|r| *r != resolution) {
        let _ = fs::remove_file(part_path(dir, other));
    }
    let part = part_path(dir, resolution);
    if !part.is_file() {
        File::create(part)?;
    }
    Ok(())
}

/// Write the zip's images as pages in archive order; returns how many.
pub fn unpack(zip: &Path, den: &GalleryDen) -> Result<i32, EhError> {
    let invalid = |e: zip::result::ZipError| EhError::Eh(format!("the archive is damaged: {e}"));
    let mut archive = zip::ZipArchive::new(File::open(zip)?).map_err(invalid)?;
    let mut pages = 0;
    for i in 0..archive.len() {
        let entry = archive.by_index(i).map_err(invalid)?;
        let extension = entry.name().ok().and_then(|name| image_extension(&name));
        let Some(extension) = extension else {
            continue;
        };
        if !entry.is_file() {
            continue;
        }
        let mut bytes = Vec::new();
        entry.take(MAX_PAGE_BYTES).read_to_end(&mut bytes)?;
        den.write_page(pages, extension, &bytes)?;
        pages += 1;
    }
    if pages == 0 {
        return Err(EhError::Eh("the archive holds no images".into()));
    }
    Ok(pages)
}

fn image_extension(name: &str) -> Option<&'static str> {
    let (_, extension) = name.rsplit_once('.')?;
    match extension.to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => Some("jpg"),
        "png" => Some("png"),
        "gif" => Some("gif"),
        "webp" => Some("webp"),
        "avif" => Some("avif"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;
    use zip::CompressionMethod;

    fn temp_dir(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("yomira-archive-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn unpacks_images_in_archive_order() {
        let dir = temp_dir("unpack");
        let zip_path = dir.join("a.zip");
        let mut writer = zip::ZipWriter::new(File::create(&zip_path).unwrap());
        let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let deflated = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, options, body) in [
            ("2.webp", stored, b"two".as_slice()),
            ("10.JPEG", deflated, b"ten".as_slice()),
            ("info.txt", stored, b"not a page".as_slice()),
            ("1.png", deflated, b"one".as_slice()),
        ] {
            writer.start_file(name, options).unwrap();
            writer.write_all(body).unwrap();
        }
        writer.finish().unwrap();

        let den = GalleryDen::open(&dir, "g").unwrap();
        assert_eq!(unpack(&zip_path, &den).unwrap(), 3);
        let page = |name: &str| fs::read(den.path().join(name)).unwrap();
        assert_eq!(page("0001.webp"), b"two");
        assert_eq!(page("0002.jpg"), b"ten");
        assert_eq!(page("0003.png"), b"one");
    }

    #[test]
    fn mark_switches_resolution() {
        let dir = temp_dir("mark");
        mark(&dir, "org").unwrap();
        fs::write(part_path(&dir, "org"), b"partial").unwrap();
        mark(&dir, "org").unwrap();
        assert_eq!(progress(&dir).unwrap().received, 7);

        mark(&dir, "res").unwrap();
        assert_eq!(pending(&dir), Some("res"));
        assert!(!part_path(&dir, "org").exists());
        assert!(mark(&dir, "max").is_err());
    }
}
