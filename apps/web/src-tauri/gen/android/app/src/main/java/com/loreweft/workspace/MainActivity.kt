package com.loreweft.workspace

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  private val prefsName = "loreweft_ui_prefs"
  private val keyIsLight = "is_light_theme"
  private val keyBgHex = "theme_bg_hex"

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val lp = window.attributes
      lp.layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      } else {
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
      window.attributes = lp
    }

    @Suppress("DEPRECATION")
    window.statusBarColor = Color.TRANSPARENT
    @Suppress("DEPRECATION")
    window.navigationBarColor = Color.TRANSPARENT
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false
    }

    val prefs = getSharedPreferences(prefsName, Context.MODE_PRIVATE)
    val savedLight = prefs.getBoolean(keyIsLight, false)
    val savedBg = prefs.getString(keyBgHex, "#1B1816") ?: "#1B1816"
    applySystemBarTheme(savedLight, savedBg)

    val content = findViewById<View>(android.R.id.content)
    if (content != null) {
      ViewCompat.setOnApplyWindowInsetsListener(content) { v, windowInsets ->
        val bars = windowInsets.getInsets(
          WindowInsetsCompat.Type.systemBars()
            or WindowInsetsCompat.Type.displayCutout()
            or WindowInsetsCompat.Type.ime()
        )
        v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
        windowInsets
      }
      ViewCompat.requestApplyInsets(content)
    }

    content?.post { attachJsBridge(content) }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(AndroidBridge(), "LoreweftAndroid")
  }

  private fun attachJsBridge(root: View) {
    val wv = findWebView(root)
    wv?.addJavascriptInterface(AndroidBridge(), "LoreweftAndroid")
  }

  private fun findWebView(view: View): WebView? {
    if (view is WebView) return view
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) {
        val found = findWebView(view.getChildAt(i))
        if (found != null) return found
      }
    }
    return null
  }

  private fun applySystemBarTheme(isLight: Boolean, bgHex: String) {
    getSharedPreferences(prefsName, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(keyIsLight, isLight)
      .putString(keyBgHex, bgHex)
      .apply()

    val parsedColor = try {
      Color.parseColor(bgHex)
    } catch (_: Exception) {
      if (isLight) Color.parseColor("#FAF9F7") else Color.parseColor("#1B1816")
    }

    val decor = window.decorView
    decor.setBackgroundColor(parsedColor)
    findViewById<View>(android.R.id.content)?.setBackgroundColor(parsedColor)

    val controller = WindowCompat.getInsetsController(window, decor)
    controller.isAppearanceLightStatusBars = isLight
    controller.isAppearanceLightNavigationBars = isLight
  }

  inner class AndroidBridge {
    @JavascriptInterface
    fun setSystemBarTheme(isLight: Boolean, bgHex: String) {
      runOnUiThread {
        applySystemBarTheme(isLight, bgHex)
      }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String) {
      runOnUiThread {
        try {
          val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addCategory(Intent.CATEGORY_BROWSABLE)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          startActivity(intent)
        } catch (err: Exception) {
          android.util.Log.e("LoreweftAndroid", "Failed to open external URL: $url", err)
          try {
            startActivity(Intent.createChooser(Intent(Intent.ACTION_VIEW, Uri.parse(url)), "Open in browser"))
          } catch (fallbackErr: Exception) {
            android.util.Log.e("LoreweftAndroid", "Chooser fallback failed for URL: $url", fallbackErr)
          }
        }
      }
    }

    @JavascriptInterface
    fun copyText(text: String) {
      runOnUiThread {
        try {
          val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
          cm.setPrimaryClip(ClipData.newPlainText("Loreweft", text))
        } catch (_: Exception) {
        }
      }
    }
  }
}
