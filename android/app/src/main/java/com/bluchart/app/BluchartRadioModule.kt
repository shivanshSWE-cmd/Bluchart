package com.bluchart.app

import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class BluchartRadioModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "BluchartRadioModule"

    @ReactMethod
    fun startRadioService(peerCount: Int, sosActive: Boolean, promise: Promise) {
        try {
            val intent = Intent(reactContext, BluchartRadioService::class.java).apply {
                action = BluchartRadioService.ACTION_START
                putExtra(BluchartRadioService.EXTRA_PEER_COUNT, peerCount)
                putExtra(BluchartRadioService.EXTRA_SOS_ACTIVE, sosActive)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                reactContext.startForegroundService(intent)
            } else {
                reactContext.startService(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RADIO_SERVICE_START_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun updatePeerCount(peerCount: Int, sosActive: Boolean, promise: Promise) {
        try {
            val intent = Intent(reactContext, BluchartRadioService::class.java).apply {
                action = BluchartRadioService.ACTION_UPDATE_PEERS
                putExtra(BluchartRadioService.EXTRA_PEER_COUNT, peerCount)
                putExtra(BluchartRadioService.EXTRA_SOS_ACTIVE, sosActive)
            }
            reactContext.startService(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RADIO_SERVICE_UPDATE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopRadioService(promise: Promise) {
        try {
            val intent = Intent(reactContext, BluchartRadioService::class.java).apply {
                action = BluchartRadioService.ACTION_STOP
            }
            reactContext.startService(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RADIO_SERVICE_STOP_ERROR", e.message, e)
        }
    }
}
