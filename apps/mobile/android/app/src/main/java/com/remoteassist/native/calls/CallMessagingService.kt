package com.remoteassist.native.calls

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.RemoteMessage
import com.remoteassist.MainActivity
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
            "REMOTE_REQUEST" -> {
                val callerName = data["callerDisplayName"] ?: "Trusted Contact"
                postAlertNotification(
                    channelId = "dads_mobile_remote_requests_v1",
                    channelName = "Remote Assistance Requests",
                    notifId = 5102,
                    title = "Remote Assistance Request",
                    body = "$callerName wants permission to view or assist your phone."
                )
            }
            "PAIRING_INVITATION" -> {
                val callerName = data["callerDisplayName"] ?: "Someone"
                postAlertNotification(
                    channelId = "dads_mobile_pairing_invites_v1",
                    channelName = "Pairing Invitations",
                    notifId = 5103,
                    title = "New Trusted Contact Invitation",
                    body = "$callerName invited you to pair on Dad's Mobile. Open the app to Accept or Decline."
                )
            }
        }
    }

    private fun postAlertNotification(
        channelId: String,
        channelName: String,
        notifId: Int,
        title: String,
        body: String
    ) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(channelId) == null) {
            val ch = NotificationChannel(
                channelId,
                channelName,
                NotificationManager.IMPORTANCE_HIGH
            )
            nm.createNotificationChannel(ch)
        }
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            this,
            notifId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        nm.notify(notifId, notification)
    }
}
