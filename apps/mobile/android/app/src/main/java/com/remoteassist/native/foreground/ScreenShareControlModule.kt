package com.remoteassist.native.foreground

import android.content.Intent
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class ScreenShareControlModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    init {
        instance = this
    }

    override fun getName(): String = "ScreenShareControlModule"

    @ReactMethod
    fun updateSessionNotification(
        peerName: String,
        voiceActive: Boolean,
        screenActive: Boolean,
        controlActive: Boolean,
        promise: Promise
    ) {
        try {
            if (!voiceActive && !screenActive && !controlActive) {
                reactContext.stopService(Intent(reactContext, SessionForegroundService::class.java))
                promise.resolve(true)
                return
            }
            val intent = Intent(reactContext, SessionForegroundService::class.java).apply {
                action = SessionForegroundService.ACTION_START
                putExtra(SessionForegroundService.EXTRA_PEER_NAME, peerName)
                putExtra(SessionForegroundService.EXTRA_VOICE_ACTIVE, voiceActive)
                putExtra(SessionForegroundService.EXTRA_SCREEN_ACTIVE, screenActive)
                putExtra(SessionForegroundService.EXTRA_CONTROL_ACTIVE, controlActive)
            }
            ContextCompat.startForegroundService(reactContext, intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("FGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopSessionNotification(promise: Promise) {
        try {
            reactContext.stopService(Intent(reactContext, SessionForegroundService::class.java))
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("FGS_STOP_ERROR", e.message, e)
        }
    }

    private fun sendEvent(action: String) {
        if (!reactContext.hasActiveReactInstance()) return
        val params = Arguments.createMap().apply { putString("action", action) }
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("RemoteAssistNotificationAction", params)
    }

    companion object {
        @Volatile
        private var instance: ScreenShareControlModule? = null

        fun emitControlAction(action: String) {
            instance?.sendEvent(action)
        }
    }
}
