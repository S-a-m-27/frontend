import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    StatusBar,
    Image,
    ActivityIndicator,
    Alert,
    ScrollView,
    Dimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import AsyncStorage from '@react-native-async-storage/async-storage'

import { API_BASE } from '../config/api'

const { width: W } = Dimensions.get('window')

const COLORS = {
    bgTop: '#E8F4FC',
    bgBottom: '#F5FAFF',
    text: '#0F172A',
    muted: '#475569',
    card: '#FFFFFF',
    primary: '#8E1CCF',
    cyan: '#1AA7C9',
    star: '#F59E0B',
    border: '#E2E8F0',
}

const SESSION_SIZE = 8

const trainingExcludeStorageKey = (patientId) =>
    `patient_training_exclude_${String(patientId)}`

function normalizeTrainingFilePath(p) {
    return String(p || '').replace(/\\/g, '/').trim()
}

/**
 * Last finished session: memory ids + file paths so duplicate DB rows pointing
 * at the same file cannot show the same picture again next time.
 */
async function readTrainingExcludeSnapshot(patientId) {
    try {
        const raw = await AsyncStorage.getItem(
            trainingExcludeStorageKey(patientId),
        )
        if (!raw) return { memoryIds: [], filePaths: [] }
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
            return {
                memoryIds: parsed
                    .map((x) => Number(x))
                    .filter((n) => !Number.isNaN(n) && n > 0),
                filePaths: [],
            }
        }
        if (parsed && typeof parsed === 'object') {
            const rawIds = parsed.memoryIds ?? parsed.ids
            const rawPaths = parsed.filePaths ?? parsed.paths
            return {
                memoryIds: (Array.isArray(rawIds) ? rawIds : [])
                    .map((x) => Number(x))
                    .filter((n) => !Number.isNaN(n) && n > 0),
                filePaths: (Array.isArray(rawPaths) ? rawPaths : [])
                    .map(normalizeTrainingFilePath)
                    .filter(Boolean),
            }
        }
    } catch {
        /* ignore */
    }
    return { memoryIds: [], filePaths: [] }
}

async function writeTrainingExcludeSnapshot(patientId, deck) {
    const memoryIds = deck
        .map((d) => Number(d?.id))
        .filter((n) => !Number.isNaN(n) && n > 0)
    const pathSet = new Set()
    for (const d of deck) {
        const p = normalizeTrainingFilePath(d?.file_path)
        if (p) pathSet.add(p)
    }
    await AsyncStorage.setItem(
        trainingExcludeStorageKey(patientId),
        JSON.stringify({
            memoryIds,
            filePaths: [...pathSet],
        }),
    )
}

async function buildPatientTrainingGalleryUrl(patientId, passcode, qrToken) {
    const base = `${API_BASE}/memory/patient-training-gallery/${patientId}`
    const snap = await readTrainingExcludeSnapshot(patientId)
    if (!snap.memoryIds.length || (!passcode && !qrToken)) {
        return `${base}?_=${Date.now()}`
    }
    const params = new URLSearchParams()
    params.set('exclude_ids', snap.memoryIds.join(','))
    if (qrToken) params.set('qr_token', qrToken)
    else params.set('passcode', passcode)
    params.set('_', String(Date.now()))
    return `${base}?${params.toString()}`
}

/** One row per file so duplicate uploads do not fill the whole deck. */
function dedupeTrainingImagesByFilePath(imgs, excludeIdSet) {
    const byPath = new Map()
    for (const m of imgs) {
        if (!m || m.category !== 'image') continue
        const p = String(m.file_path || '').replace(/\\/g, '/').trim()
        if (!p) continue
        const cur = byPath.get(p)
        if (!cur) {
            byPath.set(p, m)
            continue
        }
        const curWasLast = excludeIdSet.has(cur.id)
        const nextWasLast = excludeIdSet.has(m.id)
        if (curWasLast && !nextWasLast) byPath.set(p, m)
    }
    return Array.from(byPath.values())
}

