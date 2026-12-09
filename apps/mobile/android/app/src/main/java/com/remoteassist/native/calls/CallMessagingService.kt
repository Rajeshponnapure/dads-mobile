package com.remoteassist.native.calls

import com.google.firebase.messaging.RemoteMessage
import io.invertase.firebase.messaging.ReactNativeFirebaseMessagingService

/**
 * Handles high-priority FCM call alerts natively so incoming call ringing and full-screen
 * CallStyle notifications launch immediately even when the app is backgrounded or killed.
 */
class CallMessagingService : ReactNativeFirebaseMessagingService() {

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val data = remoteMessage.data
        when (data["type"]) {
            "INCOMING_CALL" -> {
                val callId = data["callId"] ?: return
                val callerName = data["callerDisplayName"] ?: "Trusted Contact"
                val callType = data["callType"] ?: "audio"
                IncomingCallRingingManager.startIncomingCall(
                    context = applicationContext,
                    callId = callId,
                    callerName = callerName,
                    callType = callType,
                    showFullScreenNotification = true
                )
            }
            "CALL_CANCELLED" -> {
                val callId = data["callId"]
                if (callId == null || callId == IncomingCallRingingManager.getActiveCallId()) {
                    IncomingCallRingingManager.stopIncomingCall(applicationContext)
                }
            }
        }
    }
}
