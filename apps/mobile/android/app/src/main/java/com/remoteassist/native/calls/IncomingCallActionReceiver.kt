package com.remoteassist.native.calls

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.remoteassist.MainActivity

class IncomingCallActionReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_ACCEPT = "com.remoteassist.ACTION_INCOMING_CALL_ACCEPT"
        const val ACTION_DECLINE = "com.remoteassist.ACTION_INCOMING_CALL_DECLINE"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val callId = intent.getStringExtra(IncomingCallActivity.EXTRA_CALL_ID) ?: ""
        val callerName = intent.getStringExtra(IncomingCallActivity.EXTRA_CALLER_NAME) ?: "Trusted Contact"
        val callType = intent.getStringExtra(IncomingCallActivity.EXTRA_CALL_TYPE) ?: "audio"

        IncomingCallRingingManager.stopIncomingCall(context)

        when (intent.action) {
            ACTION_ACCEPT -> {
                IncomingCallModule.recordNativeAction("ACCEPT", callId, callerName, callType, context.applicationContext)
                val openMain = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }
                context.startActivity(openMain)
            }
            ACTION_DECLINE -> {
                IncomingCallModule.recordNativeAction("REJECT", callId, callerName, callType, context.applicationContext)
            }
        }
    }
}
