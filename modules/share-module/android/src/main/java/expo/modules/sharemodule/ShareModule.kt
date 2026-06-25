package expo.modules.sharemodule

import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicReference

class ShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareModule")

    AsyncFunction("getSharedUrl") {
      val url = consumePendingUrl()
      if (BuildConfig.DEBUG) Log.d("ShareModule", "getSharedUrl url=$url")
      url
    }

    AsyncFunction("finishShare") {
      val activity = appContext.currentActivity
      if (BuildConfig.DEBUG) Log.d("ShareModule", "finishShare currentActivity=$activity")
      activity?.runOnUiThread { activity.finish() }
    }
  }

  companion object {
    private val pendingUrlRef = AtomicReference<String?>(null)

    @JvmStatic
    var pendingUrl: String?
      get() = pendingUrlRef.get()
      set(value) { pendingUrlRef.set(value) }

    @JvmStatic
    fun consumePendingUrl(): String? = pendingUrlRef.getAndSet(null)
  }
}
