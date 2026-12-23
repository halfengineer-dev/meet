package com.faceonn.meet

import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import org.jitsi.meet.sdk.PictureInPictureModule

class MainActivity : ReactActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(R.style.AppTheme)
    val i18nPrefs = getSharedPreferences("com.facebook.react.modules.i18nmanager.I18nUtil", MODE_PRIVATE)
    val explicitRtl = i18nPrefs.getBoolean("RCTI18nUtil_forceRTL", false)
    val i18nUtil = com.facebook.react.modules.i18nmanager.I18nUtil.getInstance()
    i18nUtil.allowRTL(this, explicitRtl)
    i18nUtil.forceRTL(this, explicitRtl)
    // Pass null to prevent react-native-screens fragment state restoration crash
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "Faceonn"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
  }

  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    PictureInPictureModule.triggerAutoEnter(this)
  }

  override fun onPictureInPictureModeChanged(
    isInPictureInPictureMode: Boolean,
    newConfig: Configuration
  ) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    PictureInPictureModule.notifyPipModeChanged(isInPictureInPictureMode)
  }
}
