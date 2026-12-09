# Device Compatibility Matrix

Policy (PRD Section 8.2 & 5.6): No OEM family is marked `SUPPORTED` without recorded physical-device evidence.

| Manufacturer Family | Target / Test Device | Android Version / API | Voice (F-03) | Screen Share (F-05) | Remote Control (F-06) | Notes / OEM Guidance | Status |
|---|---|---|---|---|---|---|---|
| Xiaomi / Redmi / POCO | User's Redmi test device | Android 15–16 (API 35–36) | Pending E2E | Pending E2E | Pending E2E | MIUI/HyperOS battery saver & autostart guidance provided in Diagnostics | `UNVERIFIED` |
| Secondary Controller Android | User's second Android phone | Android 10+ (API 29+) | Pending E2E | Pending E2E | Pending E2E | Required for two-device E1–E21 validation | `UNVERIFIED` |
| Google Pixel | Representative Pixel | Android 14–16 | Pending | Pending | Pending | Stock AOSP baseline | `UNVERIFIED` |
| Samsung | Mid-range / Flagship OneUI | Android 13–15 | Pending | Pending | Pending | OneUI background sleeping apps guidance | `UNVERIFIED` |
| OnePlus / OPPO / Realme / Vivo | Representative ColorOS / FuntouchOS | Android 12–15 | Pending | Pending | Pending | Aggressive background kill advisory | `UNVERIFIED` |
