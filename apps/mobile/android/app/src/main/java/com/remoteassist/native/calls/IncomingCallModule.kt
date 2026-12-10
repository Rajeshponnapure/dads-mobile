package com.remoteassist.native.calls

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class IncomingCallModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    init {
        instance = this
    }

    override fun getName(): String = "IncomingCallModule"

    @ReactMethod
    fun startRinging(callId: String, callerName: String, callType: String, promise: Promise) {
        try {
            IncomingCallRingingManager.startIncomingCall(
                context = reactContext,
                callId = callId,
                callerName = callerName,
                callType = callType,
                showFullScreenNotification = false
            )
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RING_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopRinging(promise: Promise) {
        try {
            IncomingCallRingingManager.stopIncomingCall(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_RING_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun consumePendingCallAction(promise: Promise) {
        val pending = synchronized(lock) {
            val prefs = reactContext.getSharedPreferences("remote_assist_call", Context.MODE_PRIVATE)
            var resolved = pendingAction
            pendingAction = null
            if (resolved == null) {
                val action = prefs.getString("action", null)
                val callId = prefs.getString("callId", null)
                val callerName = prefs.getString("callerName", null) ?: "Trusted Contact"
                val callType = prefs.getString("callType", null) ?: "audio"
                val recordedAt = prefs.getLong("recordedAt", 0L)
                if (action != null && callId != null && System.currentTimeMillis() - recordedAt < 50_000L) {
                    resolved = PendingCallAction(action, callId, callerName, callType)
                }
            }
            prefs.edit().clear().apply()
            resolved
        }
        if (pending == null) {
            promise.resolve(null)
            return
        }
        val map: WritableMap = Arguments.createMap().apply {
            putString("action", pending.action)
            putString("callId", pending.callId)
            putString("callerName", pending.callerName)
            putString("callType", pending.callType)
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun canUseFullScreenIntent(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            promise.resolve(nm.canUseFullScreenIntent())
        } else {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun openFullScreenIntentSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                    data = Uri.fromParts("package", reactContext.packageName, null)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    private fun emitAction(data: PendingCallAction): Boolean {
        if (!reactContext.hasActiveReactInstance()) return false
        val params = Arguments.createMap().apply {
            putString("action", data.action)
            putString("callId", data.callId)
            putString("callerName", data.callerName)
            putString("callType", data.callType)
        }
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("IncomingCallNativeAction", params)
        return true
    }

    data class PendingCallAction(
        val action: String,
        val callId: String,
        val callerName: String,
        val callType: String
    )

    companion object {
        private val lock = Any()

        @Volatile
        private var pendingAction: PendingCallAction? = null

        @Volatile
        private var instance: IncomingCallModule? = null

        fun recordNativeAction(
            action: String,
            callId: String,
            callerName: String,
            callType: String,
            context: Context? = null
        ) {
            val data = PendingCallAction(action, callId, callerName, callType)
            val emitted = instance?.emitAction(data) ?: false
            synchronized(lock) {
                if (emitted) {
                    // Already delivered live to React Native JS; clear pending to avoid duplicate ACCEPT calls
                    pendingAction = null
                    context?.getSharedPreferences("remote_assist_call", Context.MODE_PRIVATE)?.edit()?.clear()?.apply()
                } else {
                    pendingAction = data
                    context?.getSharedPreferences("remote_assist_call", Context.MODE_PRIVATE)
                        ?.edit()
                        ?.putString("action", action)
                        ?.putString("callId", callId)
                        ?.putString("callerName", callerName)
                        ?.putString("callType", callType)
                        ?.putLong("recordedAt", System.currentTimeMillis())
                        ?.apply()
                }
            }
        }
    }
}
