package com.bluchat.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val BluchatBg = Color(0xFF0A0E17)
val BluchatSurface = Color(0xFF121A2B)
val BluchatSurfaceAlt = Color(0xFF19243A)
val BluchatCyan = Color(0xFF38BDF8)
val BluchatAmber = Color(0xFFF59E0B)
val BluchatGreen = Color(0xFF22C55E)
val BluchatDanger = Color(0xFFEF4444)
val BluchatTextPrimary = Color(0xFFF8FAFC)
val BluchatTextMuted = Color(0xFF94A3B8)

private val BluchatColors = darkColorScheme(
    primary = BluchatCyan,
    onPrimary = Color(0xFF04131E),
    secondary = BluchatAmber,
    background = BluchatBg,
    surface = BluchatSurface,
    surfaceVariant = BluchatSurfaceAlt,
    onBackground = BluchatTextPrimary,
    onSurface = BluchatTextPrimary,
    error = BluchatDanger,
)

@Composable
fun BluchatTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = BluchatColors,
        content = content,
    )
}
