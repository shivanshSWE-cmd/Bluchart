package com.bluchat.app.media

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import java.io.File
import java.io.RandomAccessFile
import java.util.UUID

data class RecordedVoiceClip(
    val bytes: ByteArray,
    val durationMs: Int,
)

/**
 * Records ultra-compact 16 kbps AAC voice notes and provides inline playback
 * with zero-overwrite cleanup of temporary cache files.
 */
class VoiceRecorderPlayer(private val context: Context) {

    private var recorder: MediaRecorder? = null
    private var recordingFile: File? = null
    private var startedAtMs: Long = 0L

    private var player: MediaPlayer? = null
    private var playbackFile: File? = null

    fun startRecording(): Boolean {
        stopRecordingDiscard()
        val temp = File(context.cacheDir, "rec_${UUID.randomUUID()}.m4a")
        return try {
            val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            mr.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioChannels(1)
                setAudioSamplingRate(16_000)
                setAudioEncodingBitRate(16_000)
                setMaxDuration(30_000) // Cap at 30s (~60 KB) for smooth BLE chunking
                setOutputFile(temp.absolutePath)
                prepare()
                start()
            }
            recorder = mr
            recordingFile = temp
            startedAtMs = System.currentTimeMillis()
            true
        } catch (_: Throwable) {
            secureDelete(temp)
            recorder = null
            recordingFile = null
            false
        }
    }

    fun stopRecordingAndRead(): RecordedVoiceClip? {
        val mr = recorder ?: return null
        val file = recordingFile ?: return null
        val durationMs = maxOf(500, (System.currentTimeMillis() - startedAtMs).toInt())
        recorder = null
        recordingFile = null
        return try {
            mr.stop()
            mr.release()
            val bytes = file.readBytes()
            RecordedVoiceClip(bytes = bytes, durationMs = durationMs)
        } catch (_: Throwable) {
            null
        } finally {
            secureDelete(file)
        }
    }

    fun stopRecordingDiscard() {
        try {
            recorder?.stop()
        } catch (_: Throwable) {
        }
        try {
            recorder?.release()
        } catch (_: Throwable) {
        }
        recorder = null
        secureDelete(recordingFile)
        recordingFile = null
    }

    fun playBytes(audioBytes: ByteArray, onComplete: () -> Unit) {
        stopPlayback()
        val temp = File(context.cacheDir, "play_${UUID.randomUUID()}.m4a")
        try {
            temp.writeBytes(audioBytes)
            playbackFile = temp
            player = MediaPlayer().apply {
                setDataSource(temp.absolutePath)
                setOnCompletionListener {
                    stopPlayback()
                    onComplete()
                }
                prepare()
                start()
            }
        } catch (_: Throwable) {
            stopPlayback()
            onComplete()
        }
    }

    fun stopPlayback() {
        try {
            player?.stop()
        } catch (_: Throwable) {
        }
        try {
            player?.release()
        } catch (_: Throwable) {
        }
        player = null
        secureDelete(playbackFile)
        playbackFile = null
    }

    private fun secureDelete(file: File?) {
        if (file == null || !file.exists()) return
        try {
            val len = file.length()
            if (len > 0) {
                RandomAccessFile(file, "rw").use { raf ->
                    val zeros = ByteArray(4096)
                    var remaining = len
                    raf.seek(0)
                    while (remaining > 0) {
                        val n = minOf(zeros.size.toLong(), remaining).toInt()
                        raf.write(zeros, 0, n)
                        remaining -= n
                    }
                    raf.fd.sync()
                }
            }
        } catch (_: Throwable) {
        } finally {
            file.delete()
        }
    }
}
