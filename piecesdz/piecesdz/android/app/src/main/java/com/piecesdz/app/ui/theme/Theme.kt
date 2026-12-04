package com.piecesdz.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// One accent colour (a deep green) on a quiet neutral background.
private val Green = Color(0xFF006233)

private val LightColors = lightColorScheme(
    primary = Green,
    onPrimary = Color.White,
    secondaryContainer = Color(0xFFE3F1E8),
    onSecondaryContainer = Color(0xFF00391C),
    background = Color(0xFFFAFAF8),
    surface = Color(0xFFFAFAF8),
    outlineVariant = Color(0xFFDDDDD8),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF5CC38A),
    onPrimary = Color(0xFF003920),
    secondaryContainer = Color(0xFF1F3A2B),
    onSecondaryContainer = Color(0xFFBDEBD0),
    background = Color(0xFF111412),
    surface = Color(0xFF111412),
)

@Composable
fun PiecesTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (isSystemInDarkTheme()) DarkColors else LightColors,
        content = content,
    )
}
