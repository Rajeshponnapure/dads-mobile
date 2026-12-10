package com.remoteassist.native.capabilities

import android.Manifest
import android.app.ActivityManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaCodecList
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.remoteassist.native.accessibility.RemoteControlAccessibilityService
import java.security.MessageDigest
import java.time.Instant

class DeviceCapabilitiesModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "DeviceCapabilitiesModule"

    @ReactMethod
    fun getStableDeviceId(promise: Promise) {
        try {
            val androidId = Settings.Secure.getString(
                reactContext.contentResolver,
                Settings.Secure.ANDROID_ID
            ) ?: "${Build.MANUFACTURER}_${Build.MODEL}_${Build.DEVICE}"
            val digest = MessageDigest.getInstance("SHA-256")
                .digest("$androidId:${reactContext.packageName}".toByteArray(Charsets.UTF_8))
            val hex = digest.joinToString("") { "%02x".format(it) }.take(24)
            promise.resolve("dev_$hex")
        } catch (e: Exception) {
            promise.reject("DEVICE_ID_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getCapabilityInventory(promise: Promise) {
        try {
            val map = collectInventory()
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("CAPABILITIES_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openAccessibilitySettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openAppDetailsSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", reactContext.packageName, null)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openBatteryOptimizationSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    private fun collectInventory(): WritableMap {
        val wm = reactContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay?.getRealMetrics(metrics)

        val am = reactContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am.getMemoryInfo(memInfo)
        val totalMemMb = (memInfo.totalMem / (1024L * 1024L)).toInt()

        val codecs = findSupportedVideoEncoders()
        val hasHwEncoder = codecs.isNotEmpty()

        val micGranted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        val notifGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }

        val btManager = reactContext.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val btAdapter: BluetoothAdapter? = btManager?.adapter
        val btSupported = btAdapter != null
        val btPermGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }

        val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
        val batteryIgnored = pm.isIgnoringBatteryOptimizations(reactContext.packageName)
        val mediaProjectionAvailable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP
        val accessibilityEnabled = RemoteControlAccessibilityService.isServiceConnected()

        val result = Arguments.createMap()
        result.putString("manufacturer", Build.MANUFACTURER ?: "Unknown")
        result.putString("model", Build.MODEL ?: "Unknown")
        result.putString("androidVersion", Build.VERSION.RELEASE ?: "Unknown")
        result.putInt("apiLevel", Build.VERSION.SDK_INT)
        result.putInt("screenWidthPx", metrics.widthPixels)
        result.putInt("screenHeightPx", metrics.heightPixels)
        result.putInt("densityDpi", metrics.densityDpi)
        result.putString("cpuArch", Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown")
        result.putInt("totalMemoryMb", totalMemMb)
        result.putBoolean("hasHardwareVideoEncoder", hasHwEncoder)

        val codecArray: WritableArray = Arguments.createArray()
        codecs.forEach { codecArray.pushString(it) }
        result.putArray("supportedVideoCodecs", codecArray)

        result.putBoolean("mediaProjectionAvailable", mediaProjectionAvailable)
        result.putBoolean("accessibilityEnabled", accessibilityEnabled)
        result.putBoolean("micPermissionGranted", micGranted)
        result.putBoolean("notificationPermissionGranted", notifGranted)
        result.putBoolean("bluetoothSupported", btSupported)
        result.putBoolean("bluetoothPermissionGranted", btPermGranted)
        result.putBoolean("batteryOptimizationIgnored", batteryIgnored)

        result.putMap("voiceCalling", classifyVoice(micGranted, notifGranted, batteryIgnored))
        result.putMap("screenSharing", classifyScreenShare(mediaProjectionAvailable, hasHwEncoder, notifGranted))
        result.putMap("remoteInteraction", classifyRemoteControl(accessibilityEnabled))
        result.putString("collectedAt", Instant.now().toString())
        result.putString("profileVersion", "1.0.0")
        return result
    }

    private fun findSupportedVideoEncoders(): List<String> {
        val list = MediaCodecList(MediaCodecList.REGULAR_CODECS)
        val found = linkedSetOf<String>()
        for (info in list.codecInfos) {
            if (!info.isEncoder) continue
            for (type in info.supportedTypes) {
                if (type.startsWith("video/") && (type.contains("avc") || type.contains("vp8") || type.contains("vp9"))) {
                    found.add(type)
                }
            }
        }
        return found.toList()
    }

    private fun classifyVoice(mic: Boolean, notif: Boolean, batteryIgnored: Boolean): WritableMap {
        val map = Arguments.createMap()
        if (!mic) {
            map.putString("status", "UNSUPPORTED")
            map.putString("reason", "Microphone permission not granted")
        } else {
            // BUG-010 fix: Once microphone is granted, voice calling itself is SUPPORTED.
            // Notification / OEM battery settings are tracked separately for background delivery advisories.
            map.putString("status", "SUPPORTED")
            val advisory = when {
                !notif -> "Voice calling ready (enable notifications for incoming call popups)"
                !batteryIgnored -> "Voice calling ready"
                else -> "Voice calling ready"
            }
            map.putString("reason", advisory)
        }
        return map
    }

    private fun classifyScreenShare(mpAvailable: Boolean, hwEncoder: Boolean, notif: Boolean): WritableMap {
        val map = Arguments.createMap()
        when {
            !mpAvailable -> {
                map.putString("status", "UNSUPPORTED")
                map.putString("reason", "MediaProjection unavailable on this Android build")
            }
            !notif && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> {
                map.putString("status", "DEGRADED")
                map.putString("reason", "Notification permission recommended for persistent screen-sharing indicator")
            }
            !hwEncoder -> {
                map.putString("status", "DEGRADED")
                map.putString("reason", "No hardware AVC/VP8 encoder detected; software encoding may reduce frame rate")
            }
            else -> {
                map.putString("status", "SUPPORTED")
                map.putString("reason", "Screen sharing ready (requires per-session consent)")
            }
        }
        return map
    }

    private fun classifyRemoteControl(accessibilityEnabled: Boolean): WritableMap {
        val map = Arguments.createMap()
        if (!accessibilityEnabled) {
            map.putString("status", "UNSUPPORTED")
            map.putString("reason", "AccessibilityService is not enabled in Android Settings")
        } else {
            map.putString("status", "SUPPORTED")
            map.putString("reason", "AccessibilityService enabled (requires per-session control consent)")
        }
        return map
    }
}
