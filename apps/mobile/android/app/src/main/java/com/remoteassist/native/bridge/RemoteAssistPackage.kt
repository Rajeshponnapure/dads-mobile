package com.remoteassist.native.bridge

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager
import com.remoteassist.native.accessibility.RemoteControlModule
import com.remoteassist.native.audio.AudioRoutingModule
import com.remoteassist.native.capabilities.DeviceCapabilitiesModule
import com.remoteassist.native.foreground.ScreenShareControlModule

class RemoteAssistPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> = listOf(
        DeviceCapabilitiesModule(reactContext),
        AudioRoutingModule(reactContext),
        ScreenShareControlModule(reactContext),
        RemoteControlModule(reactContext),
    )

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
