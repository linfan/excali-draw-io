mod files;

use files::kind_for_path;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Default)]
struct PendingOpenFiles(Mutex<Vec<String>>);

fn normalize_existing_file(path: &Path) -> Option<String> {
    let canonical = dunce::canonicalize(path).ok()?;
    if !canonical.is_file() || kind_for_path(&canonical).is_none() {
        return None;
    }
    canonical.to_str().map(|s| s.to_string())
}

fn arg_to_path(arg: &OsString, cwd: Option<&Path>) -> Option<PathBuf> {
    let raw = arg.to_string_lossy();
    let trimmed = raw.trim_matches('"');
    if trimmed.is_empty() || trimmed.starts_with('-') {
        return None;
    }
    if trimmed.starts_with("file://") {
        return url::Url::parse(trimmed).ok()?.to_file_path().ok();
    }
    let path = if trimmed.len() != raw.len() {
        PathBuf::from(trimmed)
    } else {
        PathBuf::from(arg)
    };
    if path.is_absolute() {
        Some(path)
    } else {
        cwd.map(|dir| dir.join(&path))
    }
}

/// Extracts supported diagram files from a full argv (including argv[0]).
fn collect_open_paths<I>(args: I, cwd: Option<&Path>) -> Vec<String>
where
    I: IntoIterator<Item = OsString>,
{
    let mut paths = Vec::new();
    for arg in args.into_iter().skip(1) {
        let Some(candidate) = arg_to_path(&arg, cwd) else {
            continue;
        };
        let Some(canonical) = normalize_existing_file(&candidate) else {
            continue;
        };
        if !paths.contains(&canonical) {
            paths.push(canonical);
        }
    }
    paths
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn queue_open_paths(app: &AppHandle, paths: Vec<String>) {
    if !paths.is_empty() {
        let state = app.state::<PendingOpenFiles>();
        {
            let mut pending = state.0.lock().unwrap_or_else(|e| e.into_inner());
            for path in paths {
                if !pending.contains(&path) {
                    pending.push(path);
                }
            }
        }
        let _ = app.emit("open-files-requested", ());
    }
    focus_main_window(app);
}

#[tauri::command]
fn take_pending_open_files(state: State<PendingOpenFiles>) -> Vec<String> {
    let mut pending = state.0.lock().unwrap_or_else(|e| e.into_inner());
    std::mem::take(&mut *pending)
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

// Compiled on every desktop target so type errors surface in CI; only installed on macOS.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn build_macos_menu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> tauri::Result<tauri::menu::Menu<R>> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};

    let about = PredefinedMenuItem::about(app, Some("关于 ExcaliDrawio"), None)?;
    let hide = PredefinedMenuItem::hide(app, Some("隐藏 ExcaliDrawio"))?;
    let hide_others = PredefinedMenuItem::hide_others(app, Some("隐藏其他"))?;
    let show_all = PredefinedMenuItem::show_all(app, Some("全部显示"))?;
    let quit = MenuItem::with_id(app, "quit", "退出 ExcaliDrawio", true, Some("CmdOrCtrl+Q"))?;
    let app_menu = Submenu::with_items(
        app,
        "ExcaliDrawio",
        true,
        &[
            &about,
            &PredefinedMenuItem::separator(app)?,
            &hide,
            &hide_others,
            &show_all,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let undo = PredefinedMenuItem::undo(app, Some("撤销"))?;
    let redo = PredefinedMenuItem::redo(app, Some("重做"))?;
    let cut = PredefinedMenuItem::cut(app, Some("剪切"))?;
    let copy = PredefinedMenuItem::copy(app, Some("复制"))?;
    let paste = PredefinedMenuItem::paste(app, Some("粘贴"))?;
    let select_all = PredefinedMenuItem::select_all(app, Some("全选"))?;
    let edit_menu = Submenu::with_items(
        app,
        "编辑",
        true,
        &[
            &undo,
            &redo,
            &PredefinedMenuItem::separator(app)?,
            &cut,
            &copy,
            &paste,
            &select_all,
        ],
    )?;

    let minimize = PredefinedMenuItem::minimize(app, Some("最小化"))?;
    let maximize = PredefinedMenuItem::maximize(app, Some("缩放"))?;
    let window_menu = Submenu::with_items(app, "窗口", true, &[&minimize, &maximize])?;

    Menu::with_items(app, &[&app_menu, &edit_menu, &window_menu])
}

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            let args = argv.into_iter().map(OsString::from);
            let paths = collect_open_paths(args, Some(Path::new(&cwd)));
            queue_open_paths(app, paths);
        }))
        .plugin(tauri_plugin_dialog::init())
        .manage(PendingOpenFiles::default())
        .invoke_handler(tauri::generate_handler![
            files::canonicalize_path,
            files::read_text_file,
            files::write_text_file,
            files::list_directory,
            files::rename_path,
            files::delete_path,
            take_pending_open_files,
            quit_app,
        ]);

    builder
        .on_menu_event(|app, event| {
            if event.id().as_ref() == "quit" {
                let _ = app.emit("quit-requested", ());
            }
        })
        .setup(|app| {
            let cwd = std::env::current_dir().ok();
            let paths = collect_open_paths(std::env::args_os(), cwd.as_deref());
            if !paths.is_empty() {
                let state = app.state::<PendingOpenFiles>();
                let mut pending = state.0.lock().unwrap_or_else(|e| e.into_inner());
                for path in paths {
                    if !pending.contains(&path) {
                        pending.push(path);
                    }
                }
            }
            #[cfg(target_os = "macos")]
            app.set_menu(build_macos_menu(app.handle())?)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build ExcaliDrawio")
        .run(|app_handle, event| match event {
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Opened { urls } => {
                let paths = urls
                    .iter()
                    .filter_map(|url| url.to_file_path().ok())
                    .filter_map(|path| normalize_existing_file(&path))
                    .collect();
                queue_open_paths(app_handle, paths);
            }
            // Clicking the Dock icon after the last window was hidden reopens it.
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen {
                has_visible_windows: false,
                ..
            } => {
                focus_main_window(app_handle);
            }
            _ => {
                let _ = app_handle;
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn os(args: &[&str]) -> Vec<OsString> {
        args.iter().map(OsString::from).collect()
    }

    #[test]
    fn collects_only_existing_supported_files_from_args() {
        let dir = tempfile::tempdir().unwrap();
        let exc = dir.path().join("a.excalidraw");
        let dio = dir.path().join("b.DRAWIO");
        let txt = dir.path().join("c.txt");
        let folder = dir.path().join("fake.drawio");
        for file in [&exc, &dio, &txt] {
            fs::write(file, "x").unwrap();
        }
        fs::create_dir(&folder).unwrap();

        let args = vec![
            OsString::from("/usr/bin/excali-drawio"),
            OsString::from("--flag"),
            exc.clone().into_os_string(),
            dio.clone().into_os_string(),
            txt.into_os_string(),
            folder.into_os_string(),
            exc.clone().into_os_string(),
            dir.path().join("missing.drawio").into_os_string(),
        ];
        let paths = collect_open_paths(args, None);
        let expected: Vec<String> = [exc, dio]
            .iter()
            .map(|p| {
                dunce::canonicalize(p)
                    .unwrap()
                    .to_string_lossy()
                    .to_string()
            })
            .collect();
        assert_eq!(paths, expected);
    }

    #[test]
    fn resolves_relative_quoted_and_file_url_arguments() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("with space.drawio");
        fs::write(&file, "<mxfile/>").unwrap();
        let canonical = dunce::canonicalize(&file)
            .unwrap()
            .to_string_lossy()
            .to_string();

        let relative = collect_open_paths(
            os(&["excali-drawio", "\"with space.drawio\""]),
            Some(dir.path()),
        );
        assert_eq!(relative, vec![canonical.clone()]);

        let file_url = url::Url::from_file_path(&file).unwrap().to_string();
        let from_url = collect_open_paths(os(&["excali-drawio", &file_url]), None);
        assert_eq!(from_url, vec![canonical]);
    }
}
