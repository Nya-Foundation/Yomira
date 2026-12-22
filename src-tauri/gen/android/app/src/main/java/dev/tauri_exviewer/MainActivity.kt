package dev.tauri_exviewer

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import java.util.concurrent.atomic.AtomicReference

class MainActivity : TauriActivity() {
  private var webView: WebView? = null
  private val link = AtomicReference<String?>()

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // The sign-in window is a web view of this activity too, and shows a remote page.
    if ((webView as RustWebView).id == "main") {
      this.webView = webView
      webView.addJavascriptInterface(Bridge(), "YomiraAndroid")
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript(
          "!window.dispatchEvent(new Event('yomira:back', {cancelable: true}))"
        ) { handled ->
          if (handled != "true") {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
          }
        }
      }
    })
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    // Coming back through the recent-apps list repeats the intent that first opened the app.
    val reopened = savedInstanceState != null ||
      (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    if (!reopened) link.set(linkIn(intent))
    super.onCreate(savedInstanceState)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    link.set(linkIn(intent) ?: return)
    webView?.evaluateJavascript("window.dispatchEvent(new Event('yomira:open'))", null)
  }

  private fun linkIn(intent: Intent): String? = when (intent.action) {
    Intent.ACTION_VIEW -> intent.dataString
    Intent.ACTION_SEND -> intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
    else -> null
  }

  /** Typed for the page in src/lib/android.ts. */
  inner class Bridge {
    @JavascriptInterface
    fun takeLink(): String? = link.getAndSet(null)

    @JavascriptInterface
    fun share(url: String, title: String) {
      val send = Intent(Intent.ACTION_SEND)
        .setType("text/plain")
        .putExtra(Intent.EXTRA_TEXT, url)
        .putExtra(Intent.EXTRA_SUBJECT, title)
      startActivity(Intent.createChooser(send, null))
    }

    @JavascriptInterface
    fun browse(url: String) {
      // Matching on a bare http address leaves only browsers, not this app's own link filter.
      val browser = Intent(Intent.ACTION_VIEW, Uri.fromParts("http", "", null))
        .addCategory(Intent.CATEGORY_BROWSABLE)
      val view = Intent(Intent.ACTION_VIEW, Uri.parse(url))
      view.selector = browser
      startActivity(view)
    }

    @JavascriptInterface
    fun hideInRecents(hide: Boolean) = runOnUiThread {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        setRecentsScreenshotEnabled(!hide)
      } else if (hide) {
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
      } else {
        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
    }
  }
}
