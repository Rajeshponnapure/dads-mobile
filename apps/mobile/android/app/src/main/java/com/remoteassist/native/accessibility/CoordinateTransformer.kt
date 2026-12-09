package com.remoteassist.native.accessibility

import kotlin.math.roundToInt

data class PixelPoint(val x: Float, val y: Float)

/**
 * Transforms normalized [0..1] remote coordinates into physical screen pixel coordinates,
 * rejecting any out-of-bounds or non-finite inputs (SEC-RC-02).
 */
object CoordinateTransformer {

    fun toPixels(
        normX: Double,
        normY: Double,
        screenWidthPx: Int,
        screenHeightPx: Int
    ): PixelPoint? {
        if (!normX.isFinite() || !normY.isFinite()) return null
        if (normX < 0.0 || normX > 1.0 || normY < 0.0 || normY > 1.0) return null
        if (screenWidthPx <= 0 || screenHeightPx <= 0) return null

        val px = (normX * (screenWidthPx - 1)).roundToInt().toFloat()
        val py = (normY * (screenHeightPx - 1)).roundToInt().toFloat()
        return PixelPoint(px, py)
    }
}
