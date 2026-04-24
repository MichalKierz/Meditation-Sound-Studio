#[cfg(windows)]
use std::time::Duration;

#[cfg(windows)]
const CLOSE_SUBCLASS_ID: usize = 0x554d_4e47_434c_4f53;

#[cfg(windows)]
pub fn install_for_main_window(app: &tauri::AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        for _ in 0..80 {
            let (tx, rx) = std::sync::mpsc::channel();
            let scheduled = app.run_on_main_thread(move || {
                let _ = tx.send(install_now());
            });

            if scheduled.is_ok()
                && rx
                    .recv_timeout(Duration::from_millis(500))
                    .unwrap_or(false)
            {
                return;
            }

            std::thread::sleep(Duration::from_millis(100));
        }
    });
}

#[cfg(windows)]
fn install_now() -> bool {
    // Tauri's raw handle can be unavailable early in startup, while Windows
    // already exposes the top-level Tao window. Enumerating the process windows
    // makes the close fallback bind to the same HWND the title-bar X uses.
    let mut state = EnumInstallState {
        process_id: std::process::id(),
        installed_count: 0,
    };

    unsafe {
        let enum_result = windows::Win32::UI::WindowsAndMessaging::EnumWindows(
            Some(enum_window_for_close_subclass),
            windows::Win32::Foundation::LPARAM(&mut state as *mut EnumInstallState as isize),
        );
        enum_result.is_ok() && state.installed_count > 0
    }
}

#[cfg(windows)]
struct EnumInstallState {
    process_id: u32,
    installed_count: usize,
}

#[cfg(windows)]
unsafe extern "system" fn enum_window_for_close_subclass(
    hwnd: windows::Win32::Foundation::HWND,
    lparam: windows::Win32::Foundation::LPARAM,
) -> windows::core::BOOL {
    use windows::Win32::UI::{
        Shell::SetWindowSubclass,
        WindowsAndMessaging::{GetWindowThreadProcessId, IsWindowVisible},
    };

    let state = &mut *(lparam.0 as *mut EnumInstallState);
    let mut window_process_id = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut window_process_id));

    if window_process_id == state.process_id && IsWindowVisible(hwnd).as_bool() {
        if SetWindowSubclass(hwnd, Some(close_subclass_proc), CLOSE_SUBCLASS_ID, 0).as_bool() {
            state.installed_count += 1;
        }
    }

    true.into()
}

#[cfg(not(windows))]
pub fn install_for_main_window(_app: &tauri::AppHandle) {}

#[cfg(windows)]
unsafe extern "system" fn close_subclass_proc(
    hwnd: windows::Win32::Foundation::HWND,
    message: u32,
    wparam: windows::Win32::Foundation::WPARAM,
    lparam: windows::Win32::Foundation::LPARAM,
    _subclass_id: usize,
    _ref_data: usize,
) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::UI::{
        Shell::{DefSubclassProc, RemoveWindowSubclass},
        WindowsAndMessaging::{SC_CLOSE, WM_CLOSE, WM_DESTROY, WM_NCDESTROY, WM_SYSCOMMAND},
    };

    match message {
        WM_CLOSE => {
            let _ = RemoveWindowSubclass(hwnd, Some(close_subclass_proc), CLOSE_SUBCLASS_ID);
            std::process::exit(0);
        }
        WM_SYSCOMMAND if (wparam.0 as u32 & 0xfff0) == SC_CLOSE => {
            let _ = RemoveWindowSubclass(hwnd, Some(close_subclass_proc), CLOSE_SUBCLASS_ID);
            std::process::exit(0);
        }
        WM_DESTROY | WM_NCDESTROY => {
            let _ = RemoveWindowSubclass(hwnd, Some(close_subclass_proc), CLOSE_SUBCLASS_ID);
            DefSubclassProc(hwnd, message, wparam, lparam)
        }
        _ => DefSubclassProc(hwnd, message, wparam, lparam),
    }
}
