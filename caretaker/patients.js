import React, { useCallback, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    ScrollView,
    StatusBar,
    Image,
    ActivityIndicator,
    RefreshControl,
    Share,
    Alert,
    Platform,
    PermissionsAndroid,
    NativeModules,
    TextInput,
} from 'react-native'
import { Buffer } from 'buffer'
import RNFS from 'react-native-fs'
import { CameraRoll } from '@react-native-camera-roll/camera-roll'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { useFocusEffect } from '@react-navigation/native'

import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#D4E5F5',
    bgBottom: '#EAF3FB',
    card: '#FFFFFF',
    textDark: '#0F172A',
    textMuted: '#475569',
    textSubtle: '#64748B',
    divider: '#E5ECF3',
    primary: '#8E1CCF',
    primarySoft: '#F3E8FB',
    cyan: '#1AA7C9',
    cyanSoft: '#E0F4FA',
    pink: '#FF4D7E',
    chipBg: '#F3E8FB',
    chipBorder: '#E8D4F5',
    chipText: '#8E1CCF',
    soft: '#F5F7FB',
    softBlue: '#EEF6FF',
    bannerBorder: '#D6E7F8',
    success: '#16A34A',
}

const safeParseInterests = (raw) => {
    if (!raw) return []
    if (Array.isArray(raw)) return raw
    try {
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed : []
    } catch {
        return String(raw)
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
    }
}

const photoUriOf = (p) => {
    const path = p?.profile_photo_path
    if (!path) return null
    // Legacy placeholder from older backend; file was never on disk → avoid 404 requests
    if (String(path).replace(/\\/g, '/') === 'static/default.jpg') return null
    if (path.startsWith('http')) return path
    return `${API_BASE}/${path.replace(/^\/+/, '')}`
}

