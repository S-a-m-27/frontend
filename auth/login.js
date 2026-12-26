
import { View, TextInput, Pressable, Text, StyleSheet, Alert, StatusBar, ScrollView, KeyboardAvoidingView, Platform } from 'react-native'
import React, { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from "react-native-linear-gradient"
import Icon from 'react-native-vector-icons/Feather'
import { API_BASE } from '../config/api'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import jsQR from 'jsqr';
import jpeg from 'jpeg-js';
import UPNG from 'upng-js';
import { Buffer } from 'buffer';
import RNFS from 'react-native-fs';

const COLORS = {
    bgTop: '#EAF3FB',
    bgBottom: '#F8FBFE',
    primary: '#8E1CCF',
    primaryEnd: '#1AA7C9',
    card: '#FFFFFF',
    textDark: '#1A2238',
    textMuted: '#5C6781',
    inputBg: '#F3F4F6',
    inputBorder: '#E5E7EB',
    placeholder: '#9CA3AF',
}

/** Nearest-neighbour RGBA resize for jsQR (works better on downscaled photos). */
function scaleRgbaNearest(src, sw, sh, dw, dh) {
    const SW = Math.floor(Number(sw))
    const SH = Math.floor(Number(sh))
    const DW = Math.floor(Number(dw))
    const DH = Math.floor(Number(dh))
    if (
        !src ||
        !Number.isFinite(SW) ||
        !Number.isFinite(SH) ||
        !Number.isFinite(DW) ||
        !Number.isFinite(DH) ||
        SW < 1 ||
        SH < 1 ||
        DW < 1 ||
        DH < 1
    ) {
        return new Uint8ClampedArray(0)
    }
    const out = new Uint8ClampedArray(DW * DH * 4)
    for (let y = 0; y < DH; y += 1) {
        const sy = Math.min(SH - 1, Math.floor((y * SH) / DH))
        for (let x = 0; x < DW; x += 1) {
            const sx = Math.min(SW - 1, Math.floor((x * SW) / DW))
            const si = (sy * SW + sx) * 4
            const oi = (y * DW + x) * 4
            out[oi] = src[si]
            out[oi + 1] = src[si + 1]
            out[oi + 2] = src[si + 2]
            out[oi + 3] = src[si + 3]
        }
    }
    return out
}

/** Copy a rectangular region from RGBA image `src` (size sw×sh). */
function cropRgba(src, sw, sh, x0, y0, cw, ch) {
    const CW = Math.floor(cw)
    const CH = Math.floor(ch)
    const x = Math.max(0, Math.min(sw - CW, Math.floor(x0)))
    const y = Math.max(0, Math.min(sh - CH, Math.floor(y0)))
    if (!src || CW < 21 || CH < 21 || CW > sw || CH > sh) {
        return new Uint8ClampedArray(0)
    }
    const out = new Uint8ClampedArray(CW * CH * 4)
    for (let row = 0; row < CH; row += 1) {
        const srcStart = ((y + row) * sw + x) * 4
        out.set(src.subarray(srcStart, srcStart + CW * 4), row * CW * 4)
    }
    return out
}

/**
 * Extra views for tall screenshots: the QR is often a small area; jsQR misses full-frame scans.
 */
function buildRgbaScanCandidates(data, w, h) {
    const list = []
    const push = (d, cw, ch) => {
        if (
            d &&
            d.length === cw * ch * 4 &&
            cw >= 21 &&
            ch >= 21
        ) {
            list.push({ d, width: cw, height: ch })
        }
    }
    push(data, w, h)

    const side = Math.min(w, h)
    if (side >= 24) {
        const cropped = cropRgba(
            data,
            w,
            h,
            Math.floor((w - side) / 2),
            Math.floor((h - side) / 2),
            side,
            side,
        )
        push(cropped, side, side)
    }

    if (h >= w * 1.12) {
        const th1 = Math.max(24, Math.floor(h * 0.42))
        push(cropRgba(data, w, h, 0, 0, w, th1), w, th1)
        const th2 = Math.max(24, Math.floor(h * 0.34))
        const y2 = Math.max(0, Math.floor(h * 0.12))
        push(cropRgba(data, w, h, 0, y2, w, th2), w, th2)
    }

    if (h >= w * 1.2) {
        const tw = Math.max(48, Math.floor(w * 0.54))
        const th = Math.max(48, Math.floor(h * 0.26))
        for (let gy = 0; gy < 3; gy += 1) {
            for (let gx = 0; gx < 2; gx += 1) {
                const x = Math.min(w - tw, Math.floor(gx * Math.max(1, (w - tw) * 0.9)))
                const y = Math.min(h - th, Math.floor(gy * h * 0.17))
                const t = cropRgba(data, w, h, x, y, tw, th)
                push(t, tw, th)
            }
        }
    }

    return list
}

function isPngMagic(buf) {
    return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
    )
}

