use serde::Serialize;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum FileKind {
    Excalidraw,
    Drawio,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedFile {
    pub path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntryInfo {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub kind: Option<FileKind>,
}

pub fn kind_for_path(path: &Path) -> Option<FileKind> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "excalidraw" => Some(FileKind::Excalidraw),
        "drawio" => Some(FileKind::Drawio),
        _ => None,
    }
}

fn describe_io(err: &io::Error) -> String {
    match err.kind() {
        io::ErrorKind::NotFound => "文件或目录不存在".to_string(),
        io::ErrorKind::PermissionDenied => "没有访问权限".to_string(),
        io::ErrorKind::AlreadyExists => "目标已存在".to_string(),
        _ => err.to_string(),
    }
}

fn path_string(path: &Path) -> Result<String, String> {
    path.to_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "路径包含无法识别的字符".to_string())
}

pub fn canonicalize(path: &Path) -> Result<PathBuf, String> {
    dunce::canonicalize(path).map_err(|e| describe_io(&e))
}

fn strip_bom(content: String) -> String {
    match content.strip_prefix('\u{feff}') {
        Some(stripped) => stripped.to_string(),
        None => content,
    }
}

pub fn read_text_impl(path: &Path) -> Result<OpenedFile, String> {
    if path.as_os_str().is_empty() {
        return Err("路径不能为空".to_string());
    }
    let canonical = canonicalize(path)?;
    let meta = fs::metadata(&canonical).map_err(|e| describe_io(&e))?;
    if meta.is_dir() {
        return Err("这是一个文件夹，无法作为文件打开".to_string());
    }
    let bytes = fs::read(&canonical).map_err(|e| describe_io(&e))?;
    let content = String::from_utf8(bytes).map_err(|_| "文件不是有效的 UTF-8 文本".to_string())?;
    Ok(OpenedFile {
        path: path_string(&canonical)?,
        content: strip_bom(content),
    })
}

pub fn write_text_impl(path: &Path, content: &str) -> Result<SavedFile, String> {
    if path.as_os_str().is_empty() {
        return Err("路径不能为空".to_string());
    }
    if path.exists() && fs::metadata(path).map(|m| m.is_dir()).unwrap_or(false) {
        return Err("目标路径是一个文件夹".to_string());
    }
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or_else(|| "目标文件夹无效".to_string())?;
    if !parent.is_dir() {
        return Err("目标文件夹不存在".to_string());
    }
    fs::write(path, content.as_bytes()).map_err(|e| format!("写入失败：{}", describe_io(&e)))?;
    let canonical = canonicalize(path)?;
    Ok(SavedFile {
        path: path_string(&canonical)?,
    })
}