function Patients({ navigation, route }) {
    const caretakerEmail =
        route?.params?.caretakerEmail ||
        route?.params?.user?.userEmail ||
        ''

    const [patients, setPatients] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [errorMsg, setErrorMsg] = useState('')
    const [expandedId, setExpandedId] = useState(null)
    const [savingQrId, setSavingQrId] = useState(null)
    const [delegations, setDelegations] = useState([])
    const [delegateEmailDraft, setDelegateEmailDraft] = useState('')

    const fetchPatients = useCallback(async () => {
        if (!caretakerEmail) {
            setErrorMsg('Missing caretaker email')
            setLoading(false)
            return
        }
        try {
            setErrorMsg('')
            const url = `${API_BASE}/dashboard/patients?email=${encodeURIComponent(
                caretakerEmail,
            )}`
            const res = await fetch(url, {
                headers: { Accept: 'application/json' },
            })
            if (!res.ok) {
                throw new Error(`Request failed (${res.status})`)
            }
            const data = await res.json()
            setPatients(Array.isArray(data) ? data : [])
            try {
                const dres = await fetch(
                    `${API_BASE}/dashboard/patient-delegations?email=${encodeURIComponent(
                        caretakerEmail,
                    )}`,
                    { headers: { Accept: 'application/json' } },
                )
                if (dres.ok) {
                    const djson = await dres.json()
                    setDelegations(Array.isArray(djson) ? djson : [])
                } else {
                    setDelegations([])
                }
            } catch {
                setDelegations([])
            }
        } catch (err) {
            setErrorMsg(err?.message || 'Could not load patients')
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [caretakerEmail])

    const onRefresh = useCallback(() => {
        setRefreshing(true)
        fetchPatients()
    }, [fetchPatients])

    useFocusEffect(
        useCallback(() => {
            fetchPatients()
        }, [fetchPatients]),
    )

    const toggleExpand = (id) => {
        setExpandedId((curr) => (curr === id ? null : id))
    }

    const handleShareQr = async (p) => {
        try {
            await Share.share({
                title: `${p.name}'s QR login code`,
                message:
                    `${p.name}'s QR login code:\n` +
                    `${API_BASE}/patients/${p.id}/qr.png\n\n` +
                    `(Caretaker: ${p.caretaker_email || ''})`,
            })
        } catch (err) {
            Alert.alert('Share failed', err?.message || 'Could not share')
        }
    }

    const ensureAndroidSavePermission = async () => {
        if (Platform.OS !== 'android') return true
        const api = Platform.Version
        try {
            if (api >= 33) {
                const r = await PermissionsAndroid.request(
                    PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES,
                )
                return r === PermissionsAndroid.RESULTS.GRANTED
            }
            if (api <= 28) {
                const r = await PermissionsAndroid.request(
                    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
                )
                return r === PermissionsAndroid.RESULTS.GRANTED
            }
        } catch {
            /* continue; save may still work on scoped storage */
        }
        return true
    }

    const handleSaveQrImage = async (p) => {
        const qrUrl = `${API_BASE}/patients/${p.id}/qr.png`
        setSavingQrId(p.id)
        try {
            const okPerm = await ensureAndroidSavePermission()
            if (!okPerm) {
                Alert.alert(
                    'Permission needed',
                    'Allow photo or storage access so the QR image can be saved to your gallery.',
                )
                return
            }

            const hasRnfs = Boolean(
                NativeModules.RNFSManager && RNFS.CachesDirectoryPath,
            )

            let fileUri
            if (hasRnfs) {
                const localPath = `${RNFS.CachesDirectoryPath}/patient-${p.id}-qr-login.png`
                const { statusCode } = await RNFS.downloadFile({
                    fromUrl: qrUrl,
                    toFile: localPath,
                }).promise
                if (statusCode < 200 || statusCode >= 300) {
                    throw new Error(`Could not download QR (HTTP ${statusCode})`)
                }
                fileUri = localPath.startsWith('file://')
                    ? localPath
                    : `file://${localPath}`
            } else if (Platform.OS === 'ios') {
                const res = await fetch(qrUrl)
                if (!res.ok) {
                    throw new Error(`Could not download QR (HTTP ${res.status})`)
                }
                const b64 = Buffer.from(await res.arrayBuffer()).toString(
                    'base64',
                )
                fileUri = `data:image/png;base64,${b64}`
            } else {
                Alert.alert(
                    'Rebuild the app',
                    'Saving the QR needs the native file module linked. Run a clean Android build (e.g. cd android && gradlew clean, then npx react-native run-android). Until then, use Share link to send the QR image URL.',
                    [
                        { text: 'OK', style: 'cancel' },
                        {
                            text: 'Share link',
                            onPress: () => handleShareQr(p),
                        },
                    ],
                )
                return
            }

            await CameraRoll.save(fileUri, { type: 'photo' })

            Alert.alert(
                'Saved to gallery',
                `"${p.name}" login QR is in your photos. On patient login, tap Upload an image and choose this picture.`,
            )
        } catch (err) {
            Alert.alert(
                'Save failed',
                err?.message ||
                    'Could not save the QR image. Check your connection and try again.',
            )
        } finally {
            setSavingQrId(null)
        }
    }

    const handleAddPatient = () => {
        const onlyShared =
            patients.length > 0 &&
            patients.every((row) => Boolean(row.delegate_access))
        if (onlyShared) {
            Alert.alert(
                'Primary account only',
                'Adding a new patient is only available on your own caretaker account. Patients shared with you by another caretaker cannot add new profiles here.',
            )
            return
        }
        navigation.navigate('AddPatient', {
            caretakerEmail,
            user: route?.params?.user,
        })
    }

    const handleAddDelegate = async (p) => {
        const em = delegateEmailDraft.trim()
        if (!em) {
            Alert.alert('Email', 'Enter the co-caretaker’s login email.')
            return
        }
        try {
            const res = await fetch(
                `${API_BASE}/dashboard/patient-delegations?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        patient_id: p.id,
                        delegate_email: em,
                    }),
                },
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(
                    typeof data?.detail === 'string'
                        ? data.detail
                        : 'Could not assign',
                )
            }
            setDelegateEmailDraft('')
            await fetchPatients()
            Alert.alert(
                'Co-caretaker assigned',
                `${em} can now open this patient from their Patients list and use memories, quiz, and library the same as you.`,
            )
        } catch (err) {
            Alert.alert('Assign failed', err?.message || 'Try again')
        }
    }

    const handleRemoveDelegate = (shareId, delegateEmail, patientName) => {
        Alert.alert(
            'Remove co-caretaker?',
            `${delegateEmail} will lose access to ${patientName || 'this patient'}.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const res = await fetch(
                                `${API_BASE}/dashboard/patient-delegations/${shareId}?email=${encodeURIComponent(
                                    caretakerEmail,
                                )}`,
                                { method: 'DELETE' },
                            )
                            if (!res.ok) {
                                const d = await res.json().catch(() => ({}))
                                throw new Error(d?.detail || 'Remove failed')
                            }
                            await fetchPatients()
                        } catch (e) {
                            Alert.alert('Error', e?.message || 'Remove failed')
                        }
                    },
                },
            ],
        )
    }

    const handleOpenMemories = (p) => {
        navigation.navigate('PatientMemories', {
            caretakerEmail,
            patientId: p.id,
            patientName: p.name,
            interests: safeParseInterests(p.interests),
            user: route?.params?.user,
        })
    }

    const handleOpenLibrary = (p) => {
        navigation.navigate('GenericMemoryLibrary', {
            caretakerEmail,
            patientId: p.id,
            user: route?.params?.user,
        })
    }

    const handleOpenQuizPool = (p) => {
        navigation.navigate('CaretakerPatientQuizPool', {
            caretakerEmail,
            patientId: p.id,
            patientName: p.name,
            user: route?.params?.user,
        })
    }

    return (
        <View style={styles.root}>
            <StatusBar
                translucent
                backgroundColor="transparent"
                barStyle="dark-content"
            />

            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />

            <View style={styles.blobTopRight}>
                <LinearGradient
                    colors={['rgba(142,28,207,0.18)', 'rgba(142,28,207,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>
            <View style={styles.blobBottomLeft}>
                <LinearGradient
                    colors={['rgba(26,167,201,0.18)', 'rgba(26,167,201,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>

            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.header}>
                    <Pressable
                        onPress={() => navigation.goBack()}
                        style={({ pressed }) => [
                            styles.iconBtn,
                            pressed && styles.iconBtnPressed,
                        ]}
                        hitSlop={10}
                    >
                        <Feather
                            name="arrow-left"
                            size={21}
                            color={COLORS.textDark}
                        />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerTitle}>Patients</Text>
                        <Text style={styles.headerSubtitle}>
                            Manage profiles & memories
                        </Text>
                    </View>
                    <LinearGradient
                        colors={[COLORS.primary, COLORS.cyan]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.addIconRing}
                    >
                        <Pressable
                            onPress={handleAddPatient}
                            style={({ pressed }) => [
                                styles.addIconInner,
                                pressed && { opacity: 0.92 },
                            ]}
                            hitSlop={6}
                        >
                            <Feather
                                name="plus"
                                size={21}
                                color={COLORS.primary}
                            />
                        </Pressable>
                    </LinearGradient>
                </View>

                <ScrollView
                    contentContainerStyle={styles.scroll}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor={COLORS.primary}
                            colors={[COLORS.primary, COLORS.cyan]}
                        />
                    }
                >
                    <View style={styles.heroCard}>
                        <LinearGradient
                            colors={[
                                'rgba(142,28,207,0.08)',
                                'rgba(26,167,201,0.08)',
                            ]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFill}
                        />
                        <View style={styles.heroIconWrap}>
                            <MaterialIcon
                                name="account-heart-outline"
                                size={26}
                                color={COLORS.primary}
                            />
                        </View>
                        <View style={styles.heroTextCol}>
                            <Text style={styles.heroTitle}>
                                Manage your patients and their memories
                            </Text>
                            <Text style={styles.heroSubtitle}>
                                Add profiles, upload personal memories, and share
                                QR codes for patient login.
                            </Text>
                        </View>
                    </View>

                    <Pressable
                        onPress={handleAddPatient}
                        android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
                        style={({ pressed }) => [
                            styles.heroCtaShadow,
                            pressed && { transform: [{ scale: 0.98 }] },
                        ]}
                    >
                        <LinearGradient
                            colors={['#2563EB', '#1AA7C9']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.heroCta}
                        >
                            <Feather name="plus" size={20} color="#FFFFFF" />
                            <Text style={styles.heroCtaText}>Add New Patient</Text>
                        </LinearGradient>
                    </Pressable>

                    {loading && patients.length === 0 && (
                        <View style={styles.loadingCard}>
                            <ActivityIndicator
                                size="large"
                                color={COLORS.primary}
                            />
                            <Text style={styles.loadingText}>
                                Loading patients...
                            </Text>
                        </View>
                    )}

                    {!!errorMsg && (
                        <View style={styles.errorBanner}>
                            <View style={styles.errorIconWrap}>
                                <Feather
                                    name="alert-circle"
                                    size={18}
                                    color="#B00020"
                                />
                            </View>
                            <Text style={styles.errorText}>{errorMsg}</Text>
                        </View>
                    )}

                    {!loading && patients.length === 0 && !errorMsg && (
                        <View style={styles.emptyCard}>
                            <LinearGradient
                                colors={[COLORS.primarySoft, COLORS.cyanSoft]}
                                style={styles.emptyGradient}
                            >
                                <MaterialIcon
                                    name="account-multiple-plus-outline"
                                    size={48}
                                    color={COLORS.primary}
                                />
                            </LinearGradient>
                            <Text style={styles.emptyTitle}>No patients yet</Text>
                            <Text style={styles.emptySubtitle}>
                                Start by adding someone you care for. You can
                                upload memories and share login QR codes anytime.
                            </Text>
                            <Pressable
                                onPress={handleAddPatient}
                                style={({ pressed }) => [
                                    styles.emptyCtaShadow,
                                    pressed && {
                                        transform: [{ scale: 0.98 }],
                                    },
                                ]}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.emptyCta}
                                >
                                    <Feather
                                        name="user-plus"
                                        size={17}
                                        color="#FFFFFF"
                                    />
                                    <Text style={styles.emptyCtaText}>
                                        Add your first patient
                                    </Text>
                                </LinearGradient>
                            </Pressable>
                        </View>
                    )}

                    {patients.map((p) => {
                        const isOpen = expandedId === p.id
                        const interests = safeParseInterests(p.interests)
                        const photo = photoUriOf(p)
                        const qrUri = `${API_BASE}/patients/${p.id}/qr.png`
                        const previewInterests = interests.slice(0, 4)
                        const patientDelegations = delegations.filter(
                            (d) => d.patient_id === p.id,
                        )

                        return (
                            <View
                                key={p.id}
                                style={[
                                    styles.patientCard,
                                    isOpen && styles.patientCardOpen,
                                ]}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cardAccentBar}
                                />

                                <Pressable
                                    onPress={() => toggleExpand(p.id)}
                                    android_ripple={{
                                        color: 'rgba(0,0,0,0.04)',
                                    }}
                                    style={styles.cardHead}
                                >
                                    <LinearGradient
                                        colors={[COLORS.primary, COLORS.cyan]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.avatarRing}
                                    >
                                        <View style={styles.avatarInner}>
                                            {photo ? (
                                                <Image
                                                    source={{ uri: photo }}
                                                    style={styles.avatar}
                                                />
                                            ) : (
                                                <LinearGradient
                                                    colors={[
                                                        '#A855F7',
                                                        '#22D3EE',
                                                    ]}
                                                    style={styles.avatar}
                                                >
                                                    <Text
                                                        style={
                                                            styles.avatarInitials
                                                        }
                                                    >
                                                        {(p.name || 'P')
                                                            .trim()
                                                            .charAt(0)
                                                            .toUpperCase()}
                                                    </Text>
                                                </LinearGradient>
                                            )}
                                        </View>
                                    </LinearGradient>

                                    <View style={styles.cardHeadText}>
                                        <Text
                                            style={styles.patientName}
                                            numberOfLines={1}
                                        >
                                            {p.name || 'Unnamed Patient'}
                                        </Text>
                                        {p.delegate_access ? (
                                            <View style={styles.sharedBadge}>
                                                <Text style={styles.sharedBadgeTxt}>
                                                    Shared with you
                                                </Text>
                                            </View>
                                        ) : null}
                                        <Text
                                            style={styles.patientMeta}
                                            numberOfLines={1}
                                        >
                                            {[
                                                p.age != null && p.age !== ''
                                                    ? `${p.age} years`
                                                    : null,
                                                p.relation,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ') || 'No details'}
                                        </Text>
                                        {p.profession ? (
                                            <View style={styles.proRow}>
                                                <MaterialIcon
                                                    name="briefcase-outline"
                                                    size={12}
                                                    color={COLORS.textSubtle}
                                                />
                                                <Text
                                                    style={styles.proText}
                                                    numberOfLines={1}
                                                >
                                                    {p.profession}
                                                </Text>
                                            </View>
                                        ) : null}
                                        {previewInterests.length > 0 && (
                                            <View style={styles.interestRow}>
                                                {previewInterests.map((it, idx) => (
                                                    <View
                                                        key={`${it}-${idx}`}
                                                        style={
                                                            styles.interestPill
                                                        }
                                                    >
                                                        <Text
                                                            style={
                                                                styles.interestPillText
                                                            }
                                                            numberOfLines={1}
                                                        >
                                                            {it}
                                                        </Text>
                                                    </View>
                                                ))}
                                            </View>
                                        )}
                                    </View>

                                    <View
                                        style={[
                                            styles.chevronWrap,
                                            isOpen && styles.chevronOpen,
                                        ]}
                                    >
                                        <Feather
                                            name="chevron-down"
                                            size={19}
                                            color={COLORS.textMuted}
                                        />
                                    </View>
                                </Pressable>

                                <View style={styles.actionDivider} />

                                <View style={styles.cardActionsCol}>
                                    <Pressable
                                        onPress={() => handleOpenMemories(p)}
                                        android_ripple={{
                                            color: 'rgba(255,255,255,0.18)',
                                        }}
                                        style={({ pressed }) => [
                                            styles.memoriesBtnShadow,
                                            pressed && {
                                                transform: [{ scale: 0.98 }],
                                            },
                                        ]}
                                    >
                                        <LinearGradient
                                            colors={[
                                                COLORS.primary,
                                                COLORS.cyan,
                                            ]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.memoriesBtn}
                                        >
                                            <MaterialIcon
                                                name="image-multiple-outline"
                                                size={17}
                                                color="#FFFFFF"
                                            />
                                            <Text
                                                style={styles.memoriesBtnText}
                                                numberOfLines={1}
                                            >
                                                Memories
                                            </Text>
                                            <Feather
                                                name="arrow-right"
                                                size={15}
                                                color="#FFFFFF"
                                            />
                                        </LinearGradient>
                                    </Pressable>

                                    <View style={styles.cardActionsSubRow}>
                                        <Pressable
                                            onPress={() =>
                                                handleOpenLibrary(p)
                                            }
                                            style={({ pressed }) => [
                                                styles.shopBtn,
                                                pressed && {
                                                    backgroundColor: '#F3E8FB',
                                                },
                                            ]}
                                        >
                                            <Feather
                                                name="shopping-bag"
                                                size={16}
                                                color={COLORS.primary}
                                            />
                                            <Text
                                                style={styles.shopBtnText}
                                                numberOfLines={1}
                                            >
                                                Library
                                            </Text>
                                        </Pressable>

                                        <Pressable
                                            onPress={() => handleOpenQuizPool(p)}
                                            style={({ pressed }) => [
                                                styles.quizPoolBtn,
                                                pressed && {
                                                    backgroundColor: '#E0F4FA',
                                                },
                                            ]}
                                        >
                                            <MaterialIcon
                                                name="puzzle-outline"
                                                size={17}
                                                color={COLORS.cyan}
                                            />
                                            <Text
                                                style={styles.quizPoolBtnText}
                                                numberOfLines={1}
                                            >
                                                Quiz pool
                                            </Text>
                                        </Pressable>

                                        <Pressable
                                            onPress={() =>
                                                toggleExpand(p.id)
                                            }
                                            style={({ pressed }) => [
                                                styles.detailsBtn,
                                                pressed && {
                                                    backgroundColor: '#E8EDF4',
                                                },
                                            ]}
                                        >
                                            <Feather
                                                name={
                                                    isOpen
                                                        ? 'chevrons-up'
                                                        : 'info'
                                                }
                                                size={15}
                                                color={COLORS.primary}
                                            />
                                            <Text
                                                style={styles.detailsBtnText}
                                                numberOfLines={1}
                                            >
                                                {isOpen ? 'Hide' : 'Details'}
                                            </Text>
                                        </Pressable>
                                    </View>
                                </View>

                                {isOpen && (
                                    <View style={styles.cardBody}>
                                        <Section title="Details" dotColor={COLORS.primary}>
                                            <View style={styles.detailPanel}>
                                                <DetailRow
                                                    icon="hash"
                                                    label="Patient ID"
                                                    value={p.login_id || '—'}
                                                />
                                                <DetailRow
                                                    icon="key"
                                                    label="Passcode"
                                                    value={p.passcode || '—'}
                                                />
                                                <DetailRow
                                                    icon="calendar"
                                                    label="Date of Birth"
                                                    value={p.dob || '—'}
                                                />
                                                <DetailRow
                                                    icon="map-pin"
                                                    label="Location"
                                                    value={p.location || '—'}
                                                />
                                            </View>
                                        </Section>

                                        {interests.length > 0 && (
                                            <Section
                                                title="Interests"
                                                dotColor={COLORS.pink}
                                            >
                                                <View style={styles.chipsRow}>
                                                    {interests.map((it, idx) => (
                                                        <View
                                                            key={`${it}-${idx}`}
                                                            style={styles.chip}
                                                        >
                                                            <Text
                                                                style={
                                                                    styles.chipText
                                                                }
                                                            >
                                                                {it}
                                                            </Text>
                                                        </View>
                                                    ))}
                                                </View>
                                            </Section>
                                        )}

                                        {!!p.medical_info && (
                                            <Section
                                                title="Medical Info"
                                                dotColor={COLORS.success}
                                            >
                                                <View style={styles.medicalBox}>
                                                    <Text
                                                        style={styles.bodyText}
                                                    >
                                                        {p.medical_info}
                                                    </Text>
                                                </View>
                                            </Section>
                                        )}

                                        {!p.delegate_access && (
                                            <Section
                                                title="Co-caretakers"
                                                dotColor="#7C3AED"
                                            >
                                                <Text style={styles.coCaretakerHelp}>
                                                    Add another registered caretaker by
                                                    email. They will see this patient on
                                                    their own Patients list and can use
                                                    memories, quiz pool, and library
                                                    purchases for them (same as you).
                                                </Text>
                                                {patientDelegations.length > 0 ? (
                                                    <View style={styles.delegateList}>
                                                        {patientDelegations.map(
                                                            (d) => (
                                                                <View
                                                                    key={d.share_id}
                                                                    style={
                                                                        styles.delegateRow
                                                                    }
                                                                >
                                                                    <Text
                                                                        style={
                                                                            styles.delegateEmail
                                                                        }
                                                                        numberOfLines={
                                                                            1
                                                                        }
                                                                    >
                                                                        {
                                                                            d.delegate_email
                                                                        }
                                                                    </Text>
                                                                    <Pressable
                                                                        onPress={() =>
                                                                            handleRemoveDelegate(
                                                                                d.share_id,
                                                                                d.delegate_email,
                                                                                p.name,
                                                                            )
                                                                        }
                                                                        hitSlop={8}
                                                                    >
                                                                        <Text
                                                                            style={
                                                                                styles.delegateRemove
                                                                            }
                                                                        >
                                                                            Remove
                                                                        </Text>
                                                                    </Pressable>
                                                                </View>
                                                            ),
                                                        )}
                                                    </View>
                                                ) : (
                                                    <Text style={styles.noneYet}>
                                                        None assigned yet
                                                    </Text>
                                                )}
                                                <TextInput
                                                    style={styles.delegateInput}
                                                    value={delegateEmailDraft}
                                                    onChangeText={
                                                        setDelegateEmailDraft
                                                    }
                                                    placeholder="Other caretaker’s email"
                                                    placeholderTextColor={
                                                        COLORS.textSubtle
                                                    }
                                                    autoCapitalize="none"
                                                    keyboardType="email-address"
                                                />
                                                <Pressable
                                                    onPress={() =>
                                                        handleAddDelegate(p)
                                                    }
                                                    style={({ pressed }) => [
                                                        styles.delegateAddBtn,
                                                        pressed && {
                                                            opacity: 0.9,
                                                        },
                                                    ]}
                                                >
                                                    <Text
                                                        style={styles.delegateAddTxt}
                                                    >
                                                        Add co-caretaker
                                                    </Text>
                                                </Pressable>
                                            </Section>
                                        )}

                                        <Section
                                            title="Login QR Code"
                                            dotColor={COLORS.cyan}
                                        >
                                            <View style={styles.qrWrap}>
                                                <View style={styles.qrImageCol}>
                                                    <View
                                                        style={styles.qrImageBox}
                                                    >
                                                        <Image
                                                            source={{
                                                                uri: qrUri,
                                                            }}
                                                            style={styles.qrImage}
                                                            resizeMode="contain"
                                                        />
                                                    </View>
                                                    <Pressable
                                                        onPress={() =>
                                                            handleSaveQrImage(p)
                                                        }
                                                        disabled={
                                                            savingQrId === p.id
                                                        }
                                                        accessibilityLabel="Download QR code to gallery"
                                                        android_ripple={{
                                                            color:
                                                                'rgba(142,28,207,0.15)',
                                                        }}
                                                        style={({ pressed }) => [
                                                            styles.downloadQrBtn,
                                                            pressed &&
                                                                savingQrId !==
                                                                    p.id && {
                                                                    backgroundColor:
                                                                        COLORS.primarySoft,
                                                                },
                                                            savingQrId ===
                                                                p.id && {
                                                                opacity: 0.75,
                                                            },
                                                        ]}
                                                    >
                                                        {savingQrId === p.id ? (
                                                            <ActivityIndicator
                                                                size="small"
                                                                color={
                                                                    COLORS.primary
                                                                }
                                                            />
                                                        ) : (
                                                            <>
                                                                <Feather
                                                                    name="download"
                                                                    size={17}
                                                                    color={
                                                                        COLORS.primary
                                                                    }
                                                                />
                                                                <Text
                                                                    style={
                                                                        styles.downloadQrBtnText
                                                                    }
                                                                >
                                                                    Download to
                                                                    gallery
                                                                </Text>
                                                            </>
                                                        )}
                                                    </Pressable>
                                                </View>
                                                <View style={styles.qrSideCol}>
                                                    <Text style={styles.qrHelp}>
                                                        Patient scans this code
                                                        to log in, or download it
                                                        and use Upload an image
                                                        on patient login. Keep it
                                                        private.
                                                    </Text>
                                                    <Pressable
                                                        onPress={() =>
                                                            handleShareQr(p)
                                                        }
                                                        android_ripple={{
                                                            color:
                                                                'rgba(255,255,255,0.18)',
                                                        }}
                                                        style={({ pressed }) => [
                                                            styles.shareBtnShadow,
                                                            pressed && {
                                                                transform: [
                                                                    {
                                                                        scale: 0.98,
                                                                    },
                                                                ],
                                                            },
                                                        ]}
                                                    >
                                                        <LinearGradient
                                                            colors={[
                                                                COLORS.primary,
                                                                COLORS.cyan,
                                                            ]}
                                                            start={{
                                                                x: 0,
                                                                y: 0,
                                                            }}
                                                            end={{
                                                                x: 1,
                                                                y: 0,
                                                            }}
                                                            style={styles.shareBtn}
                                                        >
                                                            <Feather
                                                                name="share-2"
                                                                size={15}
                                                                color="#FFFFFF"
                                                            />
                                                            <Text
                                                                style={
                                                                    styles.shareBtnText
                                                                }
                                                            >
                                                                Share link
                                                            </Text>
                                                        </LinearGradient>
                                                    </Pressable>
                                                </View>
                                            </View>
                                        </Section>
                                    </View>
                                )}
                            </View>
                        )
                    })}
                </ScrollView>
            </SafeAreaView>
        </View>
    )
}

