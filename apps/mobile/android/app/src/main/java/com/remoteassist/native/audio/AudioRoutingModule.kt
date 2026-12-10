package com.remoteassist.native.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AudioRoutingModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "AudioRoutingModule"

    private val audioManager: AudioManager
        get() = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    private var focusRequest: AudioFocusRequest? = null

    @ReactMethod
    fun startCallAudio(promise: Promise) {
        try {
            val am = audioManager
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build()

            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(attrs)
                .setAcceptsDelayedFocusGain(false)
                .setOnAudioFocusChangeListener { }
                .build()

            focusRequest = req
            am.requestAudioFocus(req)
            am.mode = AudioManager.MODE_IN_COMMUNICATION
            am.isMicrophoneMute = false

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    val devices = am.availableCommunicationDevices
                    val preferred = devices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                            it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
                    } ?: devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
                    if (preferred != null) {
                        am.setCommunicationDevice(preferred)
                    }
                } catch (_: Exception) {
                    // Do not fail call startup if OS audio communication device is transitioning
                }
            } else {
                @Suppress("DEPRECATION")
                am.isSpeakerphoneOn = false
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("AUDIO_START_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun setAudioRoute(route: String, promise: Promise) {
        try {
            val am = audioManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val allowedTypes = when (route) {
                    "speaker" -> setOf(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)
                    "bluetooth" -> setOf(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
                    "wired" -> setOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET)
                    else -> setOf(AudioDeviceInfo.TYPE_BUILTIN_EARPIECE)
                }
                val device = am.availableCommunicationDevices.firstOrNull { it.type in allowedTypes }
                if (device != null) {
                    am.setCommunicationDevice(device)
                    promise.resolve(route)
                    return
                }
                if (route == "earpiece") {
                    am.clearCommunicationDevice()
                    promise.resolve("earpiece")
                    return
                }
                promise.reject("ROUTE_UNAVAILABLE", "Audio route '$route' is not currently connected")
            } else {
                @Suppress("DEPRECATION")
                when (route) {
                    "speaker" -> {
                        am.stopBluetoothSco()
                        am.isBluetoothScoOn = false
                        am.isSpeakerphoneOn = true
                    }
                    "bluetooth" -> {
                        am.isSpeakerphoneOn = false
                        am.startBluetoothSco()
                        am.isBluetoothScoOn = true
                    }
                    else -> {
                        am.stopBluetoothSco()
                        am.isBluetoothScoOn = false
                        am.isSpeakerphoneOn = false
                    }
                }
                promise.resolve(route)
            }
        } catch (e: Exception) {
            promise.reject("AUDIO_ROUTE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getAvailableRoutes(promise: Promise) {
        try {
            val am = audioManager
            val routes = Arguments.createArray()
            routes.pushString("earpiece")
            routes.pushString("speaker")

            val devices = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            if (devices.any { it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || it.type == AudioDeviceInfo.TYPE_USB_HEADSET }) {
                routes.pushString("wired")
            }
            if (devices.any { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP }) {
                routes.pushString("bluetooth")
            }
            promise.resolve(routes)
        } catch (e: Exception) {
            promise.reject("AUDIO_ROUTES_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopCallAudio(promise: Promise) {
        try {
            val am = audioManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice()
            } else {
                @Suppress("DEPRECATION")
                am.stopBluetoothSco()
                @Suppress("DEPRECATION")
                am.isBluetoothScoOn = false
                @Suppress("DEPRECATION")
                am.isSpeakerphoneOn = false
            }
            am.mode = AudioManager.MODE_NORMAL
            focusRequest?.let { am.abandonAudioFocusRequest(it) }
            focusRequest = null
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("AUDIO_STOP_ERROR", e.message, e)
        }
    }
}
