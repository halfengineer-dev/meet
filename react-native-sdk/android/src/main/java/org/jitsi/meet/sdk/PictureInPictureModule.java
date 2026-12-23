/*
 * Copyright @ 2017-present 8x8, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

package org.jitsi.meet.sdk;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AppOpsManager;
import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Process;
import android.util.Rational;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.module.annotations.ReactModule;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import org.jitsi.meet.sdk.log.JitsiMeetLogger;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static android.content.Context.ACTIVITY_SERVICE;

@ReactModule(name = PictureInPictureModule.NAME)
public class PictureInPictureModule extends ReactContextBaseJavaModule implements LifecycleEventListener {

    public static final String NAME = "PictureInPicture";
    private static final String TAG = NAME;
    private static final String ACTION_PIP_CONTROL = "org.jitsi.meet.sdk.PIP_CONTROL";
    private static final String EXTRA_ACTION_TYPE = "action";
    private static final String EVENT_PIP_MODE_CHANGED = "onPictureInPictureModeChanged";
    private static final String EVENT_PIP_ACTION = "onPictureInPictureAction";

    private static WeakReference<PictureInPictureModule> activeModuleRef = new WeakReference<>(null);

    private static boolean isSupported;
    private volatile boolean isEnabled = false;
    private volatile boolean autoEnterEnabled = true;
    private volatile boolean audioMuted = false;
    private volatile Rational customAspectRatio = null;
    private BroadcastReceiver pipActionReceiver;

    public PictureInPictureModule(ReactApplicationContext reactContext) {
        super(reactContext);
        activeModuleRef = new WeakReference<>(this);

        ActivityManager am = (ActivityManager) reactContext.getSystemService(ACTIVITY_SERVICE);
        boolean hasPipFeature = reactContext.getPackageManager()
            .hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
        boolean lowRam = am != null && am.isLowRamDevice();

        isSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && hasPipFeature && !lowRam;
        reactContext.addLifecycleEventListener(this);
        registerPipActionReceiver(reactContext);
    }

    public static void triggerAutoEnter(Activity activity) {
        PictureInPictureModule instance = activeModuleRef.get();
        if (instance == null || !instance.isEnabled || !instance.autoEnterEnabled) {
            return;
        }
        try {
            instance.enterPictureInPictureInternal(activity, null);
        } catch (RuntimeException e) {
            JitsiMeetLogger.w(TAG + " Auto PiP skipped on user leave", e);
        }
    }

    public static void notifyPipModeChanged(boolean isInPictureInPictureMode) {
        PictureInPictureModule instance = activeModuleRef.get();
        if (instance == null) {
            return;
        }
        WritableMap params = Arguments.createMap();
        params.putBoolean("isInPictureInPictureMode", isInPictureInPictureMode);
        instance.emitEvent(EVENT_PIP_MODE_CHANGED, params);
    }

    private void emitEvent(String eventName, WritableMap params) {
        ReactApplicationContext ctx = getReactApplicationContext();
        if (ctx != null && ctx.hasActiveReactInstance()) {
            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                .emit(eventName, params);
        }
    }

    private void registerPipActionReceiver(ReactApplicationContext ctx) {
        if (pipActionReceiver != null) {
            return;
        }
        pipActionReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || !ACTION_PIP_CONTROL.equals(intent.getAction())) {
                    return;
                }
                String actionType = intent.getStringExtra(EXTRA_ACTION_TYPE);
                if (actionType == null) {
                    return;
                }
                WritableMap map = Arguments.createMap();
                map.putString("action", actionType);
                emitEvent(EVENT_PIP_ACTION, map);
            }
        };
        IntentFilter filter = new IntentFilter(ACTION_PIP_CONTROL);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ctx.registerReceiver(pipActionReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            ctx.registerReceiver(pipActionReceiver, filter);
        }
    }

    private boolean isPipAllowedByUser(Activity activity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity == null) {
            return false;
        }
        try {
            AppOpsManager appOps = (AppOpsManager) activity.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) {
                return true;
            }
            int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_PICTURE_IN_PICTURE, Process.myUid(), activity.getPackageName())
                : appOps.checkOpNoThrow(AppOpsManager.OPSTR_PICTURE_IN_PICTURE, Process.myUid(), activity.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED || mode == AppOpsManager.MODE_DEFAULT;
        } catch (Exception e) {
            return true;
        }
    }

    private PictureInPictureParams buildPipParams(Activity activity) {
        int orientation = activity.getResources().getConfiguration().orientation;
        Rational defaultAspect = orientation == Configuration.ORIENTATION_LANDSCAPE
            ? new Rational(16, 9)
            : new Rational(9, 16);
        Rational aspect = customAspectRatio != null ? customAspectRatio : defaultAspect;

        PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
            .setAspectRatio(aspect);

        List<RemoteAction> actions = new ArrayList<>();
        int micIconRes = android.R.drawable.ic_btn_speak_now;
        int endIconRes = android.R.drawable.ic_menu_close_clear_cancel;

        Intent muteIntent = new Intent(ACTION_PIP_CONTROL)
            .setPackage(activity.getPackageName())
            .putExtra(EXTRA_ACTION_TYPE, "toggleAudio");
        PendingIntent mutePending = PendingIntent.getBroadcast(
            activity,
            101,
            muteIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        actions.add(new RemoteAction(
            Icon.createWithResource(activity, micIconRes),
            audioMuted ? "Unmute" : "Mute",
            audioMuted ? "Unmute microphone" : "Mute microphone",
            mutePending
        ));

        Intent hangupIntent = new Intent(ACTION_PIP_CONTROL)
            .setPackage(activity.getPackageName())
            .putExtra(EXTRA_ACTION_TYPE, "hangup");
        PendingIntent hangupPending = PendingIntent.getBroadcast(
            activity,
            102,
            hangupIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        actions.add(new RemoteAction(
            Icon.createWithResource(activity, endIconRes),
            "Leave",
            "Leave meeting",
            hangupPending
        ));

        builder.setActions(actions);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setAutoEnterEnabled(isEnabled && autoEnterEnabled);
            builder.setSeamlessResizeEnabled(true);
        }

        return builder.build();
    }

    private void syncActivityPipParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return;
        }
        Activity activity = getCurrentActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        UiThreadUtil.runOnUiThread(() -> {
            try {
                if (isSupported && isPipAllowedByUser(activity)) {
                    activity.setPictureInPictureParams(buildPipParams(activity));
                }
            } catch (Exception e) {
                JitsiMeetLogger.w(TAG + " Failed updating PiP params", e);
            }
        });
    }

    @Override
    public Map<String, Object> getConstants() {
        Map<String, Object> constants = new HashMap<>();
        constants.put("SUPPORTED", isSupported);
        return constants;
    }

    public void enterPictureInPicture() {
        enterPictureInPictureInternal(getCurrentActivity(), null);
    }

    private void enterPictureInPictureInternal(Activity currentActivity, Promise promise) {
        if (!isEnabled) {
            if (promise != null) {
                promise.resolve(false);
            }
            return;
        }

        if (!isSupported) {
            if (promise != null) {
                promise.reject("PIP_UNSUPPORTED", "Picture-in-Picture is not supported on this device");
            }
            return;
        }

        if (currentActivity == null || currentActivity.isFinishing() || currentActivity.isDestroyed()) {
            if (promise != null) {
                promise.reject("NO_ACTIVITY", "No active window for Picture-in-Picture");
            }
            return;
        }

        if (!isPipAllowedByUser(currentActivity)) {
            if (promise != null) {
                promise.reject("PIP_DISABLED_BY_SYSTEM", "Picture-in-Picture is disabled in Android system settings");
            }
            return;
        }

        UiThreadUtil.runOnUiThread(() -> {
            try {
                if (currentActivity.isInPictureInPictureMode()) {
                    if (promise != null) {
                        promise.resolve(true);
                    }
                    return;
                }
                JitsiMeetLogger.i(TAG + " Entering Picture-in-Picture");
                boolean entered = currentActivity.enterPictureInPictureMode(buildPipParams(currentActivity));
                if (promise != null) {
                    promise.resolve(entered);
                }
            } catch (RuntimeException re) {
                JitsiMeetLogger.w(TAG + " Failed entering Picture-in-Picture", re);
                if (promise != null) {
                    promise.reject("PIP_FAILED", re.getMessage(), re);
                }
            }
        });
    }

    @ReactMethod
    public void enterPictureInPicture(Promise promise) {
        enterPictureInPictureInternal(getCurrentActivity(), promise);
    }

    @ReactMethod
    public void setPictureInPictureEnabled(Boolean enabled) {
        this.isEnabled = Boolean.TRUE.equals(enabled);
        syncActivityPipParams();
    }

    @ReactMethod
    public void setAutoEnterEnabled(Boolean enabled) {
        this.autoEnterEnabled = Boolean.TRUE.equals(enabled);
        syncActivityPipParams();
    }

    @ReactMethod
    public void setAudioMutedState(Boolean muted) {
        this.audioMuted = Boolean.TRUE.equals(muted);
        syncActivityPipParams();
    }

    /**
     * Dynamically updates the PiP window aspect ratio from the active stage video or
     * screenshare dimensions, clamped within Android's legal [0.42, 2.38] bounds.
     */
    @ReactMethod
    public void setAspectRatio(int width, int height) {
        if (width <= 0 || height <= 0) {
            this.customAspectRatio = null;
            syncActivityPipParams();
            return;
        }

        double ratio = (double) width / (double) height;
        double minRatio = 0.42;
        double maxRatio = 2.38;
        int scaledWidth = width;
        int scaledHeight = height;

        if (ratio < minRatio) {
            scaledWidth = 420;
            scaledHeight = 1000;
        } else if (ratio > maxRatio) {
            scaledWidth = 2380;
            scaledHeight = 1000;
        }

        this.customAspectRatio = new Rational(scaledWidth, scaledHeight);
        syncActivityPipParams();
    }

    @ReactMethod
    public void isSupportedByDevice(Promise promise) {
        Activity activity = getCurrentActivity();
        promise.resolve(isSupported && isPipAllowedByUser(activity));
    }

    public boolean isPictureInPictureSupported() {
        return isSupported;
    }

    @Override
    public void onHostResume() {
        syncActivityPipParams();
    }

    @Override
    public void onHostPause() {
        // Keep active PiP session alive across pause.
    }

    @Override
    public void onHostDestroy() {
        // Handled cleanly in invalidate().
    }

    @Override
    public void invalidate() {
        ReactApplicationContext ctx = getReactApplicationContext();
        if (ctx != null && pipActionReceiver != null) {
            try {
                ctx.unregisterReceiver(pipActionReceiver);
            } catch (Exception ignored) {
                // Already unregistered
            }
            pipActionReceiver = null;
        }
        customAspectRatio = null;
        super.invalidate();
    }

    @NonNull
    @Override
    public String getName() {
        return NAME;
    }
}
