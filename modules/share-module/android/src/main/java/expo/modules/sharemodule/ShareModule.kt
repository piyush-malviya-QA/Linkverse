package expo.modules.sharemodule

import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareModule")

    AsyncFunction("getSharedUrl") {
      val url = pendingUrl
      pendingUrl = null
      Log.d("ShareModule", "getSharedUrl url=$url")
      url
    }

    AsyncFunction("finishShare") {
      val activity = appContext.currentActivity
      Log.d("ShareModule", "finishShare currentActivity=$activity")
      activity?.runOnUiThread { activity.finish() }
    }
  }

  companion object {
    @Volatile
    @JvmStatic
    var pendingUrl: String? = null
  }
}
