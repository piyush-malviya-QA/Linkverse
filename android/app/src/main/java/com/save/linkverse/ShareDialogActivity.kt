package com.save.linkverse

import android.content.Intent
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper
import expo.modules.splashscreen.SplashScreenManager

class ShareDialogActivity : ReactActivity() {
    override fun getMainComponentName() = "quicksaveEntry"

    override fun onCreate(savedInstanceState: Bundle?) {
        // Theme.App.SplashScreen is not Theme.AppCompat-derived. Registering
        // the splash swaps it to AppTheme before ReactActivity (which extends
        // AppCompatActivity) calls setContentView, avoiding
        // IllegalStateException: You need to use a Theme.AppCompat theme.
        SplashScreenManager.registerOnActivity(this)

        val text = intent?.getStringExtra(Intent.EXTRA_TEXT) ?: ""
        val subject = intent?.getStringExtra(Intent.EXTRA_SUBJECT) ?: ""
        val raw = if (text.isNotBlank()) text else subject
        if (raw.isNotBlank()) {
            expo.modules.sharemodule.ShareModule.pendingUrl = raw.trim()
        }
        if (BuildConfig.DEBUG) {
            android.util.Log.d(
                "ShareDialog",
                "onCreate hash=${hashCode()} pendingUrl=${expo.modules.sharemodule.ShareModule.pendingUrl}"
            )
        }

        super.onCreate(null)
    }

    override fun createReactActivityDelegate(): ReactActivityDelegate {
        return ReactActivityDelegateWrapper(
            this,
            BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
            object : DefaultReactActivityDelegate(
                this,
                mainComponentName,
                fabricEnabled
            ) {}
        )
    }
}