/** Prefer memories not shown in the last completed session when filling the deck. */
function buildTrainingDeck(imgs, excludedIds, sessionSize) {
    const excl = new Set(
        excludedIds.map((x) => Number(x)).filter((n) => !Number.isNaN(n) && n > 0),
    )
    const novel = imgs.filter((m) => !excl.has(m.id))
    const repeat = imgs.filter((m) => excl.has(m.id))
    let pool
    if (novel.length >= sessionSize) {
        pool = shuffle(novel).slice(0, sessionSize)
    } else if (novel.length > 0) {
        pool = [...shuffle(novel), ...shuffle(repeat)].slice(0, sessionSize)
    } else {
        pool = shuffle(imgs).slice(0, Math.min(sessionSize, imgs.length))
    }
    if (pool.length) return pool
    return imgs.slice(0, Math.min(sessionSize, imgs.length))
}

const imageUri = (path) => {
    if (!path) return null
    if (String(path).startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
}

function shuffle(arr) {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
}

function PatientTrainingSession({ navigation, route }) {
    const patientId = route.params?.patientId
    const patientName = route.params?.patientName || 'Friend'
    const passcode = route.params?.passcode || ''
    const qrToken = route.params?.qrToken || ''

    const [gallery, setGallery] = useState([])
    const [deck, setDeck] = useState([])
    const [idx, setIdx] = useState(0)
    const [stars, setStars] = useState(0)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [removing, setRemoving] = useState(false)

    const trainingAuthQuery = useMemo(() => {
        if (qrToken) return `qr_token=${encodeURIComponent(qrToken)}`
        if (passcode) return `passcode=${encodeURIComponent(passcode)}`
        return ''
    }, [qrToken, passcode])

    const load = useCallback(async () => {
        if (!patientId) return
        setLoading(true)
        try {
            const url = await buildPatientTrainingGalleryUrl(
                patientId,
                passcode,
                qrToken,
            )
            const res = await fetch(url, {
                headers: {
                    'Cache-Control': 'no-cache',
                    Pragma: 'no-cache',
                },
            })
            const data = await res.json()
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not load')
            }
            const snap = await readTrainingExcludeSnapshot(patientId)
            const excludeIdSet = new Set(snap.memoryIds)
            const excludePathSet = new Set(snap.filePaths)
            const imgsRaw = (Array.isArray(data) ? data : []).filter(
                (m) => m.category === 'image' && imageUri(m.file_path),
            )
            const notLastSession = (m) => {
                const id = Number(m?.id)
                const path = normalizeTrainingFilePath(m?.file_path)
                if (excludeIdSet.has(id)) return false
                if (path && excludePathSet.has(path)) return false
                return true
            }
            const strict = imgsRaw.filter(notLastSession)
            const imgs = strict.length > 0 ? strict : imgsRaw
            const unique = dedupeTrainingImagesByFilePath(imgs, excludeIdSet)
            const pick = buildTrainingDeck(unique, snap.memoryIds, SESSION_SIZE)
            setGallery(unique)
            setDeck(pick)
            setIdx(0)
            setStars(0)
        } catch (e) {
            Alert.alert('Loading', e?.message || 'Try again')
            setDeck([])
        } finally {
            setLoading(false)
        }
    }, [patientId, passcode, qrToken])

    useEffect(() => {
        load()
    }, [load])

    const confirmFlagCurrentPhoto = () => {
        const memory = deck[idx]
        if (!memory?.id || removing || saving) return
        if (!trainingAuthQuery) {
            Alert.alert('Session', 'Please sign in again to flag a photo.')
            return
        }
        const title = (memory.title || 'This photo').trim()
        const msg =
            'This does not delete the photo. It tells your care team this picture felt difficult or triggering for you (including PTSD-related distress). They will see the image so they can help. It stays hidden from your training until they clear the flag.'
        Alert.alert('Flag this photo for your care team?', `${title}\n\n${msg}`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Flag (keep me safe)',
                style: 'destructive',
                onPress: async () => {
                    const mid = Number(memory.id)
                    const removedAtIndex = idx
                    setRemoving(true)
                    try {
                        const res = await fetch(
                            `${API_BASE}/memory/patient-training-memory/${patientId}/${mid}/flag?${trainingAuthQuery}`,
                            {
                                method: 'POST',
                                headers: {
                                    Accept: 'application/json',
                                    'Content-Type': 'application/json',
                                },
                                body: JSON.stringify({ patient_note: null }),
                            },
                        )
                        const data = await res.json().catch(() => ({}))
                        if (!res.ok) {
                            throw new Error(data?.detail || 'Could not flag')
                        }
                        Alert.alert(
                            'Thank you',
                            'Your care team can see this flag and the image. It will stay out of your training until they work with you on next steps.',
                        )
                        const nextDeck = deck.filter((m) => Number(m.id) !== mid)
                        let newIdx = removedAtIndex
                        if (!nextDeck.length) {
                            newIdx = 0
                        } else if (removedAtIndex >= nextDeck.length) {
                            newIdx = nextDeck.length - 1
                        }
                        setGallery((g) => g.filter((m) => Number(m.id) !== mid))
                        setDeck(nextDeck)
                        setIdx(newIdx)
                        setStars(0)
                        if (!nextDeck.length) {
                            setTimeout(() => {
                                load()
                            }, 0)
                        }
                    } catch (e) {
                        Alert.alert('Could not flag', e?.message || 'Try again')
                    } finally {
                        setRemoving(false)
                    }
                },
            },
        ])
    }

    const current = deck[idx]
    const uri = current ? imageUri(current.file_path) : null
    const last = idx >= deck.length - 1
    const isGeneric = (current?.library_type || '') === 'generic'

    const caption = useMemo(() => {
        if (!current) return ''
        if ((current.library_type || '') === 'generic') {
            return (current.title || '').trim() || 'Memory'
        }
        const name = (current.related_person_name || '').trim()
        if (name) return name
        return 'Someone close to you'
    }, [current])

    const personalRelationLine = useMemo(() => {
        if (!current || (current.library_type || '') === 'generic') return ''
        return (current.related_person_relation || '').trim()
    }, [current])

    const descriptionText = useMemo(() => {
        if (!current) return ''
        return String(current.description || '').trim()
    }, [current])

    const sessionHadGenericRatings = useMemo(
        () => deck.some((d) => (d.library_type || '') === 'generic'),
        [deck],
    )

    const postRating = async (memoryId, s) => {
        if (!patientId || (!passcode && !qrToken) || !s) return
        const body = {
            patient_id: patientId,
            memory_item_id: memoryId,
            stars: s,
        }
        if (qrToken) body.qr_token = qrToken
        else body.passcode = passcode
        const res = await fetch(`${API_BASE}/memory/patient/image-rating`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        })
        if (!res.ok) {
            const d = await res.json().catch(() => ({}))
            throw new Error(d?.detail || 'Rating failed')
        }
    }

    const goNext = async () => {
        if (!current) return
        if (isGeneric && (stars < 1 || stars > 5)) {
            Alert.alert('Stars', 'Please tap 1 to 5 stars for this picture.')
            return
        }
        setSaving(true)
        try {
            if (isGeneric) {
                await postRating(current.id, stars)
            }
            if (last) {
                const body = { patient_id: patientId }
                if (qrToken) body.qr_token = qrToken
                else body.passcode = passcode
                const res = await fetch(
                    `${API_BASE}/memory/patient/training-session-finish`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(body),
                    },
                )
                const data = await res.json()
                if (!res.ok) {
                    throw new Error(data?.detail || 'Could not finish session')
                }
                const nextSessions = Number(
                    data?.training_sessions_completed ??
                        data?.trainingSessionsCompleted ??
                        0,
                )
                try {
                    await writeTrainingExcludeSnapshot(patientId, deck)
                } catch {
                    /* ignore */
                }
                const doneMsg = sessionHadGenericRatings
                    ? 'Thank you — your gentle ratings on library photos help your care team.'
                    : 'Thank you — this completes your gentle session.'
                Alert.alert('Session complete', doneMsg, [
                    {
                        text: 'OK',
                        onPress: () =>
                            navigation.replace('PatientHome', {
                                patientId,
                                patientName,
                                passcode,
                                qrToken,
                                trainingSessions: nextSessions,
                            }),
                    },
                ])
            } else {
                setIdx(idx + 1)
                setStars(0)
            }
        } catch (e) {
            Alert.alert('Error', e?.message || 'Try again')
        } finally {
            setSaving(false)
        }
    }

    const progress = useMemo(() => {
        if (!deck.length) return '0 / 0'
        return `${idx + 1} / ${deck.length}`
    }, [deck.length, idx])

    return (
        <View style={styles.root}>
            <StatusBar barStyle="dark-content" />
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />
            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.header}>
                    <Pressable
                        onPress={() =>
                            Alert.alert(
                                'Leave session?',
                                'Progress on this picture will be lost.',
                                [
                                    { text: 'Stay', style: 'cancel' },
                                    {
                                        text: 'Leave',
                                        style: 'destructive',
                                        onPress: () =>
                                            navigation.replace('PatientHome', {
                                                patientId,
                                                patientName,
                                                passcode,
                                                qrToken,
                                            }),
                                    },
                                ],
                            )
                        }
                        hitSlop={10}
                    >
                        <Feather name="x" size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Training</Text>
                    <Text style={styles.headerProg}>{progress}</Text>
                </View>

                {loading ? (
                    <View style={styles.center}>
                        <ActivityIndicator size="large" color={COLORS.primary} />
                        <Text style={styles.loadTxt}>Gathering gentle photos…</Text>
                    </View>
                ) : !deck.length ? (
                    <View style={styles.center}>
                        <Text style={styles.loadTxt}>
                            No photos are available yet. Ask your caretaker to add
                            memories or library bundles.
                        </Text>
                        <Pressable
                            onPress={() =>
                                navigation.replace('PatientHome', {
                                    patientId,
                                    patientName,
                                    passcode,
                                    qrToken,
                                })
                            }
                            style={styles.homeBtn}
                        >
                            <Text style={styles.homeBtnTxt}>Back home</Text>
                        </Pressable>
                    </View>
                ) : (
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.nameHi}>
                            {isGeneric
                                ? `${patientName}, how does this picture feel?`
                                : `${patientName}, take a quiet moment with this photo.`}
                        </Text>
                        {uri ? (
                            <Image
                                source={{ uri }}
                                style={styles.hero}
                                resizeMode="cover"
                            />
                        ) : null}
                        {caption ? (
                            <Text style={styles.cap}>{caption}</Text>
                        ) : null}
                        {!isGeneric && personalRelationLine ? (
                            <Text style={styles.relationLine}>
                                Relationship to you: {personalRelationLine}
                            </Text>
                        ) : null}

                        {descriptionText ? (
                            <>
                                <Text style={styles.descLabel}>About this memory</Text>
                                <Text style={styles.descBody}>{descriptionText}</Text>
                            </>
                        ) : (
                            <Text style={styles.descFallback}>
                                No written story was saved for this picture — the title
                                above is what your care team attached to it.
                            </Text>
                        )}

                        <Pressable
                            onPress={confirmFlagCurrentPhoto}
                            disabled={saving || removing}
                            style={({ pressed }) => [
                                styles.flagBtn,
                                (saving || removing) && styles.flagBtnDisabled,
                                pressed && !(saving || removing) && { opacity: 0.88 },
                            ]}
                        >
                            {removing ? (
                                <ActivityIndicator color="#B45309" />
                            ) : (
                                <>
                                    <Feather name="flag" size={20} color="#B45309" />
                                    <Text style={styles.flagBtnTxt}>Flag if upsetting</Text>
                                </>
                            )}
                        </Pressable>
                        <Text style={styles.removeHint}>
                            If a picture feels upsetting, triggering, or unsafe for you
                            (including PTSD-related distress), flag it here. Your care
                            team sees it — nothing is removed unless they choose to after
                            talking with you.
                        </Text>

                        {isGeneric ? (
                            <>
                                <Text style={styles.rateLabel}>
                                    Your stars (1 is low, 5 is strong)
                                </Text>
                                <View style={styles.starsRow}>
                                    {[1, 2, 3, 4, 5].map((n) => (
                                        <Pressable
                                            key={n}
                                            onPress={() => setStars(n)}
                                            style={({ pressed }) => [
                                                styles.starBtn,
                                                stars === n && styles.starBtnOn,
                                                pressed && { opacity: 0.85 },
                                            ]}
                                        >
                                            <MaterialIcon
                                                name={
                                                    stars >= n
                                                        ? 'star'
                                                        : 'star-outline'
                                                }
                                                size={34}
                                                color={
                                                    stars >= n
                                                        ? COLORS.star
                                                        : COLORS.border
                                                }
                                            />
                                        </Pressable>
                                    ))}
                                </View>
                            </>
                        ) : null}

                        <Pressable
                            onPress={goNext}
                            disabled={saving}
                            style={({ pressed }) => [
                                styles.cta,
                                pressed && { opacity: 0.9 },
                                saving && { opacity: 0.6 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.ctaInner}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.ctaTxt}>
                                        {last ? 'Finish session' : 'Next photo'}
                                    </Text>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </ScrollView>
                )}
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 18 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
        marginBottom: 8,
    },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.text,
    },
    headerProg: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.cyan,
        minWidth: 56,
        textAlign: 'right',
    },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    loadTxt: {
        fontFamily: 'Poppins-Medium',
        fontSize: 16,
        color: COLORS.muted,
        textAlign: 'center',
        marginTop: 12,
    },
    homeBtn: {
        marginTop: 20,
        paddingVertical: 12,
        paddingHorizontal: 22,
        borderRadius: 14,
        backgroundColor: COLORS.primary,
    },
    homeBtnTxt: {
        fontFamily: 'Poppins-Bold',
        color: '#FFFFFF',
        fontSize: 16,
    },
    scroll: { paddingBottom: 36 },
    nameHi: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        color: COLORS.muted,
        marginBottom: 10,
        textAlign: 'center',
    },
    hero: {
        width: W - 36,
        height: (W - 36) * 0.72,
        borderRadius: 20,
        alignSelf: 'center',
        backgroundColor: COLORS.border,
    },
    cap: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.text,
        textAlign: 'center',
        marginTop: 12,
        marginBottom: 4,
    },
    relationLine: {
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        color: COLORS.muted,
        textAlign: 'center',
        marginBottom: 8,
        paddingHorizontal: 8,
    },
    descLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.cyan,
        marginTop: 12,
        marginBottom: 6,
        paddingHorizontal: 4,
    },
    descBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        lineHeight: 23,
        color: COLORS.text,
        paddingHorizontal: 4,
    },
    descFallback: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        lineHeight: 21,
        color: COLORS.muted,
        fontStyle: 'italic',
        marginTop: 10,
        paddingHorizontal: 4,
    },
    rateLabel: {
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        color: COLORS.muted,
        textAlign: 'center',
        marginTop: 20,
        marginBottom: 10,
    },
    starsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 24,
    },
    starBtn: {
        padding: 6,
        borderRadius: 14,
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    starBtnOn: {
        borderColor: COLORS.star,
        backgroundColor: '#FFFBEB',
    },
    flagBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginTop: 16,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: '#D97706',
        backgroundColor: '#FFFBEB',
        alignSelf: 'stretch',
        minHeight: 52,
    },
    flagBtnDisabled: { opacity: 0.55 },
    flagBtnTxt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: '#B45309',
    },
    removeHint: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.muted,
        textAlign: 'center',
        marginTop: 8,
        marginBottom: 4,
        paddingHorizontal: 12,
        lineHeight: 19,
    },
    cta: { borderRadius: 16, overflow: 'hidden', alignSelf: 'stretch' },
    ctaInner: {
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaTxt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: '#FFFFFF',
    },
})

export default PatientTrainingSession
