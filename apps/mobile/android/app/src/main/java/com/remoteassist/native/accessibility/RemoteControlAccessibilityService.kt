package com.remoteassist.native.accessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Path
import android.os.Handler
import android.os.Looper
import android.util.DisplayMetrics
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import kotlin.math.min

/**
 * CONTROL-05 / SEC-RC-06: Uses ONLY Android's public AccessibilityService.dispatchGesture()
 * and performGlobalAction() APIs. Never reads window text, keystrokes, passwords, or clipboard.
 */
class RemoteControlAccessibilityService : AccessibilityService() {

    private val mainHandler = Handler(Looper.getMainLooper())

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
        scaleDirection: String?,
        callback: (Boolean, String?) -> Unit
    ) {
        when (type) {
            "globalBack" -> {
                mainHandler.post {
                    val ok = performGlobalAction(GLOBAL_ACTION_BACK)
                    callback(ok, if (ok) null else "GLOBAL_BACK_FAILED")
                }
                return
            }
            "globalHome" -> {
                mainHandler.post {
                    val ok = performGlobalAction(GLOBAL_ACTION_HOME)
                    callback(ok, if (ok) null else "GLOBAL_HOME_FAILED")
                }
                return
            }
        }

        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay?.getRealMetrics(metrics)

        val start = CoordinateTransformer.toPixels(startNormX, startNormY, metrics.widthPixels, metrics.heightPixels)
        if (start == null) {
            callback(false, "OUT_OF_BOUNDS")
            return
        }

        val builder = GestureDescription.Builder()

        when (type) {
            "tap" -> {
                val path = Path().apply { moveTo(start.x, start.y) }
                builder.addStroke(GestureDescription.StrokeDescription(path, 0L, 60L))
            }
            "doubleTap" -> {
                val p1 = Path().apply { moveTo(start.x, start.y) }
                val p2 = Path().apply { moveTo(start.x, start.y) }
                builder.addStroke(GestureDescription.StrokeDescription(p1, 0L, 50L))
                builder.addStroke(GestureDescription.StrokeDescription(p2, 95L, 50L))
            }
            "longPress" -> {
                val path = Path().apply { moveTo(start.x, start.y) }
                val dur = durationMs.coerceIn(500L, 2000L)
                builder.addStroke(GestureDescription.StrokeDescription(path, 0L, dur))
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
                val path = Path().apply {
                    moveTo(start.x, start.y)
                    lineTo(end.x, end.y)
                }
                val dur = durationMs.coerceIn(100L, 3000L)
                builder.addStroke(GestureDescription.StrokeDescription(path, 0L, dur))
            }
            "pinch" -> {
                val dir = scaleDirection ?: "in"
                val span = min(metrics.widthPixels, metrics.heightPixels) * 0.18f
                val inner = min(metrics.widthPixels, metrics.heightPixels) * 0.04f
                val maxX = (metrics.widthPixels - 1).toFloat()
                val leftStart = (start.x - (if (dir == "in") span else inner)).coerceIn(0f, maxX)
                val leftEnd = (start.x - (if (dir == "in") inner else span)).coerceIn(0f, maxX)
                val rightStart = (start.x + (if (dir == "in") span else inner)).coerceIn(0f, maxX)
                val rightEnd = (start.x + (if (dir == "in") inner else span)).coerceIn(0f, maxX)

                val pLeft = Path().apply {
                    moveTo(leftStart, start.y)
                    lineTo(leftEnd, start.y)
                }
                val pRight = Path().apply {
                    moveTo(rightStart, start.y)
                    lineTo(rightEnd, start.y)
                }
                val dur = durationMs.coerceIn(220L, 800L)
                builder.addStroke(GestureDescription.StrokeDescription(pLeft, 0L, dur))
                builder.addStroke(GestureDescription.StrokeDescription(pRight, 0L, dur))
            }
            else -> {
                callback(false, "DISALLOWED_GESTURE_TYPE")
                return
            }
        }

        val built = builder.build()
        mainHandler.post {
            val dispatched = dispatchGesture(
                built,
                object : GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        callback(true, null)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        callback(false, "GESTURE_CANCELLED_OR_PROTECTED_SURFACE")
                    }
                },
                mainHandler
            )

            if (!dispatched) {
                callback(false, "DISPATCH_REJECTED")
            }
        }
    }
}
