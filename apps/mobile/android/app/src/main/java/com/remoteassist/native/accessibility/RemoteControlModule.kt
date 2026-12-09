package com.remoteassist.native.accessibility

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.abs

/**
 * SEC-RC-01 to SEC-RC-08: Enforces session-specific control consent, allowlist,
 * sequence anti-replay, timestamp freshness, and rate limiting before calling AccessibilityService.
 */
class RemoteControlModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "RemoteControlModule"

    @Volatile
    private var activeSessionId: String? = null

    @Volatile
    private var activeDeviceId: String? = null

    @Volatile
    private var controlConsented: Boolean = false

    private var lastSeq: Long = -1L
    private var sessionClockOffsetMs: Long? = null
    private val recentCommandTimestamps = ArrayDeque<Long>()

    init {
        RemoteControlAccessibilityService.onServiceConnectionChanged = { connected ->
            if (!connected) {
                revokeControlState()
            }
            emitStatusChange(connected)
        }
    }

    @ReactMethod
    fun isAccessibilityEnabled(promise: Promise) {
        promise.resolve(RemoteControlAccessibilityService.isServiceConnected())
    }

    @ReactMethod
    fun setSessionControlConsent(sessionId: String, deviceId: String, enabled: Boolean, promise: Promise) {
        if (enabled && !RemoteControlAccessibilityService.isServiceConnected()) {
            promise.reject("ACCESSIBILITY_DISABLED", "AccessibilityService must be enabled in Android Settings first")
            return
        }
        if (enabled) {
            activeSessionId = sessionId
            activeDeviceId = deviceId
            controlConsented = true
            lastSeq = -1L
            sessionClockOffsetMs = null
            recentCommandTimestamps.clear()
        } else {
            revokeControlState()
        }
        promise.resolve(controlConsented)
    }

    @ReactMethod
    fun dispatchRemoteGesture(command: ReadableMap, promise: Promise) {
        if (!controlConsented) {
            promise.reject("CONSENT_REQUIRED", "Session control consent is not active")
            return
        }
        val service = RemoteControlAccessibilityService.getInstance()
        if (service == null) {
            revokeControlState()
            promise.reject("ACCESSIBILITY_DISCONNECTED", "AccessibilityService is not connected")
            return
        }

        val sessionId = command.getString("sessionId")
        val deviceId = command.getString("deviceId")
        if (sessionId == null || sessionId != activeSessionId || deviceId == null || deviceId != activeDeviceId) {
            promise.reject("SESSION_MISMATCH", "Command session or device mismatch")
            return
        }

        if (!command.hasKey("seq") || !command.hasKey("ts") || !command.hasKey("type") || !command.hasKey("start")) {
            promise.reject("MALFORMED_COMMAND", "Missing required command fields")
            return
        }

        val seq = command.getDouble("seq").toLong()
        if (seq <= lastSeq) {
            promise.reject("REPLAY_REJECTED", "Sequence number must strictly increase")
            return
        }

        val nowMs = System.currentTimeMillis()
        val cmdTs = command.getDouble("ts").toLong()
        // Calibrate peer clock skew on first valid command up to 5 min drift, then enforce 5s freshness
        val offset = sessionClockOffsetMs ?: run {
            val diff = nowMs - cmdTs
            if (abs(diff) > 300_000L) {
                promise.reject("STALE_COMMAND", "Clock skew exceeds 5 minutes or command expired")
                return
            }
            sessionClockOffsetMs = diff
            diff
        }
        if (abs((nowMs - offset) - cmdTs) > 5000L) {
            promise.reject("STALE_COMMAND", "Command timestamp outside freshness window")
            return
        }

        // SEC-RC-05: Rate limit max 20 commands/sec
        synchronized(recentCommandTimestamps) {
            while (recentCommandTimestamps.isNotEmpty() && nowMs - recentCommandTimestamps.first() > 1000L) {
                recentCommandTimestamps.removeFirst()
            }
            if (recentCommandTimestamps.size >= 20) {
                promise.reject("RATE_LIMITED", "Control command rate limit exceeded")
                return
            }
            recentCommandTimestamps.addLast(nowMs)
        }

        val type = command.getString("type") ?: ""
        val startMap = command.getMap("start")
        if (startMap == null || !startMap.hasKey("x") || !startMap.hasKey("y")) {
            promise.reject("MALFORMED_COORDINATES", "Invalid start coordinates")
            return
        }
        val startX = startMap.getDouble("x")
        val startY = startMap.getDouble("y")

        val endMap = if (command.hasKey("end") && !command.isNull("end")) command.getMap("end") else null
        val endX = if (endMap != null && endMap.hasKey("x")) endMap.getDouble("x") else null
        val endY = if (endMap != null && endMap.hasKey("y")) endMap.getDouble("y") else null
        val durationMs = if (command.hasKey("durationMs")) command.getDouble("durationMs").toLong() else 250L
        val scaleDirection = if (command.hasKey("scaleDirection") && !command.isNull("scaleDirection")) {
            command.getString("scaleDirection")
        } else {
            null
        }

        lastSeq = seq

        service.executeGesture(type, startX, startY, endX, endY, durationMs, scaleDirection) { ok, err ->
            if (ok) {
                promise.resolve(true)
            } else {
                promise.reject(err ?: "GESTURE_FAILED", "Gesture could not be performed on current surface")
            }
        }
    }

    private fun revokeControlState() {
        controlConsented = false
        activeSessionId = null
        activeDeviceId = null
        lastSeq = -1L
        sessionClockOffsetMs = null
        recentCommandTimestamps.clear()
    }

    private fun emitStatusChange(connected: Boolean) {
        if (!reactContext.hasActiveReactInstance()) return
        val params = Arguments.createMap().apply { putBoolean("connected", connected) }
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("RemoteControlAccessibilityChanged", params)
    }
}
