import React, { useCallback, useEffect, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    ScrollView,
    StatusBar,
    Image,
    FlatList,
    Modal,
    ActivityIndicator,
    Alert,
    Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'

import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#E8F4FC',
    bgBottom: '#F5FAFF',
    card: '#FFFFFF',
    text: '#0F172A',
    muted: '#475569',
    primary: '#8E1CCF',
    primarySoft: '#F3E8FB',
    cyan: '#1AA7C9',
    star: '#F59E0B',
    border: '#E2E8F0',
    success: '#16A34A',
}

const BUNDLE_GRADIENTS = [
    ['#7C3AED', '#A78BFA'],
    ['#0D9488', '#5EEAD4'],
    ['#DB2777', '#F472B6'],
    ['#2563EB', '#60A5FA'],
    ['#C026D3', '#E879F9'],
    ['#EA580C', '#FDBA74'],
    ['#4F46E5', '#A5B4FC'],
    ['#0891B2', '#22D3EE'],
]

function bundleGradientForSlug(slug) {
    let h = 0
    const s = String(slug || '')
    for (let i = 0; i < s.length; i += 1) h += s.charCodeAt(i)
    return BUNDLE_GRADIENTS[h % BUNDLE_GRADIENTS.length]
}

function StarMeter({ avg, count }) {
    const rounded = Math.min(5, Math.max(0, Math.round(Number(avg) || 0)))
    return (
        <View style={styles.starMeter}>
            {[1, 2, 3, 4, 5].map((i) => (
                <MaterialIcon
                    key={i}
                    name={i <= rounded ? 'star' : 'star-outline'}
                    size={15}
                    color={COLORS.star}
                />
            ))}
            <Text style={styles.starMeterTxt}>
                {count > 0 ? `${Number(avg).toFixed(1)}` : 'New'}
            </Text>
        </View>
    )
}

