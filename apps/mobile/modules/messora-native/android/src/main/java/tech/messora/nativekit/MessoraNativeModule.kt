package tech.messora.nativekit

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.app.LocaleManager
import android.content.Context
import android.os.Build
import android.os.LocaleList
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Native crashes and ANRs for the app's own error reporting (docs/MOBILE.md,
 * "Crash and error reports"), and the per-app language.
 *
 * - Java/Kotlin crashes: an uncaught-exception handler writes the stack to a
 *   file before the default handler ends the process.
 * - Native crashes and ANRs (Android 11+): ApplicationExitInfo at the next
 *   launch; ANRs carry the thread dump.
 * JavaScript takes them with `takeNativeCrashReports()` and sends them with
 * its own queue. Nothing personal is in them.
 */
class MessoraNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MessoraNative")

    OnCreate {
      appContext.reactContext?.applicationContext?.let { CrashStore.install(it) }
    }

    AsyncFunction("takeNativeCrashReports") {
      val context = appContext.reactContext?.applicationContext
        ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      CrashStore.take(context)
    }

    // The app's language in the system settings (Android 13+). null follows
    // the phone again. The activity restarts with it.
    Function("setAppLanguage") { tag: String? ->
      val context = appContext.reactContext?.applicationContext ?: return@Function
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val manager = context.getSystemService(LocaleManager::class.java) ?: return@Function
        val wanted = if (tag.isNullOrEmpty()) LocaleList.getEmptyLocaleList() else LocaleList.forLanguageTags(tag)
        if (manager.applicationLocales != wanted) manager.applicationLocales = wanted
      }
    }
  }
}

private class SkipReport : Exception()

internal object CrashStore {
  private const val FILE = "messora-native-crashes.json"
  private const val PREFS = "messora.crashes"
  private const val SEEN = "seenUntil"
  private const val MAX_REPORTS = 20
  private const val MAX_STACK = 32_000
  @Volatile private var installed = false

  private fun iso(ms: Long): String {
    val f = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
    f.timeZone = TimeZone.getTimeZone("UTC")
    return f.format(Date(ms))
  }

  fun install(context: Context) {
    if (installed) return
    installed = true
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        // A JavaScript fatal is reported by JavaScript itself (js_fatal).
        if (error.javaClass.name.endsWith("JavascriptException")) throw SkipReport()
        val stack = android.util.Log.getStackTraceString(error).take(MAX_STACK)
        append(context, JSONObject()
          .put("kind", "native_crash")
          .put("name", error.javaClass.name.take(200))
          .put("message", (error.message ?: "").take(1000))
          .put("stack", stack)
          .put("occurred_at", iso(System.currentTimeMillis())))
      } catch (_: Throwable) {
      }
      previous?.uncaughtException(thread, error)
    }
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun file(context: Context) = File(context.filesDir, FILE)

  @Synchronized
  private fun read(context: Context): JSONArray =
    try { JSONArray(file(context).readText()) } catch (_: Throwable) { JSONArray() }

  @Synchronized
  private fun append(context: Context, report: JSONObject) {
    val list = read(context)
    list.put(report)
    while (list.length() > MAX_REPORTS) list.remove(0)
    file(context).writeText(list.toString())
  }

  @Synchronized
  fun take(context: Context): List<Map<String, Any?>> {
    collectExitInfo(context)
    val list = read(context)
    file(context).delete()
    val out = mutableListOf<Map<String, Any?>>()
    for (i in 0 until list.length()) {
      val o = list.optJSONObject(i) ?: continue
      val map = mutableMapOf<String, Any?>()
      for (key in o.keys()) map[key] = o.opt(key)
      out.add(map)
    }
    return out
  }

  /** Native crashes and ANRs since the last look (Android 11+). */
  private fun collectExitInfo(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val manager = context.getSystemService(ActivityManager::class.java) ?: return
    val prefs = prefs(context)
    val seen = prefs.getLong(SEEN, 0L)
    var newest = seen
    val infos = try {
      manager.getHistoricalProcessExitReasons(context.packageName, 0, 10)
    } catch (_: Throwable) {
      return
    }
    for (info in infos) {
      if (info.timestamp <= seen) continue
      newest = maxOf(newest, info.timestamp)
      val kind = when (info.reason) {
        ApplicationExitInfo.REASON_ANR -> "anr"
        ApplicationExitInfo.REASON_CRASH_NATIVE -> "native_crash"
        else -> null
      } ?: continue
      var stack = ""
      if (info.reason == ApplicationExitInfo.REASON_ANR) {
        stack = try {
          info.traceInputStream?.bufferedReader()?.use { r ->
            val text = StringBuilder()
            var line = r.readLine()
            while (line != null && text.length < MAX_STACK) {
              text.append(line).append('\n')
              line = r.readLine()
            }
            text.toString()
          } ?: ""
        } catch (_: Throwable) {
          ""
        }
      }
      append(context, JSONObject()
        .put("kind", kind)
        .put("name", if (kind == "anr") "ApplicationNotResponding" else "NativeCrash")
        .put("message", (info.description ?: "").take(1000))
        .put("stack", stack.take(MAX_STACK))
        .put("occurred_at", iso(info.timestamp)))
    }
    if (newest > seen) prefs.edit().putLong(SEEN, newest).apply()
  }
}
