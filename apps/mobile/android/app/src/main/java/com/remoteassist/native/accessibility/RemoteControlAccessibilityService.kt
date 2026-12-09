package com.remoteassist.native.accessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Path
import android.util.DisplayMetrics
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent

/**
 * CONTROL-05 / SEC-RC-06: Uses ONLY Android's public AccessibilityService.dispatchGesture() API.
 * Never reads window text, keystrokes, passwords, or clipboard contents.
 */
class RemoteControlAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        private var activeInstance: RemoteControlAccessibilityService? = null

        @Volatile
        var onServiceConnectionChanged: ((Boolean) -> Unit)? = null

        fun isServiceConnected(): Boolean = activeInstance != null

        fun getInstance(): RemoteControlAccessibilityService? = activeInstance
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        activeInstance = this
        onServiceConnectionChanged?.invoke(true)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Intentionally no-op: we do not inspect or log UI content, keystrokes, or notifications.
    }

    override fun onInterrupt() {
        activeInstance = null
        onServiceConnectionChanged?.invoke(false)
    }

    override fun onDestroy() {
        super.onDestroy()
        activeInstance = null
        onServiceConnectionChanged?.invoke(false)
    }

    fun executeGesture(
        type: String,
        startNormX: Double,
        startNormY: Double,
        endNormX: Double?,
        endNormY: Double?,
        durationMs: Long,
        callback: (Boolean, String?) -> Unit
    ) {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay?.getRealMetrics(metrics)

        val start = CoordinateTransformer.toPixels(startNormX, startNormY, metrics.widthPixels, metrics.heightPixels)
        if (start == null) {
            callback(false, "OUT_OF_BOUNDS")
            return
        }

        val path = Path()
        val effectiveDuration: Long

        when (type) {
            "tap" -> {
                path.moveTo(start.x, start.y)
                effectiveDuration = 60L
            }
            "longPress" -> {
                path.moveTo(start.x, start.y)
                effectiveDuration = durationMs.coerceIn(500L, 2000L)
            }
            "swipe", "scroll", "drag" -> {
                if (endNormX == null || endNormY == null) {
                    callback(false, "MISSING_END_COORDINATES")
                    return
                }
                val end = CoordinateTransformer.toPixels(endNormX, endNormY, metrics.widthPixels, metrics.heightPixels)
                if (end == null) {
                    callback(false, "OUT_OF_BOUNDS")
                    return
                }
                path.moveTo(start.x, start.y)
                path.lineTo(end.x, end.y)
                effectiveDuration = durationMs.coerceIn(100L, 3000L)
            }
            else -> {
                callback(false, "DISALLOWED_GESTURE_TYPE")
                return
            }
        }

        val stroke = GestureDescription.StrokeDescription(path, 0L, effectiveDuration)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()

        val dispatched = dispatchGesture(
            gesture,
            object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) {
                    callback(true, null)
                }

                override fun onCancelled(gestureDescription: GestureDescription?) {
                    callback(false, "GESTURE_CANCELLED_OR_PROTECTED_SURFACE")
                }
            },
            null
        )

        if (!dispatched) {
            callback(false, "DISPATCH_REJECTED")
        }
    }
}
