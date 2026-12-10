/**
 * Computes the actual rendered video rectangle inside a container when using objectFit="contain",
 * so touch coordinates map accurately to the remote device's screen without letterbox offset drift.
 */
export function mapTouchToNormalizedScreen(
  localX: number,
  localY: number,
  containerW: number,
  containerH: number,
  remoteW: number,
  remoteH: number,
): { x: number; y: number } | null {
  if (containerW <= 0 || containerH <= 0 || remoteW <= 0 || remoteH <= 0)
    return null;
  const containerAspect = containerW / containerH;
  const videoAspect = remoteW / remoteH;

  let drawW = containerW;
  let drawH = containerH;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > containerAspect) {
    drawH = containerW / videoAspect;
    offsetY = (containerH - drawH) / 2;
  } else {
    drawW = containerH * videoAspect;
    offsetX = (containerW - drawW) / 2;
  }

  const nx = (localX - offsetX) / drawW;
  const ny = (localY - offsetY) / drawH;
  return {
    x: Math.max(0, Math.min(1, nx)),
    y: Math.max(0, Math.min(1, ny)),
  };
}
