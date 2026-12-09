package com.remoteassist.native.calls

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.remoteassist.MainActivity

/**
 * WhatsApp/Telegram-style full-screen native incoming call screen shown over lock screen.
 */
class IncomingCallActivity : Activity() {

    companion object {
        const val EXTRA_CALL_ID = "callId"
        const val EXTRA_CALLER_NAME = "callerName"
        const val EXTRA_CALL_TYPE = "callType"

        @Volatile
        private var currentInstance: IncomingCallActivity? = null

        fun finishIfActive() {
            currentInstance?.runOnUiThread {
                currentInstance?.finishAndRemoveTask()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        currentInstance = this

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }

        val callId = intent.getStringExtra(EXTRA_CALL_ID) ?: ""
        val callerName = intent.getStringExtra(EXTRA_CALLER_NAME) ?: "Trusted Contact"
        val callType = intent.getStringExtra(EXTRA_CALL_TYPE) ?: "audio"

        val typeLabel = when (callType) {
            "video" -> "Incoming Video Call"
            "remote_assist" -> "Incoming Remote Assistance Call"
            else -> "Incoming Voice Call"
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setBackgroundColor(Color.parseColor("#0B1120"))
            setPadding(64, 160, 64, 120)
        }

        val appLabel = TextView(this).apply {
            text = "DAD'S MOBILE"
            setTextColor(Color.parseColor("#60A5FA"))
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
        }

        val initial = (callerName.trim().firstOrNull() ?: '?').uppercaseChar().toString()
        val avatarView = TextView(this).apply {
            text = initial
            textSize = 42f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#2563EB"))
            }
        }
        val avatarParams = LinearLayout.LayoutParams(240, 240).apply {
            topMargin = 72
            bottomMargin = 40
        }

        val nameView = TextView(this).apply {
            text = callerName
            textSize = 28f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }

        val typeView = TextView(this).apply {
            text = typeLabel
            textSize = 16f
            setTextColor(Color.parseColor("#94A3B8"))
            gravity = Gravity.CENTER
            setPadding(0, 16, 0, 20)
        }

        val noteView = TextView(this).apply {
            text = if (callType == "remote_assist") {
                "Screen sharing & remote control still require separate approval after answering."
            } else {
                "End-to-end encrypted WebRTC call"
            }
            textSize = 13f
            setTextColor(Color.parseColor("#64748B"))
            gravity = Gravity.CENTER
        }

        val spacer = LinearLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        val buttonRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val declineBtn = Button(this).apply {
            text = "Decline"
            setTextColor(Color.WHITE)
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply {
                cornerRadius = 999f
                setColor(Color.parseColor("#DC2626"))
            }
            setPadding(48, 32, 48, 32)
            setOnClickListener {
                handleUserDecision("REJECT", callId, callerName, callType)
            }
        }

        val acceptBtn = Button(this).apply {
            text = "Accept"
            setTextColor(Color.WHITE)
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply {
                cornerRadius = 999f
                setColor(Color.parseColor("#16A34A"))
            }
            setPadding(48, 32, 48, 32)
            setOnClickListener {
                val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && km != null && km.isKeyguardLocked) {
                    km.requestDismissKeyguard(this@IncomingCallActivity, null)
                }
                handleUserDecision("ACCEPT", callId, callerName, callType)
            }
        }

        val btnParamsLeft = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginEnd = 24
        }
        val btnParamsRight = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginStart = 24
        }

        buttonRow.addView(declineBtn, btnParamsLeft)
        buttonRow.addView(acceptBtn, btnParamsRight)

        root.addView(appLabel)
        root.addView(avatarView, avatarParams)
        root.addView(nameView)
        root.addView(typeView)
        root.addView(noteView)
        root.addView(spacer)
        root.addView(buttonRow)

        setContentView(root)
    }

    private fun handleUserDecision(action: String, callId: String, callerName: String, callType: String) {
        IncomingCallRingingManager.stopIncomingCall(this)
        IncomingCallModule.recordNativeAction(action, callId, callerName, callType, applicationContext)

        if (action == "ACCEPT") {
            val mainIntent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            startActivity(mainIntent)
        }
        finishAndRemoveTask()
    }

    override fun onDestroy() {
        super.onDestroy()
        if (currentInstance == this) {
            currentInstance = null
        }
    }
}