const imageUri = (path) => {
    if (!path) return null
    if (String(path).startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
}

function authQuery(patientId, passcode, qrToken) {
    const q = [`patient_id=${patientId}`]
    if (qrToken) q.push(`qr_token=${encodeURIComponent(qrToken)}`)
    else if (passcode) q.push(`passcode=${encodeURIComponent(passcode)}`)
    return q.join('&')
}

function PatientLibraryBrowse({ navigation, route }) {
    const patientId = route.params?.patientId
    const patientName = route.params?.patientName || 'Friend'
    const passcode = route.params?.passcode || ''
    const qrToken = route.params?.qrToken || ''

    const [step, setStep] = useState('topics')
    const [topics, setTopics] = useState([])
    const [topicSlug, setTopicSlug] = useState(null)
    const [topicLabel, setTopicLabel] = useState('')
    const [bundles, setBundles] = useState([])
    const [bundleSlug, setBundleSlug] = useState(null)
    const [bundleTitle, setBundleTitle] = useState('')
    const [memories, setMemories] = useState([])
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [rateOpen, setRateOpen] = useState(false)
    const [starsPick, setStarsPick] = useState(5)

    const canAuth = Boolean(patientId && (passcode || qrToken))

    const loadTopics = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch(`${API_BASE}/memory/catalog/topics`)
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Failed')
            setTopics(Array.isArray(data) ? data : [])
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not load topics')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        loadTopics()
    }, [loadTopics])

    const loadBundles = async (slug, label) => {
        if (!canAuth) {
            Alert.alert('Session', 'Please sign in again to browse the library.')
            return
        }
        setBusy(true)
        try {
            const url = `${API_BASE}/memory/catalog/topics/${encodeURIComponent(
                slug,
            )}/bundles?${authQuery(patientId, passcode, qrToken)}`
            const res = await fetch(url)
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Failed')
            setTopicSlug(slug)
            setTopicLabel(label)
            setBundles(Array.isArray(data) ? data : [])
            setStep('bundles')
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not load bundles')
        } finally {
            setBusy(false)
        }
    }

    const loadMemories = async (slug, title) => {
        if (!canAuth) return
        setBusy(true)
        try {
            const url = `${API_BASE}/memory/catalog/topics/${encodeURIComponent(
                topicSlug,
            )}/bundles/${encodeURIComponent(slug)}/memories?${authQuery(
                patientId,
                passcode,
                qrToken,
            )}`
            const res = await fetch(url)
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Failed')
            setBundleSlug(slug)
            setBundleTitle(title)
            setMemories(Array.isArray(data) ? data : [])
            setStep('images')
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not load images')
        } finally {
            setBusy(false)
        }
    }

    const submitRating = async () => {
        if (!canAuth || !topicSlug || !bundleSlug) return
        setBusy(true)
        try {
            const body = {
                patient_id: patientId,
                topic_slug: topicSlug,
                bundle_slug: bundleSlug,
                stars: starsPick,
            }
            if (qrToken) body.qr_token = qrToken
            else body.passcode = passcode
            const res = await fetch(`${API_BASE}/memory/catalog/bundles/rate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Could not save rating')
            setRateOpen(false)
            Alert.alert(
                'Thank you',
                `Average is now ${data.average_rating} (${data.rating_count} rating(s)).`,
            )
        } catch (e) {
            Alert.alert('Error', e?.message || 'Rating failed')
        } finally {
            setBusy(false)
        }
    }

    return (
        <View style={styles.root}>
            <StatusBar barStyle="dark-content" />
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />
            <SafeAreaView style={styles.safe} edges={['top']}>
                <View style={styles.header}>
                    <Pressable
                        onPress={() => {
                            if (step === 'images') setStep('bundles')
                            else if (step === 'bundles') setStep('topics')
                            else navigation.goBack()
                        }}
                        hitSlop={10}
                    >
                        <Feather name="arrow-left" size={22} color={COLORS.text} />
                    </Pressable>
                    <View style={{ flex: 1, marginLeft: 8 }}>
                        <Text style={styles.h1} numberOfLines={1}>
                            {step === 'topics' && `Library, ${patientName}`}
                            {step === 'bundles' && topicLabel}
                            {step === 'images' && bundleTitle}
                        </Text>
                        <Text style={styles.sub}>
                            {step === 'images' && 'Scroll slowly — tap back when done'}
                        </Text>
                    </View>
                </View>

                {loading ? (
                    <ActivityIndicator style={{ marginTop: 32 }} color={COLORS.primary} />
                ) : step === 'topics' ? (
                    <ScrollView contentContainerStyle={styles.grid}>
                        {topics.map((t) => (
                            <Pressable
                                key={t.slug}
                                onPress={() => loadBundles(t.slug, t.label)}
                                style={styles.topicCard}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    style={styles.topicIcon}
                                >
                                    <Feather name="book-open" size={26} color="#FFF" />
                                </LinearGradient>
                                <Text style={styles.topicTitle}>{t.label}</Text>
                                {t.blurb ? (
                                    <Text style={styles.topicBlurb} numberOfLines={3}>
                                        {t.blurb}
                                    </Text>
                                ) : (
                                    <Text style={styles.topicBlurbMuted} numberOfLines={2}>
                                        Tap to browse sets
                                    </Text>
                                )}
                            </Pressable>
                        ))}
                    </ScrollView>
                ) : step === 'bundles' ? (
                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.bundleScroll}
                    >
                        {bundles.map((b) => {
                            const coverUri = imageUri(b.cover_file_path)
                            const [g0, g1] = bundleGradientForSlug(b.bundle_slug)
                            const isFree = b.is_free !== false
                            const priceCents = Number(b.price_cents) || 0
                            const priceLabel =
                                !isFree && priceCents > 0
                                    ? `${(priceCents / 100).toFixed(2)} ${b.currency || 'USD'}`
                                    : null
                            return (
                                <Pressable
                                    key={b.bundle_slug}
                                    onPress={() =>
                                        loadMemories(b.bundle_slug, b.display_name)
                                    }
                                    style={({ pressed }) => [
                                        styles.bundleCardOuter,
                                        pressed && styles.bundleCardPressed,
                                    ]}
                                >
                                    <View style={styles.bundleHero}>
                                        {coverUri ? (
                                            <Image
                                                source={{ uri: coverUri }}
                                                style={StyleSheet.absoluteFillObject}
                                                resizeMode="cover"
                                            />
                                        ) : (
                                            <LinearGradient
                                                colors={[g0, g1]}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={StyleSheet.absoluteFillObject}
                                            >
                                                <View style={styles.bundleHeroPhInner}>
                                                    <MaterialIcon
                                                        name="image-multiple-outline"
                                                        size={44}
                                                        color="rgba(255,255,255,0.9)"
                                                    />
                                                </View>
                                            </LinearGradient>
                                        )}
                                        <LinearGradient
                                            colors={[
                                                'transparent',
                                                'rgba(15,23,42,0.72)',
                                            ]}
                                            style={styles.bundleHeroFade}
                                        />
                                        <View style={styles.bundleBadgeRow}>
                                            {isFree ? (
                                                <View style={styles.badgeStarter}>
                                                    <MaterialIcon
                                                        name="sparkles"
                                                        size={14}
                                                        color={COLORS.success}
                                                    />
                                                    <Text style={styles.badgeStarterTxt}>
                                                        Free for you
                                                    </Text>
                                                </View>
                                            ) : (
                                                <View style={styles.badgeLib}>
                                                    <Feather
                                                        name="heart"
                                                        size={13}
                                                        color={COLORS.primary}
                                                    />
                                                    <Text style={styles.badgeLibTxt}>
                                                        From your library
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                    <View style={styles.bundleBody}>
                                        <Text style={styles.bundleTitle} numberOfLines={2}>
                                            {b.display_name}
                                        </Text>
                                        {priceLabel ? (
                                            <Text style={styles.bundlePrice}>{priceLabel}</Text>
                                        ) : null}
                                        <View style={styles.bundleMetaRow}>
                                            <View style={styles.metaChip}>
                                                <MaterialIcon
                                                    name="image-outline"
                                                    size={15}
                                                    color={COLORS.primary}
                                                />
                                                <Text style={styles.metaChipTxt}>
                                                    {b.image_count} photo
                                                    {b.image_count !== 1 ? 's' : ''}
                                                </Text>
                                            </View>
                                            <View style={styles.metaChipMuted}>
                                                <StarMeter
                                                    avg={b.average_rating}
                                                    count={b.rating_count}
                                                />
                                            </View>
                                        </View>
                                        <View style={styles.bundleFooterPatient}>
                                            <Text style={styles.tapHint}>Open bundle</Text>
                                            <Feather
                                                name="arrow-right-circle"
                                                size={22}
                                                color={COLORS.cyan}
                                            />
                                        </View>
                                    </View>
                                </Pressable>
                            )
                        })}
                    </ScrollView>
                ) : (
                    <View style={{ flex: 1 }}>
                        <FlatList
                            data={memories}
                            keyExtractor={(i) => String(i.id)}
                            numColumns={2}
                            style={{ flex: 1 }}
                            columnWrapperStyle={{ gap: 10 }}
                            contentContainerStyle={styles.imgList}
                            renderItem={({ item }) => {
                                const uri = imageUri(item.file_path)
                                return (
                                    <View style={styles.cell}>
                                        {uri ? (
                                            <Image
                                                source={{ uri }}
                                                style={styles.thumb}
                                                resizeMode="cover"
                                            />
                                        ) : (
                                            <View style={[styles.thumb, { backgroundColor: '#F1F5F9' }]} />
                                        )}
                                        <Text style={styles.cellTitle} numberOfLines={2}>
                                            {item.title}
                                        </Text>
                                    </View>
                                )
                            }}
                        />
                        <Pressable
                            onPress={() => setRateOpen(true)}
                            style={styles.rateCta}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                style={styles.rateCtaInner}
                            >
                                <Text style={styles.rateCtaText}>
                                    Rate this bundle for others
                                </Text>
                            </LinearGradient>
                        </Pressable>
                    </View>
                )}
            </SafeAreaView>

            {busy && (
                <View style={styles.busy}>
                    <ActivityIndicator color={COLORS.primary} size="large" />
                </View>
            )}

            <Modal visible={rateOpen} transparent animationType="slide">
                <View style={styles.modalBg}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Your stars</Text>
                        <Text style={styles.modalSub}>
                            How helpful were these pictures for you?
                        </Text>
                        <View style={styles.starsRowPick}>
                            {[1, 2, 3, 4, 5].map((n) => (
                                <Pressable
                                    key={n}
                                    onPress={() => setStarsPick(n)}
                                    style={styles.starBtn}
                                >
                                    <MaterialIcon
                                        name={n <= starsPick ? 'star' : 'star-outline'}
                                        size={36}
                                        color={COLORS.star}
                                    />
                                </Pressable>
                            ))}
                        </View>
                        <View style={styles.modalBtns}>
                            <Pressable onPress={() => setRateOpen(false)}>
                                <Text style={styles.cancelTxt}>Cancel</Text>
                            </Pressable>
                            <Pressable onPress={submitRating} style={styles.saveRate}>
                                <Text style={styles.saveRateTxt}>Save</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 16 },
    header: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
    h1: { fontFamily: 'Poppins-Bold', fontSize: 20, color: COLORS.text },
    sub: { fontFamily: 'Poppins-Medium', fontSize: 13, color: COLORS.muted },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        paddingBottom: 40,
        paddingTop: 8,
    },
    topicCard: {
        width: '48%',
        minWidth: 150,
        flexGrow: 1,
        backgroundColor: COLORS.card,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    topicIcon: {
        width: 48,
        height: 48,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    topicTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.text,
    },
    topicBlurb: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.muted,
        marginTop: 4,
        lineHeight: 17,
    },
    topicBlurbMuted: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.muted,
        marginTop: 4,
        lineHeight: 17,
        fontStyle: 'italic',
    },
    bundleScroll: { paddingBottom: 36, paddingTop: 4, gap: 16 },
    bundleCardOuter: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
        ...Platform.select({
            ios: {
                shadowColor: '#0F172A',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.1,
                shadowRadius: 20,
            },
            android: { elevation: 8 },
        }),
    },
    bundleCardPressed: { opacity: 0.97, transform: [{ scale: 0.995 }] },
    bundleHero: {
        height: 128,
        position: 'relative',
        backgroundColor: '#E2E8F0',
    },
    bundleHeroPhInner: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bundleHeroFade: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 68,
    },
    bundleBadgeRow: {
        position: 'absolute',
        top: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
    },
    badgeStarter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.95)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    badgeStarterTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.success,
    },
    badgeLib: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.95)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    badgeLibTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.primary,
    },
    bundleBody: { padding: 16, paddingTop: 14 },
    bundleTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.text,
        lineHeight: 22,
    },
    bundlePrice: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.primary,
        marginTop: 4,
    },
    bundleMetaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },
    metaChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: COLORS.primarySoft,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
    },
    metaChipMuted: {
        backgroundColor: '#F8FAFC',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    metaChipTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.primary,
    },
    starMeter: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    starMeterTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.muted,
        marginLeft: 4,
    },
    bundleFooterPatient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    tapHint: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.cyan,
    },
    imgList: { paddingBottom: 100, gap: 10 },
    cell: {
        flex: 1,
        maxWidth: '48%',
        backgroundColor: COLORS.card,
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    thumb: { width: '100%', aspectRatio: 1 },
    cellTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.text,
        padding: 6,
    },
    rateCta: {
        position: 'absolute',
        bottom: 24,
        left: 20,
        right: 20,
        borderRadius: 16,
        overflow: 'hidden',
        elevation: 4,
    },
    rateCtaInner: { paddingVertical: 16, alignItems: 'center' },
    rateCtaText: { fontFamily: 'Poppins-Bold', fontSize: 16, color: '#FFFFFF' },
    busy: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalBg: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.45)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: COLORS.card,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 22,
    },
    modalTitle: { fontFamily: 'Poppins-Bold', fontSize: 20, color: COLORS.text },
    modalSub: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.muted,
        marginTop: 8,
    },
    starsRowPick: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginVertical: 20,
    },
    starBtn: { padding: 4 },
    modalBtns: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cancelTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        color: COLORS.muted,
    },
    saveRate: {
        backgroundColor: COLORS.primary,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 12,
    },
    saveRateTxt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: '#FFFFFF',
    },
})

export default PatientLibraryBrowse
