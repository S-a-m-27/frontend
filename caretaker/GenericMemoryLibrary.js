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
    bgTop: '#D4E5F5',
    bgBottom: '#EAF3FB',
    card: '#FFFFFF',
    textDark: '#0F172A',
    textMuted: '#475569',
    primary: '#8E1CCF',
    primarySoft: '#F3E8FB',
    cyan: '#1AA7C9',
    star: '#F59E0B',
    border: '#E5ECF3',
    overlay: 'rgba(15,23,42,0.4)',
    success: '#16A34A',
    successSoft: '#DCFCE7',
    amberSoft: '#FEF3C7',
    amberText: '#B45309',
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
            <Text style={styles.starMeterText}>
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

function GenericMemoryLibrary({ navigation, route }) {
    const caretakerEmail = route.params?.caretakerEmail || ''
    const initialPatientId = route.params?.patientId || null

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
    const [patients, setPatients] = useState([])
    const [assignedPatientId, setAssignedPatientId] = useState(initialPatientId)
    const [purchaseOpen, setPurchaseOpen] = useState(false)
    const [bundleToBuy, setBundleToBuy] = useState(null)

    const loadTopics = useCallback(async () => {
        setLoading(true)
        try {
            let url = `${API_BASE}/memory/catalog/topics`
            if (caretakerEmail && assignedPatientId) {
                const q = new URLSearchParams({
                    email: caretakerEmail,
                    patient_id: String(assignedPatientId),
                })
                url = `${url}?${q.toString()}`
            }
            const res = await fetch(url)
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Failed to load topics')
            setTopics(Array.isArray(data) ? data : [])
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not load library')
        } finally {
            setLoading(false)
        }
    }, [caretakerEmail, assignedPatientId])

    const loadPatients = useCallback(async () => {
        if (!caretakerEmail) return
        try {
            const res = await fetch(
                `${API_BASE}/dashboard/patients?email=${encodeURIComponent(caretakerEmail)}`,
            )
            const data = await res.json()
            if (res.ok && Array.isArray(data) && data.length && !assignedPatientId) {
                setAssignedPatientId(data[0].id)
            }
            if (res.ok) setPatients(Array.isArray(data) ? data : [])
        } catch {
            /* optional */
        }
    }, [caretakerEmail, assignedPatientId])

    useEffect(() => {
        loadTopics()
    }, [loadTopics])

    useEffect(() => {
        loadPatients()
    }, [loadPatients])

    const loadBundles = async (slug, label) => {
        if (!caretakerEmail) {
            Alert.alert('Missing', 'Caretaker email required')
            return
        }
        setBusy(true)
        try {
            let url = `${API_BASE}/memory/catalog/topics/${encodeURIComponent(
                slug,
            )}/bundles?email=${encodeURIComponent(caretakerEmail)}`
            if (assignedPatientId) {
                url += `&patient_id=${assignedPatientId}`
            }
            const res = await fetch(url)
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Failed to load bundles')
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
        if (!topicSlug) return
        setBusy(true)
        try {
            const res = await fetch(
                `${API_BASE}/memory/catalog/topics/${encodeURIComponent(
                    topicSlug,
                )}/bundles/${encodeURIComponent(slug)}/memories`,
            )
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Failed to load images')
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

    const openPurchase = (b) => {
        if (!assignedPatientId) {
            Alert.alert('Select a patient', 'Choose a patient at the top first.')
            return
        }
        const noPurchaseNeeded =
            b.is_free !== false && !(Number(b.price_cents) > 0)
        if (noPurchaseNeeded) {
            Alert.alert(
                'Free bundle',
                'This bundle is already available to all patients.',
            )
            return
        }
        setBundleToBuy(b)
        setPurchaseOpen(true)
    }

    const confirmPurchase = async () => {
        if (!bundleToBuy || !assignedPatientId) return
        setBusy(true)
        try {
            const res = await fetch(`${API_BASE}/memory/catalog/bundles/purchase`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    caretaker_email: caretakerEmail,
                    patient_id: assignedPatientId,
                    topic_slug: topicSlug,
                    bundle_slug: bundleToBuy.bundle_slug,
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data?.detail || 'Purchase failed')
            setPurchaseOpen(false)
            setBundleToBuy(null)
            Alert.alert(
                'Done',
                data?.already_owned
                    ? data?.locked
                        ? 'This bundle is already reserved; payment is still awaiting admin approval before the patient can use it.'
                        : 'This patient already has this bundle unlocked.'
                    : data?.locked
                      ? 'Purchase recorded. Admin will confirm payment; the patient will get access after approval.'
                      : 'Bundle unlocked for your patient.',
            )
            await loadBundles(topicSlug, topicLabel)
        } catch (e) {
            Alert.alert('Error', e?.message || 'Purchase failed')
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
                            if (step === 'images') {
                                setStep('bundles')
                            } else if (step === 'bundles') {
                                setStep('topics')
                            } else {
                                navigation.goBack()
                            }
                        }}
                        hitSlop={10}
                        style={styles.backBtn}
                    >
                        <Feather name="arrow-left" size={22} color={COLORS.textDark} />
                    </Pressable>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.headerTitle} numberOfLines={1}>
                            {step === 'topics' && 'Memory library'}
                            {step === 'bundles' && topicLabel}
                            {step === 'images' && bundleTitle}
                        </Text>
                        <Text style={styles.headerSub} numberOfLines={1}>
                            {step === 'topics' && 'Browse topics and bundles'}
                            {step === 'bundles' && 'Pick a bundle to preview or buy'}
                            {step === 'images' && `${memories.length} images`}
                        </Text>
                    </View>
                </View>

                {step === 'bundles' && (
                    <View style={styles.patientBar}>
                        <Text style={styles.patientBarLabel}>Patient for purchase</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            {patients.map((p) => {
                                const active = p.id === assignedPatientId
                                return (
                                    <Pressable
                                        key={p.id}
                                        onPress={() => setAssignedPatientId(p.id)}
                                        style={[
                                            styles.patientChip,
                                            active && styles.patientChipActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.patientChipText,
                                                active && styles.patientChipTextActive,
                                            ]}
                                        >
                                            {p.name || `Patient ${p.id}`}
                                        </Text>
                                    </Pressable>
                                )
                            })}
                        </ScrollView>
                    </View>
                )}

                {loading ? (
                    <ActivityIndicator style={{ marginTop: 40 }} color={COLORS.primary} />
                ) : step === 'topics' ? (
                    <ScrollView
                        contentContainerStyle={
                            topics.length === 0
                                ? styles.topicsEmptyScroll
                                : styles.grid
                        }
                    >
                        {topics.length === 0 ? (
                            <View style={styles.emptyState}>
                                <View style={styles.emptyIconWrap}>
                                    <MaterialIcon
                                        name="folder-open-outline"
                                        size={44}
                                        color={COLORS.primary}
                                    />
                                </View>
                                <Text style={styles.emptyTitle}>
                                    No memories uploaded yet
                                </Text>
                                <Text style={styles.emptyBody}>
                                    The memory library will list topics here once generic
                                    images and a manifest are added on the server (see
                                    your team’s static/memory/generic folders), then the
                                    API is restarted.
                                </Text>
                            </View>
                        ) : (
                            topics.map((t) => (
                                <Pressable
                                    key={t.slug}
                                    onPress={() => loadBundles(t.slug, t.label)}
                                    style={({ pressed }) => [
                                        styles.topicCard,
                                        pressed && { opacity: 0.92 },
                                    ]}
                                >
                                    <LinearGradient
                                        colors={[COLORS.primary, COLORS.cyan]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.topicGrad}
                                    >
                                        <Feather name="layers" size={28} color="#FFFFFF" />
                                    </LinearGradient>
                                    <Text style={styles.topicTitle}>{t.label}</Text>
                                    {t.blurb ? (
                                        <Text style={styles.topicBlurb} numberOfLines={3}>
                                            {t.blurb}
                                        </Text>
                                    ) : (
                                        <Text
                                            style={styles.topicBlurbMuted}
                                            numberOfLines={2}
                                        >
                                            Tap to open bundles
                                        </Text>
                                    )}
                                </Pressable>
                            ))
                        )}
                    </ScrollView>
                ) : step === 'bundles' ? (
                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={
                            bundles.length === 0
                                ? [styles.bundleScroll, styles.topicsEmptyScroll]
                                : styles.bundleScroll
                        }
                    >
                        {bundles.length === 0 ? (
                            <View style={styles.emptyState}>
                                <View style={styles.emptyIconWrap}>
                                    <MaterialIcon
                                        name="package-variant-closed"
                                        size={40}
                                        color={COLORS.primary}
                                    />
                                </View>
                                <Text style={styles.emptyTitle}>No bundles here yet</Text>
                                <Text style={styles.emptyBody}>
                                    Add a subfolder under this topic with manifest.json
                                    and images on the server, then restart the API.
                                </Text>
                            </View>
                        ) : (
                            bundles.map((b) => {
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
                                                style={styles.bundleHeroImg}
                                                resizeMode="cover"
                                            />
                                        ) : (
                                            <LinearGradient
                                                colors={[g0, g1]}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={styles.bundleHeroImg}
                                            >
                                                <MaterialIcon
                                                    name="image-multiple-outline"
                                                    size={44}
                                                    color="rgba(255,255,255,0.9)"
                                                />
                                            </LinearGradient>
                                        )}
                                        <LinearGradient
                                            colors={[
                                                'transparent',
                                                'rgba(15,23,42,0.75)',
                                            ]}
                                            style={styles.bundleHeroFade}
                                        />
                                        <View style={styles.bundleBadgeRow}>
                                            {isFree ? (
                                                <View style={styles.badgeStarter}>
                                                    <MaterialIcon
                                                        name="gift-outline"
                                                        size={14}
                                                        color={COLORS.success}
                                                    />
                                                    <Text style={styles.badgeStarterText}>
                                                        Free for everyone
                                                    </Text>
                                                </View>
                                            ) : b.purchase_pending_admin ? (
                                                <View style={styles.badgePending}>
                                                    <MaterialIcon
                                                        name="clock-alert-outline"
                                                        size={14}
                                                        color="#B45309"
                                                    />
                                                    <Text style={styles.badgePendingText}>
                                                        Awaiting admin approval
                                                    </Text>
                                                </View>
                                            ) : b.is_purchased ? (
                                                <View style={styles.badgeOwned}>
                                                    <MaterialIcon
                                                        name="check-decagram"
                                                        size={15}
                                                        color="#15803D"
                                                    />
                                                    <Text style={styles.badgeOwnedText}>
                                                        Unlocked for patient
                                                    </Text>
                                                </View>
                                            ) : (
                                                <View style={styles.badgeAddon}>
                                                    <MaterialIcon
                                                        name="lock-outline"
                                                        size={14}
                                                        color={COLORS.amberText}
                                                    />
                                                    <Text style={styles.badgeAddonText}>
                                                        Paid bundle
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
                                                <Text style={styles.metaChipText}>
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
                                        {b.rating_count > 0 ? (
                                            <Text style={styles.ratingSub}>
                                                From {b.rating_count} patient rating
                                                {b.rating_count !== 1 ? 's' : ''}
                                            </Text>
                                        ) : (
                                            <Text style={styles.ratingSub}>
                                                Be the first to rate after preview
                                            </Text>
                                        )}
                                        <View style={styles.bundleFooter}>
                                            <View style={styles.previewCue}>
                                                <Text style={styles.previewCueText}>
                                                    Tap to preview
                                                </Text>
                                                <Feather
                                                    name="chevron-right"
                                                    size={18}
                                                    color={COLORS.cyan}
                                                />
                                            </View>
                                            {!isFree &&
                                                (b.is_purchased ? (
                                                    <View
                                                        style={[
                                                            styles.unlockBtn,
                                                            styles.unlockBtnGhost,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.unlockBtnText,
                                                                styles.unlockBtnTextGhost,
                                                            ]}
                                                        >
                                                            Purchased
                                                        </Text>
                                                    </View>
                                                ) : b.purchase_pending_admin ? (
                                                    <View
                                                        style={[
                                                            styles.unlockBtn,
                                                            styles.unlockBtnGhost,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.unlockBtnText,
                                                                styles.unlockBtnTextGhost,
                                                            ]}
                                                        >
                                                            Awaiting admin
                                                        </Text>
                                                    </View>
                                                ) : (
                                                    <Pressable
                                                        onPress={() => openPurchase(b)}
                                                        style={({ pressed }) => [
                                                            styles.unlockBtn,
                                                            pressed && { opacity: 0.92 },
                                                        ]}
                                                    >
                                                        <LinearGradient
                                                            colors={[
                                                                COLORS.primary,
                                                                COLORS.cyan,
                                                            ]}
                                                            start={{ x: 0, y: 0 }}
                                                            end={{ x: 1, y: 1 }}
                                                            style={styles.unlockBtnGrad}
                                                        >
                                                            <Text style={styles.unlockBtnTextSolid}>
                                                                Unlock for patient
                                                            </Text>
                                                        </LinearGradient>
                                                    </Pressable>
                                                ))}
                                        </View>
                                    </View>
                                </Pressable>
                            )
                        })
                        )}
                    </ScrollView>
                ) : (
                    <FlatList
                        data={memories}
                        keyExtractor={(item) => String(item.id)}
                        numColumns={2}
                        columnWrapperStyle={styles.imgRow}
                        contentContainerStyle={styles.imgList}
                        renderItem={({ item }) => {
                            const uri = imageUri(item.file_path)
                            return (
                                <View style={styles.imgCell}>
                                    {uri ? (
                                        <Image
                                            source={{ uri }}
                                            style={styles.thumb}
                                            resizeMode="cover"
                                        />
                                    ) : (
                                        <View style={[styles.thumb, styles.thumbPh]} />
                                    )}
                                    <Text style={styles.imgTitle} numberOfLines={2}>
                                        {item.title}
                                    </Text>
                                    {item.location ? (
                                        <Text
                                            style={styles.imgLoc}
                                            numberOfLines={1}
                                        >
                                            {item.location}
                                        </Text>
                                    ) : null}
                                    {item.description ? (
                                        <Text
                                            style={styles.imgDesc}
                                            numberOfLines={4}
                                        >
                                            {item.description}
                                        </Text>
                                    ) : null}
                                </View>
                            )
                        }}
                    />
                )}
            </SafeAreaView>

            {busy && (
                <View style={styles.busy}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                </View>
            )}

            <Modal visible={purchaseOpen} transparent animationType="fade">
                <View style={styles.modalRoot}>
                    <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={() => {
                            setPurchaseOpen(false)
                            setBundleToBuy(null)
                        }}
                    />
                    <View style={styles.modalSheet}>
                        {bundleToBuy?.cover_file_path ? (
                            <Image
                                source={{ uri: imageUri(bundleToBuy.cover_file_path) }}
                                style={styles.modalPreviewImg}
                                resizeMode="cover"
                            />
                        ) : (
                            <LinearGradient
                                colors={bundleGradientForSlug(
                                    bundleToBuy?.bundle_slug || '',
                                )}
                                style={styles.modalPreviewPh}
                            >
                                <MaterialIcon
                                    name="image-multiple-outline"
                                    size={40}
                                    color="rgba(255,255,255,0.95)"
                                />
                            </LinearGradient>
                        )}
                        <Text style={styles.modalEyebrow}>{topicLabel}</Text>
                        <Text style={styles.modalTitle}>
                            Unlock “{bundleToBuy?.display_name}”?
                        </Text>
                        <Text style={styles.modalBody}>
                            Photos in this bundle will appear in your patient’s
                            training gallery and quizzes after you confirm.
                        </Text>
                        <View style={styles.modalActions}>
                            <Pressable
                                onPress={() => {
                                    setPurchaseOpen(false)
                                    setBundleToBuy(null)
                                }}
                                style={styles.modalBtnGhost}
                            >
                                <Text style={styles.modalBtnGhostText}>Not now</Text>
                            </Pressable>
                            <Pressable onPress={confirmPurchase} style={styles.modalBtn}>
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    style={styles.modalBtnGrad}
                                >
                                    <Text style={styles.modalBtnText}>Confirm unlock</Text>
                                </LinearGradient>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
    },
    backBtn: { padding: 6 },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.textDark,
    },
    headerSub: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textMuted,
    },
    patientBar: {
        marginBottom: 10,
        gap: 6,
    },
    patientBarLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.textMuted,
    },
    patientChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginRight: 8,
    },
    patientChipActive: {
        backgroundColor: COLORS.primarySoft,
        borderColor: COLORS.primary,
    },
    patientChipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textMuted,
    },
    patientChipTextActive: { color: COLORS.primary },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        paddingBottom: 32,
        paddingTop: 8,
    },
    topicsEmptyScroll: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 48,
        paddingBottom: 40,
        justifyContent: 'center',
    },
    emptyState: {
        alignItems: 'center',
        maxWidth: 340,
        alignSelf: 'center',
    },
    emptyIconWrap: {
        width: 88,
        height: 88,
        borderRadius: 28,
        backgroundColor: COLORS.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    emptyTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.textDark,
        textAlign: 'center',
        marginBottom: 12,
        lineHeight: 26,
    },
    emptyBody: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.textMuted,
        textAlign: 'center',
        lineHeight: 22,
    },
    topicCard: {
        width: '48%',
        flexGrow: 1,
        minWidth: 150,
        backgroundColor: COLORS.card,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: '#1A2238',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 2,
    },
    topicGrad: {
        width: 52,
        height: 52,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    topicTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.textDark,
    },
    topicBlurb: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 4,
        lineHeight: 17,
    },
    topicBlurbMuted: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 4,
        lineHeight: 17,
        fontStyle: 'italic',
    },
    bundleScroll: {
        paddingBottom: 36,
        paddingTop: 4,
        gap: 16,
    },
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
        height: 132,
        position: 'relative',
        backgroundColor: '#E2E8F0',
    },
    bundleHeroImg: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bundleHeroFade: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 72,
    },
    bundleBadgeRow: {
        position: 'absolute',
        top: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    badgeStarter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.95)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: COLORS.successSoft,
    },
    badgeStarterText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.success,
    },
    badgeOwned: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.95)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    badgeOwnedText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: '#15803D',
    },
    badgeAddon: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.95)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    badgeAddonText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.amberText,
    },
    badgePending: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.95)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    badgePendingText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: '#B45309',
    },
    bundleBody: { padding: 16, paddingTop: 14 },
    bundleTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.textDark,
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
    metaChipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.primary,
    },
    starMeter: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    starMeterText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.textMuted,
        marginLeft: 4,
    },
    ratingSub: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: COLORS.textMuted,
        marginTop: 8,
    },
    bundleFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    previewCue: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    previewCueText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.cyan,
    },
    unlockBtn: {
        borderRadius: 14,
        overflow: 'hidden',
        minWidth: 118,
    },
    unlockBtnGrad: {
        paddingVertical: 11,
        paddingHorizontal: 14,
        alignItems: 'center',
    },
    unlockBtnTextSolid: {
        fontFamily: 'Poppins-Bold',
        fontSize: 12,
        color: '#FFFFFF',
    },
    unlockBtnGhost: {
        backgroundColor: '#F1F5F9',
        paddingVertical: 11,
        paddingHorizontal: 14,
        alignItems: 'center',
    },
    unlockBtnText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 12,
        color: COLORS.textMuted,
    },
    unlockBtnTextGhost: { color: COLORS.textMuted },
    imgList: { paddingBottom: 40, paddingTop: 4 },
    imgRow: { gap: 10, marginBottom: 10 },
    imgCell: {
        flex: 1,
        maxWidth: '48%',
        backgroundColor: COLORS.card,
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    thumb: { width: '100%', aspectRatio: 1, backgroundColor: '#F1F5F9' },
    thumbPh: {},
    imgTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.textDark,
        paddingHorizontal: 8,
        paddingTop: 8,
    },
    imgLoc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 10,
        color: COLORS.textMuted,
        paddingHorizontal: 8,
        paddingTop: 2,
    },
    imgDesc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 10,
        color: COLORS.textDark,
        lineHeight: 14,
        paddingHorizontal: 8,
        paddingTop: 4,
        paddingBottom: 8,
        opacity: 0.88,
    },
    busy: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: COLORS.overlay,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalRoot: {
        flex: 1,
        backgroundColor: COLORS.overlay,
        justifyContent: 'center',
        padding: 22,
    },
    modalSheet: {
        backgroundColor: COLORS.card,
        borderRadius: 24,
        padding: 20,
        overflow: 'hidden',
        maxWidth: 400,
        width: '100%',
        alignSelf: 'center',
    },
    modalPreviewImg: {
        width: '100%',
        height: 120,
        borderRadius: 16,
        marginBottom: 14,
        backgroundColor: '#E2E8F0',
    },
    modalPreviewPh: {
        width: '100%',
        height: 120,
        borderRadius: 16,
        marginBottom: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalEyebrow: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        color: COLORS.cyan,
        marginBottom: 4,
    },
    modalTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.textDark,
        lineHeight: 24,
    },
    modalBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.textMuted,
        marginTop: 10,
        lineHeight: 21,
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 12,
        marginTop: 20,
    },
    modalBtnGhost: { paddingVertical: 10, paddingHorizontal: 14 },
    modalBtnGhostText: {
        fontFamily: 'Poppins-SemiBold',
        color: COLORS.textMuted,
    },
    modalBtn: { borderRadius: 12, overflow: 'hidden' },
    modalBtnGrad: { paddingVertical: 12, paddingHorizontal: 20 },
    modalBtnText: {
        fontFamily: 'Poppins-Bold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
})

export default GenericMemoryLibrary
