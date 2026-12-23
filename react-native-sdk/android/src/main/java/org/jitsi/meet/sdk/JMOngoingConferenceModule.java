package org.jitsi.meet.sdk;

import static android.Manifest.permission.POST_NOTIFICATIONS;
import static android.Manifest.permission.RECORD_AUDIO;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.facebook.react.ReactActivity;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.module.annotations.ReactModule;
import com.facebook.react.modules.core.PermissionListener;

import org.jitsi.meet.sdk.log.JitsiMeetLogger;

import java.util.ArrayList;
import java.util.List;

/**
 * Launches/stops the ongoing-conference foreground service safely on Android 8-15
 * without blocking call continuity when optional notification permissions are denied.
 */
@ReactModule(name = JMOngoingConferenceModule.NAME)
class JMOngoingConferenceModule extends ReactContextBaseJavaModule {

    public static final String NAME = "JMOngoingConference";

    private static final int PERMISSIONS_REQUEST_CODE = 0x4A4D;

    public JMOngoingConferenceModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    private boolean hasRecordAudioPermission(Context context) {
        return ContextCompat.checkSelfPermission(context, RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED;
    }

    @ReactMethod
    public void launch() {
        Context context = getReactApplicationContext();

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JMOngoingConferenceService.launch(context);
            JitsiMeetLogger.i(NAME + " launch");
            return;
        }

        boolean hasAudio = hasRecordAudioPermission(context);
        boolean hasNotif = ContextCompat.checkSelfPermission(context, POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;

        // Always start the foreground service immediately on call join so Android
        // keeps media playback / session alive during backgrounding, even if audio or
        // notification permissions are pending; relaunch once permissions complete to
        // add MICROPHONE FGS capability when RECORD_AUDIO is granted.
        JMOngoingConferenceService.launch(context);

        if (hasAudio && hasNotif) {
            return;
        }

        Activity currentActivity = getCurrentActivity();
        if (!(currentActivity instanceof ReactActivity)) {
            return;
        }

        List<String> missing = new ArrayList<>();
        if (!hasNotif) {
            missing.add(POST_NOTIFICATIONS);
        }
        if (!hasAudio) {
            missing.add(RECORD_AUDIO);
        }

        ReactActivity reactActivity = (ReactActivity) currentActivity;
        PermissionListener listener = (requestCode, permissions, grantResults) -> {
            if (hasRecordAudioPermission(context)) {
                JMOngoingConferenceService.launch(context);
            } else {
                JitsiMeetLogger.w(NAME + " Audio permission denied; skipping microphone FGS");
            }
            return true;
        };

        try {
            reactActivity.requestPermissions(
                missing.toArray(new String[0]),
                PERMISSIONS_REQUEST_CODE,
                listener
            );
        } catch (Exception e) {
            JitsiMeetLogger.w(NAME + " Non-fatal permission request error", e);
        }
    }

    @ReactMethod
    public void abort() {
        Context context = getReactApplicationContext();
        JMOngoingConferenceService.abort(context);
        JitsiMeetLogger.i(NAME + " abort");
    }

    @Override
    public String getName() {
        return NAME;
    }
}