function isJpegMagic(buf) {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8
}

function normalizeBase64String(v) {
    if (typeof v !== 'string' || !v.trim()) return null
    let s = v
    const idx = s.indexOf('base64,')
    if (idx !== -1) s = s.slice(idx + 7)
    s = s.replace(/\s/g, '')
    return s || null
}

/** Image-picker `base64` is often truncated or a preview; reject unless bytes look like PNG/JPEG. */
function base64LooksLikeQrImageFile(b64) {
    if (!b64 || b64.length < 48) return false
    try {
        const buf = new Uint8Array(Buffer.from(b64, 'base64'))
        return buf.length >= 12 && (isPngMagic(buf) || isJpegMagic(buf))
    } catch {
        return false
    }
}

/** jsQR: try several scales and inversion modes on one RGBA canvas. */
function decodeQrFromRgbaSingleCanvas(data, iw, ih) {
    const iw0 = Math.floor(Number(iw))
    const ih0 = Math.floor(Number(ih))
    if (
        !data ||
        !Number.isFinite(iw0) ||
        !Number.isFinite(ih0) ||
        iw0 < 8 ||
        ih0 < 8 ||
        data.length !== iw0 * ih0 * 4
    ) {
        return null
    }
    const optionSets = [
        { inversionAttempts: 'attemptBoth' },
        { inversionAttempts: 'onlyInvert' },
        { inversionAttempts: 'dontInvert' },
    ]
    const maxDim = Math.max(iw0, ih0)
    const variants = [{ d: data, width: iw0, height: ih0 }]
    const pushScaled = (targetMax) => {
        if (!Number.isFinite(maxDim) || maxDim <= 0) return
        const s = targetMax / maxDim
        const nw = Math.max(8, Math.floor(iw0 * s))
        const nh = Math.max(8, Math.floor(ih0 * s))
        if (!Number.isFinite(nw) || !Number.isFinite(nh)) return
        const scaled = scaleRgbaNearest(data, iw0, ih0, nw, nh)
        if (scaled.length === nw * nh * 4) {
            variants.push({ d: scaled, width: nw, height: nh })
        }
    }
    if (maxDim > 1200) pushScaled(900)
    if (maxDim > 700) pushScaled(520)
    if (maxDim > 500) pushScaled(640)
    if (maxDim < 220) pushScaled(360)
    for (const v of variants) {
        if (
            !v?.d ||
            !Number.isFinite(v.width) ||
            !Number.isFinite(v.height) ||
            v.width < 8 ||
            v.height < 8 ||
            v.d.length !== v.width * v.height * 4
        ) {
            continue
        }
        for (const opt of optionSets) {
            try {
                const code = jsQR(v.d, v.width, v.height, opt)
                if (code?.data) return code
            } catch {
                /* try next option or scale */
            }
        }
    }
    return null
}

/** Full bitmap plus portrait crops, then jsQR per view. */
function decodeQrFromRgba(data, w, h) {
    const iw = Math.floor(Number(w))
    const ih = Math.floor(Number(h))
    if (
        !data ||
        !Number.isFinite(iw) ||
        !Number.isFinite(ih) ||
        iw < 8 ||
        ih < 8 ||
        data.length !== iw * ih * 4
    ) {
        return null
    }
    const candidates = buildRgbaScanCandidates(data, iw, ih)
    for (const c of candidates) {
        const code = decodeQrFromRgbaSingleCanvas(c.d, c.width, c.height)
        if (code) return code
    }
    return null
}

/**
 * Read picked image as base64 for QR decode.
 * Prefer the real file (RNFS): picker `base64` is often wrong/truncated vs `uri`, which breaks UPNG/jsQR.
 */