const Section = ({ title, children, dotColor = COLORS.primary }) => (
    <View style={styles.section}>
        <View style={styles.sectionTitleRow}>
            <View
                style={[styles.sectionDot, { backgroundColor: dotColor }]}
            />
            <Text style={styles.sectionTitle}>{title}</Text>
        </View>
        <View style={styles.sectionBody}>{children}</View>
    </View>
)

const DetailRow = ({ icon, label, value }) => (
    <View style={styles.detailRow}>
        <View style={styles.detailIconWrap}>
            <Feather name={icon} size={15} color={COLORS.primary} />
        </View>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue} numberOfLines={2}>
            {value}
        </Text>
    </View>
)

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: COLORS.bgTop },
    safe: { flex: 1 },

    blobTopRight: {
        position: 'absolute',
        top: -120,
        right: -110,
        width: 280,
        height: 280,
        borderRadius: 140,
        overflow: 'hidden',
    },
    blobBottomLeft: {
        position: 'absolute',
        bottom: -130,
        left: -110,
        width: 280,
        height: 280,
        borderRadius: 140,
        overflow: 'hidden',
    },

    header: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    iconBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.85)',
        shadowColor: '#1A2238',
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    iconBtnPressed: { transform: [{ scale: 0.95 }] },
    headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 22,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    headerSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textSubtle,
        marginTop: 1,
    },
    addIconRing: {
        width: 44,
        height: 44,
        borderRadius: 22,
        padding: 2,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.35,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 5,
    },
    addIconInner: {
        flex: 1,
        borderRadius: 20,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },

    scroll: { paddingHorizontal: 16, paddingBottom: 40, paddingTop: 4 },

    heroCard: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        paddingVertical: 16,
        paddingHorizontal: 16,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.bannerBorder,
        shadowColor: '#1A2238',
        shadowOpacity: 0.07,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    heroIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: COLORS.softBlue,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTextCol: { flex: 1, gap: 6 },
    heroTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15.5,
        color: COLORS.textDark,
        lineHeight: 22,
    },
    heroSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        lineHeight: 18,
    },

    heroCtaShadow: {
        borderRadius: 16,
        marginBottom: 18,
        shadowColor: '#2563EB',
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
    },
    heroCta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 15,
        borderRadius: 16,
    },
    heroCtaText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: '#FFFFFF',
        letterSpacing: 0.3,
    },

    loadingCard: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        paddingVertical: 36,
        alignItems: 'center',
        gap: 14,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    loadingText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.textMuted,
    },

    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FFF0F2',
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#FFCCD5',
    },
    errorIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#FFE6E9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    errorText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: '#B00020',
        lineHeight: 19,
    },

    emptyCard: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        paddingVertical: 28,
        paddingHorizontal: 22,
        alignItems: 'center',
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.divider,
        shadowColor: '#1A2238',
        shadowOpacity: 0.06,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 3,
    },
    emptyGradient: {
        width: 88,
        height: 88,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    emptyTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 19,
        color: COLORS.textDark,
    },
    emptySubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: COLORS.textMuted,
        marginTop: 8,
        textAlign: 'center',
        lineHeight: 20,
    },
    emptyCtaShadow: {
        marginTop: 22,
        borderRadius: 999,
        width: '100%',
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.3,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    emptyCta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 14,
        borderRadius: 999,
    },
    emptyCtaText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: '#FFFFFF',
    },

    patientCard: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        marginBottom: 16,
        shadowColor: '#1A2238',
        shadowOpacity: 0.08,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 4,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(226, 232, 240, 0.9)',
    },
    patientCardOpen: {
        borderColor: 'rgba(142, 28, 207, 0.22)',
    },
    cardAccentBar: {
        height: 4,
        width: '100%',
    },

    cardHead: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 12,
    },
    avatarRing: {
        width: 58,
        height: 58,
        borderRadius: 29,
        padding: 2.5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInner: {
        width: '100%',
        height: '100%',
        borderRadius: 26,
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
    },
    avatar: {
        width: '100%',
        height: '100%',
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInitials: {
        fontFamily: 'Poppins-Bold',
        fontSize: 22,
        color: '#FFFFFF',
    },
    cardHeadText: { flex: 1, marginLeft: 14, minWidth: 0 },
    patientName: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17.5,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    sharedBadge: {
        alignSelf: 'flex-start',
        marginTop: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        backgroundColor: '#EEF2FF',
        borderWidth: 1,
        borderColor: '#C7D2FE',
    },
    sharedBadgeTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: '#4338CA',
    },
    patientMeta: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textMuted,
        marginTop: 4,
    },
    proRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 4,
    },
    proText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textSubtle,
    },
    interestRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 10,
    },
    interestPill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: COLORS.softBlue,
        borderWidth: 1,
        borderColor: COLORS.bannerBorder,
        maxWidth: '48%',
    },
    interestPillText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11.5,
        color: COLORS.textDark,
    },

    chevronWrap: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: COLORS.soft,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 6,
        marginTop: 2,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    chevronOpen: { transform: [{ rotate: '180deg' }] },

    actionDivider: {
        height: 1,
        marginHorizontal: 16,
        backgroundColor: COLORS.divider,
    },

    cardActionsCol: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 10,
    },
    cardActionsSubRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 10,
    },
    memoriesBtnShadow: {
        width: '100%',
        borderRadius: 999,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.28,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 5,
    },
    memoriesBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 999,
    },
    memoriesBtnText: {
        flexShrink: 1,
        fontFamily: 'Poppins-Bold',
        fontSize: 14.5,
        color: '#FFFFFF',
        letterSpacing: 0.2,
    },
    detailsBtn: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: COLORS.soft,
        borderWidth: 1.2,
        borderColor: COLORS.divider,
    },
    shopBtn: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: COLORS.primary,
    },
    shopBtnText: {
        flexShrink: 1,
        fontFamily: 'Poppins-Bold',
        fontSize: 13,
        color: COLORS.primary,
    },
    quizPoolBtn: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: COLORS.cyan,
    },
    quizPoolBtnText: {
        flexShrink: 1,
        fontFamily: 'Poppins-Bold',
        fontSize: 12.5,
        color: COLORS.cyan,
    },
    detailsBtnText: {
        flexShrink: 1,
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.textDark,
    },

    cardBody: {
        paddingHorizontal: 16,
        paddingBottom: 18,
        paddingTop: 4,
        gap: 16,
        backgroundColor: 'rgba(248, 250, 252, 0.65)',
        borderTopWidth: 1,
        borderTopColor: COLORS.divider,
    },

    section: { gap: 10 },
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    sectionDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    sectionTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 12.5,
        color: COLORS.textSubtle,
        letterSpacing: 0.9,
        textTransform: 'uppercase',
    },
    sectionBody: { gap: 8 },

    detailPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingVertical: 6,
        paddingHorizontal: 4,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 10,
    },
    detailIconWrap: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: COLORS.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    detailLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12.5,
        color: COLORS.textMuted,
        width: 92,
    },
    detailValue: {
        flex: 1,
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.textDark,
    },

    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: COLORS.chipBg,
        borderWidth: 1,
        borderColor: COLORS.chipBorder,
    },
    chipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.chipText,
    },

    medicalBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    bodyText: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.textDark,
        lineHeight: 21,
    },

    qrWrap: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    qrImageCol: {
        alignItems: 'stretch',
        gap: 10,
        width: 148,
    },
    qrImageBox: {
        width: 132,
        height: 132,
        borderRadius: 14,
        backgroundColor: COLORS.soft,
        padding: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.divider,
        alignSelf: 'center',
    },
    qrImage: { width: '100%', height: '100%' },
    downloadQrBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: COLORS.primary,
        backgroundColor: '#FFFFFF',
        minHeight: 44,
    },
    downloadQrBtnText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 12.5,
        color: COLORS.primary,
        textAlign: 'center',
        flexShrink: 1,
    },
    qrSideCol: { flex: 1, gap: 12 },
    qrHelp: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 18,
    },
    shareBtnShadow: {
        borderRadius: 999,
        alignSelf: 'stretch',
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    shareBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 999,
    },
    shareBtnText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 13.5,
        color: '#FFFFFF',
    },
    coCaretakerHelp: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12.5,
        color: COLORS.textMuted,
        lineHeight: 18,
        marginBottom: 8,
    },
    delegateList: { marginTop: 4, gap: 8 },
    delegateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: COLORS.soft,
        borderWidth: 1,
        borderColor: COLORS.divider,
    },
    delegateEmail: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textDark,
        marginRight: 8,
    },
    delegateRemove: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12.5,
        color: '#DC2626',
    },
    noneYet: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textSubtle,
        marginBottom: 8,
    },
    delegateInput: {
        marginTop: 6,
        borderWidth: 1,
        borderColor: COLORS.divider,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.textDark,
        backgroundColor: '#FAFBFC',
    },
    delegateAddBtn: {
        marginTop: 10,
        alignSelf: 'flex-start',
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 12,
        backgroundColor: COLORS.primarySoft,
        borderWidth: 1,
        borderColor: COLORS.chipBorder,
    },
    delegateAddTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.primary,
    },
})

export default Patients
