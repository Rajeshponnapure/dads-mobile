package com.remoteassist.native.foreground

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.remoteassist.MainActivity

class SessionForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "remote_assist_active_session"
        const val NOTIFICATION_ID = 4101
        const val ACTION_START = "com.remoteassist.ACTION_START_SESSION_FGS"
        const val ACTION_STOP_SHARING = "com.remoteassist.ACTION_STOP_SHARING"
        const val ACTION_DISABLE_CONTROL = "com.remoteassist.ACTION_DISABLE_CONTROL"
        const val ACTION_END_ALL = "com.remoteassist.ACTION_END_ALL"
        const val EXTRA_VOICE_ACTIVE = "voiceActive"
        const val EXTRA_SCREEN_ACTIVE = "screenActive"
        const val EXTRA_CONTROL_ACTIVE = "controlActive"
        const val EXTRA_PEER_NAME = "peerName"
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_SHARING -> {
                ScreenShareControlModule.emitControlAction("STOP_SHARING")
                return START_NOT_STICKY
            }
            ACTION_DISABLE_CONTROL -> {
                ScreenShareControlModule.emitControlAction("DISABLE_CONTROL")
                return START_NOT_STICKY
            }
            ACTION_END_ALL -> {
                ScreenShareControlModule.emitControlAction("END_ALL")
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START -> {
                val voice = intent.getBooleanExtra(EXTRA_VOICE_ACTIVE, false)
                val screen = intent.getBooleanExtra(EXTRA_SCREEN_ACTIVE, false)
                val control = intent.getBooleanExtra(EXTRA_CONTROL_ACTIVE, false)
                val peerName = intent.getStringExtra(EXTRA_PEER_NAME) ?: "Trusted Contact"

                if (!voice && !screen && !control) {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                    return START_NOT_STICKY
                }

                ensureChannel()
                val notification = buildNotification(peerName, voice, screen, control)
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        // Android 14+: WebRTCModule's MediaProjectionService holds the mediaProjection FGS token;
                        // SessionForegroundService holds microphone FGS during active calls.
                        if (voice) {
                            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
                        } else {
                            // Do not start mediaProjection FGS without holding the MediaProjection token
                            stopSelf()
                        }
                    } else {
                        startForeground(NOTIFICATION_ID, notification)
                    }
                } catch (_: SecurityException) {
                    // Fail safely if OS revoked mic permission mid-transition (SEC-AC-07)
                    stopSelf()
                }
            }
        }
        return START_NOT_STICKY
    }

    private fun ensureChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Active Calls & Remote Assistance",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Persistent indicator while voice call, screen sharing, or remote control is active"
            }
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(
        peerName: String,
        voice: Boolean,
        screen: Boolean,
        control: Boolean
    ): Notification {
        val activeParts = mutableListOf<String>()
        if (voice) activeParts.add("Voice")
        if (screen) activeParts.add("Screen Sharing")
        if (control) activeParts.add("Remote Control")

        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("Connected with $peerName")
            .setContentText("Active: ${activeParts.joinToString(" • ")}")
            .setOngoing(true)
            .setContentIntent(openIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)

        if (control) {
            val disableIntent = PendingIntent.getService(
                this,
                1,
                Intent(this, SessionForegroundService::class.java).setAction(ACTION_DISABLE_CONTROL),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            builder.addAction(0, "Disable Control", disableIntent)
        }

        if (screen) {
            val stopIntent = PendingIntent.getService(
                this,
                2,
                Intent(this, SessionForegroundService::class.java).setAction(ACTION_STOP_SHARING),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            builder.addAction(0, "Stop Sharing", stopIntent)
        }

        val endAllIntent = PendingIntent.getService(
            this,
            3,
            Intent(this, SessionForegroundService::class.java).setAction(ACTION_END_ALL),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        builder.addAction(0, "End", endAllIntent)

        return builder.build()
    }
}
