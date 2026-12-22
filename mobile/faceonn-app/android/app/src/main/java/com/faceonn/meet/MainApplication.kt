package com.faceonn.meet

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.oney.WebRTCModule.WebRTCModuleOptions
import org.webrtc.Logging

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Autolinked packages including @jitsi/react-native-sdk
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    val options = WebRTCModuleOptions.getInstance()
    options.enableMediaProjectionService = true
    options.loggingSeverity = Logging.Severity.LS_ERROR
    loadReactNative(this)
  }
}
