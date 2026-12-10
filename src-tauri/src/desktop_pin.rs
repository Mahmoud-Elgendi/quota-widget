pub fn apply(window: &tauri::WebviewWindow) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::*;
        let raw = window.hwnd().map_err(|e| e.to_string())?;
        let hwnd = HWND(raw.0);
        // SAFETY: handle belongs to this live Tauri window; no ownership transfer.
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            SetWindowLongPtrW(
                hwnd,
                GWL_EXSTYLE,
                (style | WS_EX_TOOLWINDOW.0 as isize) & !(WS_EX_APPWINDOW.0 as isize),
            );
            SetWindowPos(
                hwnd,
                Some(HWND_BOTTOM),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            )
            .map_err(|e| e.to_string())?;
        }
    }
    #[cfg(target_os = "macos")]
    {
        let ptr = window.ns_window().map_err(|e| e.to_string())? as usize;
        window
            .run_on_main_thread(move || {
                // SAFETY: Tauri owns this NSWindow, and this closure runs on the main thread.
                unsafe {
                    let ns = &*(ptr as *const objc2_app_kit::NSWindow);
                    ns.setLevel(-2147483623); // CGWindowLevelForKey(kCGDesktopWindowLevelKey) + 1.
                }
            })
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
