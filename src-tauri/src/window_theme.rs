//! Keeps the native window frame in the app's theme rather than the system's.

/// Light or dark caption buttons on every desktop, and on Windows 11 the
/// title bar in the app's own background instead of the accent colour.
///
/// A forced theme is also what the webview reports as the system's, so an app
/// that follows the system must not force the theme it is showing.
pub fn apply(window: &tauri::WebviewWindow, dark: bool, follow_system: bool) {
    let theme = if dark {
        tauri::Theme::Dark
    } else {
        tauri::Theme::Light
    };
    let _ = window.set_theme((!follow_system).then_some(theme));
    #[cfg(windows)]
    caption::paint(window, dark);
}

#[cfg(windows)]
mod caption {
    use windows::Win32::Foundation::COLORREF;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
    };

    /// A `0x00BBGGRR` colour from `0xRRGGBB`.
    const fn color(rgb: u32) -> COLORREF {
        COLORREF((rgb & 0xff) << 16 | (rgb & 0xff00) | (rgb >> 16) & 0xff)
    }

    pub fn paint(window: &tauri::WebviewWindow, dark: bool) {
        let Ok(hwnd) = window.hwnd() else { return };
        // Background, border and foreground of each theme in `src/index.css`.
        let (caption, border, text) = if dark {
            (0x0a0a0c, 0x27272a, 0xf4f4f5)
        } else {
            (0xfafafa, 0xe4e4e7, 0x18181b)
        };
        // Windows 10 knows none of these attributes and refuses them; the
        // frame keeps the system colours there.
        for (attribute, rgb) in [
            (DWMWA_CAPTION_COLOR, caption),
            (DWMWA_BORDER_COLOR, border),
            (DWMWA_TEXT_COLOR, text),
        ] {
            let value = color(rgb);
            // SAFETY: `value` outlives the call and its size is passed with it.
            unsafe {
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    attribute,
                    (&raw const value).cast(),
                    size_of::<COLORREF>() as u32,
                );
            }
        }
    }
}
