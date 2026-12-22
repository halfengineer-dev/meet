# Faceonn Mobile Release ProGuard / R8 Rules
-keepattributes *Annotation*
-keepattributes SourceFile,LineNumberTable
-keep public class * extends java.lang.Exception

# Jitsi Meet React Native SDK & WebRTC
-keep class org.jitsi.meet.sdk.** { *; }
-keep class org.webrtc.** { *; }
-keep class com.oney.WebRTCModule.** { *; }

# Notifee, MMKV, Keychain, Worklets
-keep class app.notifee.** { *; }
-keep class com.tencent.mmkv.** { *; }
-keep class com.oblador.keychain.** { *; }
-keep class com.worklets.** { *; }

-dontwarn kotlinx.parcelize.Parcelize
-dontwarn okhttp3.**
-dontwarn okio.**
