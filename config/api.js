/**
 * Base URL for the FastAPI backend.
 *
 * - Android emulator: default `http://10.0.2.2:8000` reaches the host machine.
 * - Physical phone: set `BASE_URL` in `.env` to your PC's LAN IP, e.g.
 *   `http://192.168.1.105:8000` (phone and PC on same Wi‑Fi). Rebuild the app
 *   after changing `.env` (react-native-config bakes values at build time).
 *
 * Run the server so it accepts LAN connections:
 *   uvicorn main:app --host 0.0.0.0 --port 8000
 */
import { Platform } from 'react-native'
import Config from 'react-native-config'

function normalize(url) {
    if (!url || typeof url !== 'string') return null
    const u = url.trim().replace(/\/+$/, '')
    return u.length ? u : null
}

const fromEnv = normalize(Config?.BASE_URL)

const fallback =
    Platform.OS === 'android'
        ? 'http://10.0.2.2:8000'
        : 'http://localhost:8000'

export const API_BASE = fromEnv || fallback

if (__DEV__) {
    // If this still shows 10.0.2.2 on a real phone, .env was not baked in — clean rebuild Android.
    // eslint-disable-next-line no-console
    console.log('[API_BASE]', API_BASE, fromEnv ? '(from .env)' : '(fallback)')
}