pub fn list_directory_impl(dir: &Path) -> Result<Vec<DirEntryInfo>, String> {
    if dir.as_os_str().is_empty() {
        return Err("路径不能为空".to_string());
    }
    let canonical = canonicalize(dir)?;
    let meta = fs::metadata(&canonical).map_err(|e| describe_io(&e))?;
    if !meta.is_dir() {
        return Err("路径不是文件夹".to_string());
    }

    let mut entries = Vec::new();
    let read_dir = fs::read_dir(&canonical).map_err(|e| describe_io(&e))?;
    for entry in read_dir.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let meta = match fs::metadata(&path) {
            Ok(meta) => meta,
            Err(_) => match fs::symlink_metadata(&path) {
                Ok(meta) => meta,
                Err(_) => continue,
            },
        };
        let is_dir = meta.is_dir();
        let kind = if is_dir { None } else { kind_for_path(&path) };
        let Ok(path) = path_string(&path) else {
            continue;
        };
        entries.push(DirEntryInfo {
            name,
            path,
            is_dir,
            kind,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(entries)
}

pub fn validate_new_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("名称不能为空".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("名称无效".to_string());
    }
    if trimmed
        .chars()
        .any(|c| c == '/' || c == '\\' || c == '\0' || c.is_control())
    {
        return Err("名称不能包含 /、\\ 或控制字符".to_string());
    }
    if trimmed
        .chars()
        .any(|c| matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
    {
        return Err("名称不能包含 < > : \" | ? * 等字符".to_string());
    }
    if trimmed.ends_with('.') {
        return Err("名称不能以句点结尾".to_string());
    }
    Ok(trimmed.to_string())
}

#[cfg(unix)]
fn is_same_existing_file(a: &Path, b: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    match (fs::metadata(a), fs::metadata(b)) {
        (Ok(ma), Ok(mb)) => ma.dev() == mb.dev() && ma.ino() == mb.ino(),
        _ => false,
    }
}

#[cfg(windows)]
fn is_same_existing_file(a: &Path, b: &Path) -> bool {
    // Windows paths are case-insensitive: only differ by case in the same folder.
    a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
}

pub fn rename_path_impl(path: &Path, new_name: &str) -> Result<String, String> {
    if path.as_os_str().is_empty() {
        return Err("路径不能为空".to_string());
    }
    let source = canonicalize(path)?;
    let parent = source
        .parent()
        .ok_or_else(|| "无法重命名此位置".to_string())?
        .to_path_buf();
    let valid_name = validate_new_name(new_name)?;
    let old_name = source
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default();
    if valid_name == old_name {
        return path_string(&source);
    }

    let target = parent.join(&valid_name);
    let target_exists = target.exists() || fs::symlink_metadata(&target).is_ok();
    if target_exists && !is_same_existing_file(&source, &target) {
        return Err("目标名称已存在".to_string());
    }

    fs::rename(&source, &target).map_err(|e| format!("重命名失败：{}", describe_io(&e)))?;
    let parent = canonicalize(&parent)?;
    path_string(&parent.join(valid_name))
}

pub fn delete_path_impl(path: &Path) -> Result<(), String> {
    if path.as_os_str().is_empty() {
        return Err("路径不能为空".to_string());
    }
    let meta = fs::symlink_metadata(path).map_err(|e| describe_io(&e))?;
    if path.parent().is_none() {
        return Err("不能删除根目录".to_string());
    }
    let result = if meta.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    };
    result.map_err(|e| format!("删除失败：{}", describe_io(&e)))
}

#[tauri::command]
pub fn canonicalize_path(path: String) -> Result<String, String> {
    let canonical = canonicalize(Path::new(&path))?;
    path_string(&canonical)
}

#[tauri::command]
pub fn read_text_file(path: String) -> Result<OpenedFile, String> {
    read_text_impl(Path::new(&path))
}

#[tauri::command]
pub fn write_text_file(path: String, content: String) -> Result<SavedFile, String> {
    write_text_impl(Path::new(&path), &content)
}

#[tauri::command]
pub fn list_directory(path: String) -> Result<Vec<DirEntryInfo>, String> {
    list_directory_impl(Path::new(&path))
}

#[tauri::command]
pub fn rename_path(path: String, new_name: String) -> Result<String, String> {
    rename_path_impl(Path::new(&path), &new_name)
}

#[tauri::command]
pub fn delete_path(path: String) -> Result<(), String> {
    delete_path_impl(Path::new(&path))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> tempfile::TempDir {
        tempfile::tempdir().expect("temp dir")
    }

    #[test]
    fn reads_and_writes_text_with_bom_stripped() {
        let dir = setup();
        let file = dir.path().join("scene.excalidraw");
        fs::write(&file, "\u{feff}{\"elements\":[]}").unwrap();

        let opened = read_text_impl(&file).unwrap();
        assert_eq!(opened.content, "{\"elements\":[]}");
        assert_eq!(Path::new(&opened.path), dunce::canonicalize(&file).unwrap());

        let saved = write_text_impl(&file, "{\"elements\":[1]}").unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "{\"elements\":[1]}");
        assert!(saved.path.ends_with("scene.excalidraw"));
    }

    #[test]
    fn writes_new_file_in_existing_folder_and_rejects_missing_folder() {
        let dir = setup();
        let new_file = dir.path().join("new.drawio");
        let saved = write_text_impl(&new_file, "<mxfile/>").unwrap();
        assert!(saved.path.ends_with("new.drawio"));
        assert_eq!(fs::read_to_string(&new_file).unwrap(), "<mxfile/>");

        let missing = dir.path().join("missing").join("a.drawio");
        assert!(write_text_impl(&missing, "x").is_err());
    }

    #[test]
    fn read_rejects_directories_and_invalid_utf8() {
        let dir = setup();
        assert!(read_text_impl(dir.path()).is_err());

        let bad = dir.path().join("bad.excalidraw");
        fs::write(&bad, [0xff, 0xfe, 0xfd]).unwrap();
        assert_eq!(
            read_text_impl(&bad).unwrap_err(),
            "文件不是有效的 UTF-8 文本"
        );
    }

    #[test]
    fn lists_directories_first_then_supported_files() {
        let dir = setup();
        fs::create_dir(dir.path().join("zeta")).unwrap();
        fs::create_dir(dir.path().join("Alpha")).unwrap();
        fs::write(dir.path().join("b.excalidraw"), "{}").unwrap();
        fs::write(dir.path().join("a.DRAWIO"), "<mxfile/>").unwrap();
        fs::write(dir.path().join("notes.txt"), "hi").unwrap();

        let entries = list_directory_impl(dir.path()).unwrap();
        let names: Vec<&str> = entries.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(
            names,
            vec!["Alpha", "zeta", "a.DRAWIO", "b.excalidraw", "notes.txt"]
        );
        assert!(entries[0].is_dir && entries[0].kind.is_none());
        assert_eq!(entries[2].kind, Some(FileKind::Drawio));
        assert_eq!(entries[3].kind, Some(FileKind::Excalidraw));
        assert_eq!(entries[4].kind, None);
        assert!(Path::new(&entries[3].path).is_absolute());
    }

    #[test]
    fn validates_new_names() {
        assert_eq!(
            validate_new_name("  diagram.drawio ").unwrap(),
            "diagram.drawio"
        );
        for bad in [
            "", "   ", ".", "..", "a/b", "a\\b", "a:b", "bad*name", "trail.",
        ] {
            assert!(
                validate_new_name(bad).is_err(),
                "expected rejection: {bad:?}"
            );
        }
    }

    #[test]
    fn renames_files_and_folders_and_blocks_collisions() {
        let dir = setup();
        let file = dir.path().join("old.excalidraw");
        fs::write(&file, "{}").unwrap();
        let other = dir.path().join("other.excalidraw");
        fs::write(&other, "{}").unwrap();

        let new_path = rename_path_impl(&file, "renamed.excalidraw").unwrap();
        assert!(new_path.ends_with("renamed.excalidraw"));
        assert!(!file.exists());
        assert!(Path::new(&new_path).exists());

        assert_eq!(
            rename_path_impl(Path::new(&new_path), "other.excalidraw").unwrap_err(),
            "目标名称已存在"
        );
        // Unchanged name is a no-op.
        assert_eq!(
            rename_path_impl(Path::new(&new_path), "renamed.excalidraw").unwrap(),
            new_path
        );
        // Path separators in the new name are rejected.
        assert!(rename_path_impl(Path::new(&new_path), "../escape.excalidraw").is_err());

        let folder = dir.path().join("folder");
        fs::create_dir(&folder).unwrap();
        fs::write(folder.join("inside.drawio"), "<mxfile/>").unwrap();
        let renamed_folder = rename_path_impl(&folder, "folder2").unwrap();
        assert!(renamed_folder.ends_with("folder2"));
        assert!(Path::new(&renamed_folder).join("inside.drawio").exists());
    }

    #[test]
    fn case_only_rename_is_allowed() {
        let dir = setup();
        let file = dir.path().join("diagram.drawio");
        fs::write(&file, "<mxfile/>").unwrap();
        let new_path = rename_path_impl(&file, "Diagram.drawio").unwrap();
        if cfg!(any(target_os = "linux", target_os = "macos")) {
            // On case-sensitive Linux this is a plain rename; on macOS it is a case change.
            assert!(Path::new(&new_path).exists());
            assert_eq!(
                Path::new(&new_path).file_name().unwrap().to_str().unwrap(),
                "Diagram.drawio"
            );
        }
    }

    #[test]
    fn deletes_files_folders_and_symlinks_safely() {
        let dir = setup();
        let file = dir.path().join("a.drawio");
        fs::write(&file, "x").unwrap();
        delete_path_impl(&file).unwrap();
        assert!(!file.exists());

        let folder = dir.path().join("nested");
        fs::create_dir_all(folder.join("deep")).unwrap();
        fs::write(folder.join("deep").join("b.excalidraw"), "{}").unwrap();
        delete_path_impl(&folder).unwrap();
        assert!(!folder.exists());

        #[cfg(unix)]
        {
            let target = dir.path().join("keep.txt");
            fs::write(&target, "keep").unwrap();
            let sub = dir.path().join("sub");
            fs::create_dir(&sub).unwrap();
            let link_to_dir = dir.path().join("dir-link");
            std::os::unix::fs::symlink(&sub, &link_to_dir).unwrap();
            delete_path_impl(&link_to_dir).unwrap();
            assert!(!link_to_dir.exists());
            assert!(sub.exists());
            assert!(target.exists());
        }
    }
}