async function readQrImageBase64(image) {
    const uri = image?.uri
    const isRemote = Boolean(uri && /^https?:\/\//i.test(uri))

    if (uri && !isRemote) {
        const candidates = uri.startsWith('file://')
            ? [uri.replace(/^file:\/\//, ''), uri]
            : [uri, uri.replace(/^file:\/\//, '')]
        for (const p of candidates) {
            if (!p) continue
            try {
                const r = await RNFS.readFile(p, 'base64')
                const clean =
                    typeof r === 'string' ? r.replace(/\s/g, '') : ''
                if (clean.length > 64 && base64LooksLikeQrImageFile(clean)) {
                    return clean
                }
            } catch {
                /* try picker / fetch */
            }
        }
    }

    const fromPicker = normalizeBase64String(image?.base64)
    if (
        fromPicker &&
        fromPicker.length > 64 &&
        base64LooksLikeQrImageFile(fromPicker)
    ) {
        return fromPicker
    }

    if (!uri) return null

    const res = await fetch(uri)
    if (!res.ok) {
        throw new Error(`Could not load image (HTTP ${res.status})`)
    }
    const ab = await res.arrayBuffer()
    return Buffer.from(ab).toString('base64')
}

function rgbToRgbaClamped(rgb, w, h) {
    const iw = Math.floor(Number(w))
    const ih = Math.floor(Number(h))
    if (!rgb || rgb.length !== iw * ih * 3) return null
    const out = new Uint8ClampedArray(iw * ih * 4)
    let o = 0
    for (let i = 0; i < rgb.length; i += 3, o += 4) {
        out[o] = rgb[i]
        out[o + 1] = rgb[i + 1]
        out[o + 2] = rgb[i + 2]
        out[o + 3] = 255
    }
    return out
}

function App({ navigation }) {
    const [btn, setbtn] = useState('caretaker')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [patientLoginName, setPatientLoginName] = useState('')
    const [patientLoginPass, setPatientLoginPass] = useState('')
    const [userType, setuserType] = useState('')
    const pickerOpts = {
        mediaType: 'photo',
        quality: 1,
        selectionLimit: 1,
        includeBase64: true,
        ...(Platform.OS === 'ios' ? { assetRepresentationMode: 'compatible' } : {}),
    }

    const openQrFromAsset = async (image) => {
        try {
            const b64 = await readQrImageBase64(image)
            if (!b64) {
                Alert.alert(
                    'Missing data',
                    'Could not read this image. Try Scan QR code, or pick the PNG/JPEG file again.',
                )
                return
            }
            qrExtract({ ...image, base64: b64 })
        } catch (e) {
            Alert.alert(
                'Could not open image',
                e?.message ||
                    'Try Scan QR code, or save the login QR as PNG and upload again.',
            )
        }
    }
    const getImage = () => {
        launchCamera(
            {
                ...pickerOpts,
            },
            (response) => {
                if (response.didCancel) {
                    console.log('User cancelled');
                } else if (response.errorCode) {
                    console.log('Error:', response.errorMessage);
                } else if (response.assets?.length) {
                    const image = response.assets[0];
                    console.log("Captured Image:", image);

                    openQrFromAsset(image);
                }
            }
        );
    };

    const goPatientApp = (data, qrToken, passcode) => {
        const params = {
            patientId: data.patientId,
            patientName: data.userName || 'Friend',
            qrToken: qrToken || '',
            passcode: passcode || '',
            trainingSessions: Number(
                data?.trainingSessionsCompleted ??
                data?.training_sessions_completed ??
                0,
            ),
        }
        const wIntro =
            data?.wellnessIntroCompleted ?? data?.wellness_intro_completed
        const wellnessDone =
            wIntro !== undefined && wIntro !== null
                ? Boolean(wIntro)
                : Boolean(
                    data?.memoryTrainingCompleted ||
                    data?.memory_training_completed,
                )
        if (!wellnessDone) {
            navigation.replace('PatientIntroQuiz', params)
        } else {
            navigation.replace('PatientHome', params)
        }
    }

    const handlePatientQrLogin = async (qrTokenValue) => {
        try {
            let tok = String(qrTokenValue || '').trim()
            if (!tok) {
                Alert.alert('Login failed', 'Empty QR payload')
                return
            }
            const response = await fetch(`${API_BASE}/auth/patient-qr-login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ qr_token: tok }),
            })
            const data = await response.json()
            if (!response.ok) {
                Alert.alert('Login failed', data?.detail || 'Invalid QR code')
                return
            }
            goPatientApp(data, tok, '')
        } catch (error) {
            Alert.alert('Network error', error?.message || 'Try again')
        }
    }
    const qrExtract = (image) => {
        try {
            const base64 = image.base64
            if (!base64) {
                Alert.alert('Missing data', 'Could not read this image. Try again.')
                return
            }
            if (image.type && /heic|heif/i.test(String(image.type))) {
                Alert.alert(
                    'HEIC photo',
                    'This picture is in HEIC format. In your gallery, duplicate or export it as JPEG or PNG, then upload that file—or use Scan QR code instead.',
                )
                return
            }
            const bytes = new Uint8Array(Buffer.from(base64, 'base64'))
            const looksHeic =
                bytes.length >= 12 &&
                bytes[4] === 0x66 &&
                bytes[5] === 0x74 &&
                bytes[6] === 0x79 &&
                bytes[7] === 0x70
            if (looksHeic && !isPngMagic(bytes) && !isJpegMagic(bytes)) {
                Alert.alert(
                    'HEIC / incompatible format',
                    'Save or export this image as JPEG or PNG, then upload again—or use Scan QR code.',
                )
                return
            }

            const isPng = isPngMagic(bytes)
            const isJpeg = isJpegMagic(bytes)

            let width
            let height
            let data

            if (isPng) {
                let img
                try {
                    img = UPNG.decode(bytes)
                } catch (pngErr) {
                    Alert.alert(
                        'Invalid PNG',
                        String(pngErr?.message || pngErr || 'Could not open this PNG.'),
                    )
                    return
                }
                if (
                    !img ||
                    typeof img.width !== 'number' ||
                    typeof img.height !== 'number' ||
                    img.width < 1 ||
                    img.height < 1 ||
                    !img.data
                ) {
                    Alert.alert(
                        'Invalid PNG',
                        'This file looks like PNG data but has no image size or pixels. Try exporting it again or use Scan QR code.',
                    )
                    return
                }
                let rgbaFlat
                try {
                    // Avoid UPNG.toRGBA8(): animated PNGs can have frames without rect → "height of undefined".
                    // Login QR is always a static image; decodeImage is enough and is stable.
                    rgbaFlat = UPNG.toRGBA8.decodeImage(
                        img.data,
                        img.width,
                        img.height,
                        img,
                    )
                } catch (pngDecodeErr) {
                    Alert.alert(
                        'Invalid PNG',
                        String(
                            pngDecodeErr?.message ||
                                pngDecodeErr ||
                                'Could not decode this PNG.',
                        ),
                    )
                    return
                }
                if (!rgbaFlat || !rgbaFlat.buffer) {
                    Alert.alert(
                        'Invalid PNG',
                        'Could not read pixels from this PNG. Try another file.',
                    )
                    return
                }
                data = Uint8ClampedArray.from(rgbaFlat)
                width = img.width
                height = img.height
            } else if (isJpeg) {
                let decoded
                try {
                    decoded = jpeg.decode(bytes, { useTArray: true })
                } catch (jpegErr) {
                    Alert.alert(
                        'Invalid JPEG',
                        String(jpegErr?.message || jpegErr || 'Could not open this JPEG.'),
                    )
                    return
                }
                if (
                    !decoded ||
                    typeof decoded.width !== 'number' ||
                    typeof decoded.height !== 'number' ||
                    decoded.width < 1 ||
                    decoded.height < 1
                ) {
                    Alert.alert(
                        'Invalid JPEG',
                        'Could not read JPEG dimensions. Try another file or use Scan QR code.',
                    )
                    return
                }
                width = decoded.width
                height = decoded.height
                let raw = decoded.data
                const wj = Math.floor(Number(width))
                const hj = Math.floor(Number(height))
                if (
                    raw &&
                    Number.isFinite(wj) &&
                    Number.isFinite(hj) &&
                    raw.length === wj * hj * 3
                ) {
                    const expanded = rgbToRgbaClamped(raw, wj, hj)
                    if (expanded) {
                        raw = expanded
                    }
                } else if (raw && !(raw instanceof Uint8ClampedArray)) {
                    raw = new Uint8ClampedArray(raw)
                }
                data = raw
            } else {
                Alert.alert(
                    'Unsupported format',
                    'Use a PNG or JPEG photo of the QR code. Saved login QR files are usually PNG.',
                )
                return
            }

            const iw = Math.floor(Number(width))
            const ih = Math.floor(Number(height))
            if (
                !data ||
                !Number.isFinite(iw) ||
                !Number.isFinite(ih) ||
                iw < 8 ||
                ih < 8 ||
                data.length !== iw * ih * 4
            ) {
                Alert.alert(
                    'Unreadable image',
                    'Width/height or pixel data is missing. Pick the QR file again, or use Scan QR code.',
                )
                return
            }

            let qrCode = null
            try {
                qrCode = decodeQrFromRgba(data, iw, ih)
            } catch {
                qrCode = null
            }
            if (qrCode) {
                handlePatientQrLogin(qrCode.data)
            } else {
                Alert.alert(
                    'No QR found',
                    'Pick the saved login QR image from your gallery (the file saved from the caretaker app), not a screenshot of this screen.\n\n' +
                    'The QR must be sharp and take up a large part of the picture. Full-screen screenshots usually make the code too small to read.\n\n' +
                    'Or tap Scan QR code to use the camera.',
                )
            }
        } catch (e) {
            const msg = e?.message || String(e)
            Alert.alert(
                'Could not read image',
                msg.includes('SOI') || msg.includes('JPEG')
                    ? 'This file is not a JPEG. Saved QR images are PNG — try Upload again with the same file after updating the app.'
                    : msg || 'Try another image or use the camera scanner.',
            )
        }
    }

    const handleImage = () => {

        launchImageLibrary(
            {
                ...pickerOpts,
            },
            (response) => {
                if (response.didCancel) {
                    console.log('User cancelled');
                }
                else if (response.errorCode) {
                    console.log('Error :', response.errorMessage);
                } else if (response.assets?.length) {
                    const image = response.assets[0];
                    console.log('Selected Image ', image);
                    openQrFromAsset(image);
                }

            }
        )

    }
    const handleLogin = async () => {
        try {
            if (btn === 'patient') {
                if (!patientLoginName.trim() || !patientLoginPass) {
                    Alert.alert('Missing', 'Enter the patient name and passcode.')
                    return
                }
            } else if (btn === 'caretaker' || btn === 'admin') {
                if (!email.trim() || !password) {
                    Alert.alert('Missing', 'Enter email and password.')
                    return
                }
            }

            const response = await fetch(`${API_BASE}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(
                    btn === 'patient'
                        ? {
                            email: patientLoginName.trim(),
                            password: patientLoginPass,
                            userType: 'patient',
                        }
                        : {
                            email,
                            password,
                            userType: btn === 'admin' ? 'admin' : 'caretaker',
                        },
                ),
            });

            const data = await response.json();

            if (!response.ok) {
                Alert.alert(
                    'Login failed',
                    data?.detail || 'User not recognized',
                );
                return;
            }

            // Normalize the backend payload so the dashboard always sees
            // a consistent shape (handles the UserEmail/userEmail casing
            // and the missing space between firstName + lastName).
            const user = {
                userName: data?.userName ?? '',
                userEmail: data?.userEmail ?? data?.UserEmail ?? '',
                userType: data?.userType ?? btn,
                accessToken: data?.access_token ?? null,
            };

            if (user.userType === 'caretaker') {
                navigation.replace('CaretakerDashboard', { user });
            } else if (user.userType === 'admin') {
                navigation.replace('AdminConsole', {
                    user: {
                        userName: data?.userName ?? 'Administrator',
                        userEmail: data?.UserEmail ?? data?.userEmail ?? email.trim(),
                        userType: 'admin',
                        accessToken: data?.access_token ?? '',
                    },
                });
            } else if (user.userType === 'patient') {
                goPatientApp(
                    {
                        patientId: data.patientId,
                        userName: data.userName,
                        memoryTrainingCompleted: data.memoryTrainingCompleted,
                        wellnessIntroCompleted: data.wellnessIntroCompleted,
                        trainingSessionsCompleted: data.trainingSessionsCompleted,
                    },
                    '',
                    patientLoginPass,
                )
            } else {
                Alert.alert('Login successful');
            }
        } catch (error) {
            console.log('LOGIN ERROR:', error);
            Alert.alert('Network Error', 'Unable to connect to server');
        }
    };

    return (
        <View style={styles.root}>
            <StatusBar
                translucent
                backgroundColor="transparent"
                barStyle="dark-content"
            />

            {/* Soft sky-blue background gradient */}
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />

            {/* Subtle accent blobs */}
            <View style={styles.blobTopRight}>
                <LinearGradient
                    colors={['rgba(142,28,207,0.22)', 'rgba(142,28,207,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>
            <View style={styles.blobBottomLeft}>
                <LinearGradient
                    colors={['rgba(26,167,201,0.20)', 'rgba(26,167,201,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>

            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={{ flex: 1 }}
                >
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* Header */}
                        <View style={styles.header}>
                            <Text style={styles.eyebrow}>SIGN IN</Text>
                            <Text style={styles.title}>Welcome Back</Text>
                            <Text style={styles.subtitle}>
                                Sign in to continue your wellness journey
                            </Text>
                        </View>

                        {/* Form card */}
                        <View style={styles.card}>
                            {/* Segmented toggle */}
                            <View style={styles.segment}>
                                <Pressable
                                    onPress={() => setbtn('caretaker')}
                                    style={styles.segmentItemWrap}
                                    android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
                                >
                                    <LinearGradient
                                        colors={
                                            btn === 'caretaker'
                                                ? [COLORS.primary, COLORS.primaryEnd]
                                                : ['transparent', 'transparent']
                                        }
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.segmentItem}
                                    >
                                        <Text
                                            style={[
                                                styles.segmentText,
                                                btn === 'caretaker'
                                                    ? styles.segmentTextActive
                                                    : styles.segmentTextInactive,
                                            ]}
                                        >
                                            CareTaker
                                        </Text>
                                    </LinearGradient>
                                </Pressable>
                                <Pressable
                                    onPress={() => setbtn('patient')}
                                    style={styles.segmentItemWrap}
                                    android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
                                >
                                    <LinearGradient
                                        colors={
                                            btn === 'patient'
                                                ? [COLORS.primary, COLORS.primaryEnd]
                                                : ['transparent', 'transparent']
                                        }
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.segmentItem}
                                    >
                                        <Text
                                            style={[
                                                styles.segmentText,
                                                btn === 'patient'
                                                    ? styles.segmentTextActive
                                                    : styles.segmentTextInactive,
                                            ]}
                                        >
                                            Patient
                                        </Text>
                                    </LinearGradient>
                                </Pressable>
                                <Pressable
                                    onPress={() => setbtn('admin')}
                                    style={styles.segmentItemWrap}
                                    android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
                                >
                                    <LinearGradient
                                        colors={
                                            btn === 'admin'
                                                ? [COLORS.primary, COLORS.primaryEnd]
                                                : ['transparent', 'transparent']
                                        }
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.segmentItem}
                                    >
                                        <Text
                                            style={[
                                                styles.segmentTextSmall,
                                                btn === 'admin'
                                                    ? styles.segmentTextActive
                                                    : styles.segmentTextInactive,
                                            ]}
                                        >
                                            Admin
                                        </Text>
                                    </LinearGradient>
                                </Pressable>
                            </View>

                            {btn === 'caretaker' || btn === 'admin' ? (
                                <View style={styles.form}>
                                    <View style={styles.field}>
                                        <Text style={styles.label}>Email</Text>
                                        <View style={styles.inputContainer}>
                                            <Icon name="mail" size={20} color={COLORS.placeholder} />
                                            <TextInput
                                                onChangeText={setEmail}
                                                placeholder="Enter your email"
                                                placeholderTextColor={COLORS.placeholder}
                                                style={styles.input}
                                                keyboardType="email-address"
                                                autoCapitalize="none"
                                            />
                                        </View>
                                    </View>

                                    <View style={styles.field}>
                                        <Text style={styles.label}>Password</Text>
                                        <View style={styles.inputContainer}>
                                            <Icon name="lock" size={20} color={COLORS.placeholder} />
                                            <TextInput
                                                onChangeText={setPassword}
                                                placeholder="Password"
                                                placeholderTextColor={COLORS.placeholder}
                                                style={styles.input}
                                                secureTextEntry
                                            />
                                        </View>
                                    </View>

                                    <Pressable
                                        onPress={handleLogin}
                                        android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
                                        style={({ pressed }) => [
                                            styles.ctaShadow,
                                            pressed && styles.ctaPressed,
                                        ]}
                                    >
                                        <LinearGradient
                                            colors={[COLORS.primary, COLORS.primaryEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cta}
                                        >
                                            <Text style={styles.ctaText}>
                                                {btn === 'admin' ? 'Admin login' : 'Login'}
                                            </Text>
                                        </LinearGradient>
                                    </Pressable>

                                    {btn === 'admin' ? (
                                        <Text style={styles.adminHint}>
                                            Server env seeds the admin account: ADMIN_EMAIL and
                                            ADMIN_PASSWORD (restart API after changes).
                                        </Text>
                                    ) : null}

                                    {btn === 'caretaker' ? (
                                        <View style={styles.footerRow}>
                                            <Text style={styles.footerMuted}>Dont Have an account?</Text>
                                            <Pressable
                                                onPress={() => {
                                                    navigation.navigate('CaretakerSignup');
                                                }}
                                                hitSlop={8}
                                            >
                                                <Text style={styles.footerLink}> Signup</Text>
                                            </Pressable>
                                        </View>
                                    ) : null}
                                </View>
                            ) : (
                                <View style={styles.form}>
                                    <Text style={styles.qrHeading}>Scan Your QRcode to Login</Text>

                                    <View style={styles.qrFrame}>
                                        <View style={styles.qrCornerTL} />
                                        <View style={styles.qrCornerTR} />
                                        <View style={styles.qrCornerBL} />
                                        <View style={styles.qrCornerBR} />
                                        <MaterialIcon
                                            name="qrcode-scan"
                                            size={110}
                                            color={COLORS.textDark}
                                        />
                                    </View>

                                    <Pressable
                                        onPress={getImage}
                                        android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
                                        style={({ pressed }) => [
                                            styles.ctaShadow,
                                            pressed && styles.ctaPressed,
                                        ]}
                                    >
                                        <LinearGradient
                                            colors={[COLORS.primary, COLORS.primaryEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cta}
                                        >
                                            <Text style={styles.ctaText}>Scan Qr code</Text>
                                        </LinearGradient>
                                    </Pressable>

                                    <Pressable onPress={handleImage} style={styles.uploadRow} hitSlop={8}>
                                        <Text style={styles.uploadLink}>Upload an Image file</Text>
                                    </Pressable>

                                    <Text style={styles.patientDivider}>or sign in with name</Text>
                                    <View style={styles.field}>
                                        <Text style={styles.label}>Patient name</Text>
                                        <View style={styles.inputContainer}>
                                            <Icon name="user" size={20} color={COLORS.placeholder} />
                                            <TextInput
                                                onChangeText={setPatientLoginName}
                                                placeholder="Exact name from your profile"
                                                placeholderTextColor={COLORS.placeholder}
                                                style={styles.input}
                                                autoCapitalize="words"
                                            />
                                        </View>
                                    </View>
                                    <View style={styles.field}>
                                        <Text style={styles.label}>Passcode</Text>
                                        <View style={styles.inputContainer}>
                                            <Icon name="lock" size={20} color={COLORS.placeholder} />
                                            <TextInput
                                                onChangeText={setPatientLoginPass}
                                                placeholder="Passcode"
                                                placeholderTextColor={COLORS.placeholder}
                                                style={styles.input}
                                                secureTextEntry
                                            />
                                        </View>
                                    </View>
                                    <Pressable
                                        onPress={handleLogin}
                                        android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
                                        style={({ pressed }) => [
                                            styles.ctaShadow,
                                            pressed && styles.ctaPressed,
                                        ]}
                                    >
                                        <LinearGradient
                                            colors={[COLORS.primary, COLORS.primaryEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cta}
                                        >
                                            <Text style={styles.ctaText}>Patient login</Text>
                                        </LinearGradient>
                                    </Pressable>
                                </View>
                            )}
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </View>
    )

}
const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: COLORS.bgTop,
    },
    safe: { flex: 1 },
    scroll: {
        flexGrow: 1,
        paddingBottom: 30,
    },

    // Decorative blobs
    blobTopRight: {
        position: 'absolute',
        top: -100,
        right: -100,
        width: 300,
        height: 300,
        borderRadius: 150,
        overflow: 'hidden',
    },
    blobBottomLeft: {
        position: 'absolute',
        bottom: -120,
        left: -110,
        width: 320,
        height: 320,
        borderRadius: 160,
        overflow: 'hidden',
    },

    // Header
    header: {
        paddingHorizontal: 28,
        paddingTop: 36,
        paddingBottom: 24,
    },
    eyebrow: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        letterSpacing: 3,
        color: COLORS.primary,
        marginBottom: 6,
    },
    title: {
        fontFamily: 'Poppins-Bold',
        fontSize: 32,
        color: COLORS.textDark,
        letterSpacing: 0.3,
    },
    subtitle: {
        fontFamily: 'Poppins-Regular',
        fontSize: 14,
        color: COLORS.textMuted,
        marginTop: 4,
    },

    // Card
    card: {
        marginHorizontal: 16,
        backgroundColor: COLORS.card,
        borderRadius: 28,
        paddingHorizontal: 22,
        paddingTop: 22,
        paddingBottom: 26,
        shadowColor: '#1A2238',
        shadowOpacity: 0.10,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 10,
    },

    // Segment
    segment: {
        flexDirection: 'row',
        backgroundColor: COLORS.inputBg,
        borderRadius: 999,
        padding: 4,
        marginBottom: 22,
    },
    segmentItemWrap: {
        flex: 1,
        borderRadius: 999,
        overflow: 'hidden',
    },
    segmentItem: {
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 999,
    },
    segmentText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        letterSpacing: 0.2,
    },
    segmentTextSmall: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        letterSpacing: 0.1,
    },
    segmentTextActive: { color: '#FFFFFF' },
    segmentTextInactive: { color: COLORS.textMuted },

    adminHint: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        textAlign: 'center',
        marginTop: 12,
        lineHeight: 18,
        paddingHorizontal: 8,
    },

    // Form
    form: { gap: 14 },
    field: { gap: 8 },
    label: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.textDark,
        marginLeft: 4,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.inputBg,
        borderRadius: 14,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: COLORS.inputBorder,
    },
    input: {
        flex: 1,
        paddingVertical: Platform.OS === 'ios' ? 14 : 12,
        paddingLeft: 10,
        fontFamily: 'Poppins-Regular',
        fontSize: 15,
        color: COLORS.textDark,
    },

    // CTA
    ctaShadow: {
        marginTop: 18,
        borderRadius: 999,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.3,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 10 },
        elevation: 10,
    },
    ctaPressed: { transform: [{ scale: 0.98 }], shadowOpacity: 0.18 },
    cta: {
        paddingVertical: 16,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaText: {
        color: '#fff',
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16.5,
        letterSpacing: 0.3,
    },

    footerRow: {
        marginTop: 18,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerMuted: {
        fontFamily: 'Poppins-Regular',
        fontSize: 14,
        color: COLORS.textMuted,
    },
    footerLink: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.primary,
    },

    // Patient (QR)
    qrHeading: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 17,
        color: COLORS.textDark,
        textAlign: 'center',
        marginTop: 4,
    },
    qrFrame: {
        alignSelf: 'center',
        width: 180,
        height: 180,
        borderRadius: 24,
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
        marginVertical: 18,
    },
    qrCornerTL: {
        position: 'absolute',
        top: 10,
        left: 10,
        width: 22,
        height: 22,
        borderTopWidth: 3,
        borderLeftWidth: 3,
        borderColor: COLORS.primary,
        borderTopLeftRadius: 6,
    },
    qrCornerTR: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 22,
        height: 22,
        borderTopWidth: 3,
        borderRightWidth: 3,
        borderColor: COLORS.primaryEnd,
        borderTopRightRadius: 6,
    },
    qrCornerBL: {
        position: 'absolute',
        bottom: 10,
        left: 10,
        width: 22,
        height: 22,
        borderBottomWidth: 3,
        borderLeftWidth: 3,
        borderColor: COLORS.primary,
        borderBottomLeftRadius: 6,
    },
    qrCornerBR: {
        position: 'absolute',
        bottom: 10,
        right: 10,
        width: 22,
        height: 22,
        borderBottomWidth: 3,
        borderRightWidth: 3,
        borderColor: COLORS.primaryEnd,
        borderBottomRightRadius: 6,
    },
    uploadRow: { marginTop: 16, alignSelf: 'center' },
    uploadLink: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 15,
        color: COLORS.primaryEnd,
        textDecorationLine: 'underline',
    },
    patientDivider: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textMuted,
        textAlign: 'center',
        marginTop: 22,
        marginBottom: 8,
    },
})
export default App
