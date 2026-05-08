package com.save.linkverse

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MoveToBackModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "MoveToBack"

  @ReactMethod
  fun moveToBack() {
    currentActivity?.moveTaskToBack(true)
  }
}
