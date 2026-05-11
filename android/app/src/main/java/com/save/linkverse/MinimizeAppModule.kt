package com.save.linkverse

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MinimizeAppModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "MinimizeApp"

  @ReactMethod
  fun minimize() {
    reactContext.currentActivity?.moveTaskToBack(true)
  }
}
