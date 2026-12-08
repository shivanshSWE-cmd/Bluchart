package com.bluchat.app.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import kotlin.math.max

/**
 * Client-side image downsampler and WebP/JPEG compressor optimized for low-bandwidth BLE chunking.
 */
object ImageCompressor {
    private const val MAX_DIMENSION_PX = 640
    private const val TARGET_MAX_BYTES = 32 * 1024 // 32 KB ceiling for fast BLE transfer

    fun compressUriForBle(context: Context, uri: Uri): ByteArray? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, bounds)
        } ?: return null

        val maxSide = max(bounds.outWidth, bounds.outHeight)
        var sampleSize = 1
        while (maxSide / sampleSize > MAX_DIMENSION_PX) {
            sampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply {
            inSampleSize = sampleSize
            inPreferredConfig = Bitmap.Config.RGB_565
        }
        val sampled = resolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, decodeOpts)
        } ?: return null

        val scaled = scaleDownIfNeeded(sampled, MAX_DIMENSION_PX)
        if (scaled !== sampled) sampled.recycle()

        return try {
            compressAdaptiveWebP(scaled)
        } finally {
            scaled.recycle()
        }
    }

    private fun scaleDownIfNeeded(bitmap: Bitmap, maxDim: Int): Bitmap {
        val w = bitmap.width
        val h = bitmap.height
        val longest = max(w, h)
        if (longest <= maxDim || longest == 0) return bitmap
        val ratio = maxDim.toFloat() / longest.toFloat()
        val newW = max(1, (w * ratio).toInt())
        val newH = max(1, (h * ratio).toInt())
        return Bitmap.createScaledBitmap(bitmap, newW, newH, true)
    }

    private fun compressAdaptiveWebP(bitmap: Bitmap): ByteArray {
        val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
        } else {
            @Suppress("DEPRECATION")
            Bitmap.CompressFormat.WEBP
        }

        var quality = 72
        var best = ByteArray(0)
        while (quality >= 24) {
            val out = ByteArrayOutputStream()
            bitmap.compress(format, quality, out)
            best = out.toByteArray()
            if (best.size <= TARGET_MAX_BYTES) return best
            quality -= 12
        }

        // Fallback to low-quality JPEG if WebP output still exceeds target
        val jpegOut = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 25, jpegOut)
        val jpegBytes = jpegOut.toByteArray()
        return if (jpegBytes.size < best.size) jpegBytes else best
    }
}
