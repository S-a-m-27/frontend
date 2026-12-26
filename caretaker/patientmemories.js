import React, { useCallback, useEffect, useMemo, useState } from 'react'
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
    Alert,
    Modal,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    FlatList,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { launchImageLibrary } from 'react-native-image-picker'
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
    pink: '#FF4D7E',
    pinkSoft: '#FFE2EC',
    success: '#16A34A',
    successSoft: '#DCFCE7',
    inputBg: '#F5F7FB',
    inputBorder: '#E5ECF3',
    chipBg: '#F5F7FB',
    chipActiveBg: '#F3E8FB',
    chipActiveText: '#8E1CCF',
    danger: '#E53935',
    dangerSoft: '#FFE2E5',
    overlay: 'rgba(15, 23, 42, 0.45)',
}

const TYPE_FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'specific', label: 'Specific' },
    { key: 'general', label: 'General' },
]

const fileUriOf = (path) => {
    if (!path) return null
    if (String(path).replace(/\\/g, '/') === 'static/default.jpg') return null
    if (path.startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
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

function slugToDisplayTitle(slug) {
    if (!slug) return 'Bundle'
    return String(slug)
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
}

function safeParseInterests(raw) {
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

function interestsToComma(raw) {
    return safeParseInterests(raw).join(', ')
}

function PatientMemories({ navigation, route }) {
    const caretakerEmail =
        route?.params?.caretakerEmail ||
        route?.params?.user?.userEmail ||
        ''
    const patientId = route?.params?.patientId
    const patientName = route?.params?.patientName || 'Patient'
    const interests = route?.params?.interests || []

    const [memories, setMemories] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [errorMsg, setErrorMsg] = useState('')

    const [yearFilter, setYearFilter] = useState(null)
    const [typeFilter, setTypeFilter] = useState('all')

    const [uploadOpen, setUploadOpen] = useState(false)
    const [shareOpen, setShareOpen] = useState(false)
    const [activeMemory, setActiveMemory] = useState(null)
    const [editMemoryOpen, setEditMemoryOpen] = useState(false)
    const [memoryToEdit, setMemoryToEdit] = useState(null)
    const [editPatientOpen, setEditPatientOpen] = useState(false)

    /** hub = bundle cards; personal = own uploads; libraryBundle = images inside one library bundle */
    const [browseStep, setBrowseStep] = useState('hub')
    const [topicSlugToLabel, setTopicSlugToLabel] = useState({})
    const [activeLibraryBundle, setActiveLibraryBundle] = useState(null)

    useEffect(() => {
        let cancelled = false
            ; (async () => {
                try {
                    const res = await fetch(`${API_BASE}/memory/catalog/topics`)
                    const data = await res.json()
                    if (cancelled || !Array.isArray(data)) return
                    const m = {}
                    data.forEach((t) => {
                        if (t.slug) m[t.slug] = t.label || t.slug
                    })
                    setTopicSlugToLabel(m)
                } catch {
                    /* optional */
                }
            })()
        return () => {
            cancelled = true
        }
    }, [])

    useEffect(() => {
        setBrowseStep('hub')
        setActiveLibraryBundle(null)
    }, [patientId])

    const fetchMemories = useCallback(async () => {
        if (!patientId || !caretakerEmail) {
            setErrorMsg('Missing patient or caretaker information')
            setLoading(false)
            return
        }
        try {
            setErrorMsg('')
            const url = `${API_BASE}/memory/personal/patient/${patientId}?email=${encodeURIComponent(
                caretakerEmail,
            )}&include_eligible_generic=true`
            const res = await fetch(url, {
                headers: { Accept: 'application/json' },
            })
            if (!res.ok) {
                const body = await res.json().catch(() => ({}))
                throw new Error(body?.detail || `Request failed (${res.status})`)
            }
            const data = await res.json()
            setMemories(Array.isArray(data) ? data : [])
        } catch (err) {
            setErrorMsg(err?.message || 'Could not load memories')
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [patientId, caretakerEmail])

    useFocusEffect(
        useCallback(() => {
            fetchMemories()
        }, [fetchMemories]),
    )

    const onRefresh = useCallback(() => {
        setRefreshing(true)
        fetchMemories()
    }, [fetchMemories])

    const personalMemories = useMemo(
        () => memories.filter((m) => m.library_type !== 'generic'),
        [memories],
    )

    const libraryBundleGroups = useMemo(() => {
        const map = new Map()
        for (const m of memories) {
            if (m.library_type !== 'generic') continue
            const topic = m.library_topic || 'unknown'
            const bundleSlug = m.library_collection_slug || 'included'
            const key = `${topic}::${bundleSlug}`
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    topic,
                    bundleSlug,
                    items: [],
                })
            }
            map.get(key).items.push(m)
        }
        const groups = Array.from(map.values())
        for (const g of groups) {
            g.items.sort((a, b) => a.id - b.id)
            g.displayName = slugToDisplayTitle(g.bundleSlug)
            g.topicLabel =
                topicSlugToLabel[g.topic] || slugToDisplayTitle(g.topic)
            g.count = g.items.length
            const firstPath =
                g.items[0] &&
                (Array.isArray(g.items[0].file_paths) &&
                    g.items[0].file_paths.length > 0
                    ? g.items[0].file_paths[0]
                    : g.items[0].file_path)
            g.coverUri = fileUriOf(firstPath)
        }
        groups.sort((a, b) => {
            const c = a.topicLabel.localeCompare(b.topicLabel)
            if (c !== 0) return c
            return a.displayName.localeCompare(b.displayName)
        })
        return groups
    }, [memories, topicSlugToLabel])

    const yearOptions = useMemo(() => {
        const years = personalMemories
            .map((m) => m.year)
            .filter((y) => y !== null && y !== undefined)
        return Array.from(new Set(years)).sort((a, b) => b - a)
    }, [personalMemories])

    const filteredPersonalMemories = useMemo(() => {
        return personalMemories.filter((m) => {
            if (yearFilter !== null && m.year !== yearFilter) return false
            if (typeFilter !== 'all' && m.memory_type !== typeFilter) return false
            return true
        })
    }, [personalMemories, yearFilter, typeFilter])

    const handleDelete = (memory) => {
        Alert.alert(
            'Delete memory',
            `Remove "${memory.related_person_name || memory.title || 'this memory'}"? This can't be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const res = await fetch(
                                `${API_BASE}/memory/personal/${memory.id}?email=${encodeURIComponent(
                                    caretakerEmail,
                                )}`,
                                { method: 'DELETE' },
                            )
                            if (!res.ok) {
                                const body = await res
                                    .json()
                                    .catch(() => ({}))
                                throw new Error(
                                    body?.detail ||
                                    `Delete failed (${res.status})`,
                                )
                            }
                            setMemories((prev) =>
                                prev.filter((m) => m.id !== memory.id),
                            )
                        } catch (err) {
                            Alert.alert(
                                'Failed',
                                err?.message || 'Could not delete',
                            )
                        }
                    },
                },
            ],
        )
    }

    const openShare = (memory) => {
        setActiveMemory(memory)
        setShareOpen(true)
    }

    const openEditMemory = (memory) => {
        if (memory.library_type === 'generic') {
            Alert.alert(
                'Read-only',
                'Library catalog photos are managed on the server, not here.',
            )
            return
        }
        setMemoryToEdit(memory)
        setEditMemoryOpen(true)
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
                        onPress={() => {
                            if (browseStep === 'hub') {
                                navigation.goBack()
                            } else {
                                setBrowseStep('hub')
                                setActiveLibraryBundle(null)
                            }
                        }}
                        style={({ pressed }) => [
                            styles.iconBtn,
                            pressed && styles.iconBtnPressed,
                        ]}
                        hitSlop={10}
                    >
                        <Feather
                            name="arrow-left"
                            size={20}
                            color={COLORS.textDark}
                        />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerTitle} numberOfLines={1}>
                            {browseStep === 'hub' && `${patientName}'s memories`}
                            {browseStep === 'personal' && 'Personal photos'}
                            {browseStep === 'libraryBundle' &&
                                activeLibraryBundle?.displayName}
                        </Text>
                        <Text style={styles.headerSubtitle} numberOfLines={2}>
                            {browseStep === 'hub' &&
                                `${personalMemories.length} personal · ${libraryBundleGroups.length} library bundle(s)`}
                            {browseStep === 'personal' &&
                                `${filteredPersonalMemories.length} shown`}
                            {browseStep === 'libraryBundle' &&
                                activeLibraryBundle?.topicLabel}
                        </Text>
                    </View>
                    {browseStep === 'hub' ? (
                        <Pressable
                            onPress={() => setEditPatientOpen(true)}
                            style={({ pressed }) => [
                                styles.iconBtn,
                                pressed && styles.iconBtnPressed,
                            ]}
                            hitSlop={8}
                            accessibilityLabel="Edit patient details"
                        >
                            <MaterialIcon
                                name="account-edit-outline"
                                size={22}
                                color={COLORS.primary}
                            />
                        </Pressable>
                    ) : (
                        <View style={{ width: 42 }} />
                    )}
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
                    {browseStep === 'hub' && interests.length > 0 && (
                        <View style={styles.interestsBar}>
                            <MaterialIcon
                                name="heart-outline"
                                size={15}
                                color={COLORS.primary}
                            />
                            <Text
                                style={styles.interestsText}
                                numberOfLines={2}
                            >
                                <Text style={styles.interestsLabel}>
                                    Interests:{' '}
                                </Text>
                                {interests.join(', ')}
                            </Text>
                        </View>
                    )}

                    {browseStep !== 'libraryBundle' && (
                        <Pressable
                            onPress={() => setUploadOpen(true)}
                            android_ripple={{
                                color: 'rgba(255,255,255,0.18)',
                            }}
                            style={({ pressed }) => [
                                styles.uploadBtnShadow,
                                pressed && { transform: [{ scale: 0.98 }] },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.uploadBtn}
                            >
                                <Feather name="plus" size={18} color="#FFFFFF" />
                                <Text style={styles.uploadBtnText}>
                                    Upload Memory
                                </Text>
                            </LinearGradient>
                        </Pressable>
                    )}

                    {browseStep === 'hub' && (
                        <Text style={styles.hubHint}>
                            Choose Personal photos or a library bundle — bundle
                            layout matches the Library screen.
                        </Text>
                    )}

                    {/* Filters — personal list only */}
                    {browseStep === 'personal' && (
                        <View style={styles.filtersCard}>
                            <View style={styles.filterGroup}>
                                <Text style={styles.filterLabel}>Type</Text>
                                <View style={styles.filterChipsRow}>
                                    {TYPE_FILTERS.map((t) => {
                                        const active = typeFilter === t.key
                                        return (
                                            <Pressable
                                                key={t.key}
                                                onPress={() =>
                                                    setTypeFilter(t.key)
                                                }
                                                style={[
                                                    styles.filterChip,
                                                    active &&
                                                    styles.filterChipActive,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.filterChipText,
                                                        active && {
                                                            color: COLORS.chipActiveText,
                                                        },
                                                    ]}
                                                >
                                                    {t.label}
                                                </Text>
                                            </Pressable>
                                        )
                                    })}
                                </View>
                            </View>

                            {yearOptions.length > 0 && (
                                <View style={styles.filterGroup}>
                                    <Text style={styles.filterLabel}>Year</Text>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={
                                            styles.filterChipsScroll
                                        }
                                    >
                                        <Pressable
                                            onPress={() => setYearFilter(null)}
                                            style={[
                                                styles.filterChip,
                                                yearFilter === null &&
                                                styles.filterChipActive,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.filterChipText,
                                                    yearFilter === null && {
                                                        color: COLORS.chipActiveText,
                                                    },
                                                ]}
                                            >
                                                Any
                                            </Text>
                                        </Pressable>
                                        {yearOptions.map((y) => {
                                            const active = yearFilter === y
                                            return (
                                                <Pressable
                                                    key={y}
                                                    onPress={() => setYearFilter(y)}
                                                    style={[
                                                        styles.filterChip,
                                                        active &&
                                                        styles.filterChipActive,
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.filterChipText,
                                                            active && {
                                                                color: COLORS.chipActiveText,
                                                            },
                                                        ]}
                                                    >
                                                        {y}
                                                    </Text>
                                                </Pressable>
                                            )
                                        })}
                                    </ScrollView>
                                </View>
                            )}
                        </View>
                    )}

                    {loading && memories.length === 0 && (
                        <View style={styles.loadingRow}>
                            <ActivityIndicator color={COLORS.primary} />
                            <Text style={styles.loadingText}>
                                Loading memories...
                            </Text>
                        </View>
                    )}

                    {!!errorMsg && (
                        <View style={styles.errorBanner}>
                            <Feather
                                name="alert-circle"
                                size={16}
                                color="#B00020"
                            />
                            <Text style={styles.errorText}>{errorMsg}</Text>
                        </View>
                    )}

                    {!loading &&
                        browseStep === 'hub' &&
                        personalMemories.length === 0 &&
                        libraryBundleGroups.length === 0 &&
                        !errorMsg && (
                            <View style={styles.emptyState}>
                                <View style={styles.emptyIcon}>
                                    <MaterialIcon
                                        name="image-off-outline"
                                        size={36}
                                        color={COLORS.primary}
                                    />
                                </View>
                                <Text style={styles.emptyTitle}>
                                    No memories yet
                                </Text>
                                <Text style={styles.emptySubtitle}>
                                    Tap Upload Memory for personal photos, or add
                                    library bundles from the Library screen.
                                </Text>
                            </View>
                        )}

                    {!loading &&
                        browseStep === 'personal' &&
                        filteredPersonalMemories.length === 0 &&
                        !errorMsg && (
                            <View style={styles.emptyState}>
                                <View style={styles.emptyIcon}>
                                    <MaterialIcon
                                        name="image-off-outline"
                                        size={36}
                                        color={COLORS.primary}
                                    />
                                </View>
                                <Text style={styles.emptyTitle}>
                                    {personalMemories.length === 0
                                        ? 'No personal photos yet'
                                        : 'No matches'}
                                </Text>
                                <Text style={styles.emptySubtitle}>
                                    {personalMemories.length === 0
                                        ? 'Tap Upload Memory to add the first one.'
                                        : 'Try clearing the filters.'}
                                </Text>
                            </View>
                        )}

                    {!loading &&
                        browseStep === 'libraryBundle' &&
                        activeLibraryBundle &&
                        activeLibraryBundle.items.length === 0 &&
                        !errorMsg && (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyTitle}>
                                    No images in this bundle
                                </Text>
                            </View>
                        )}

                    {browseStep === 'hub' && !loading && !errorMsg && (
                        <>
                            <Pressable
                                onPress={() => setBrowseStep('personal')}
                                style={({ pressed }) => [
                                    styles.hubPersonalCard,
                                    pressed && { opacity: 0.95 },
                                ]}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.hubPersonalIcon}
                                >
                                    <Feather
                                        name="user"
                                        size={26}
                                        color="#FFFFFF"
                                    />
                                </LinearGradient>
                                <View style={styles.hubPersonalTextCol}>
                                    <Text style={styles.hubPersonalTitle}>
                                        Personal photos
                                    </Text>
                                    <Text style={styles.hubPersonalSub}>
                                        {personalMemories.length} upload
                                        {personalMemories.length !== 1
                                            ? 's'
                                            : ''}{' '}
                                        · tap to view or manage
                                    </Text>
                                </View>
                                <Feather
                                    name="chevron-right"
                                    size={22}
                                    color={COLORS.cyan}
                                />
                            </Pressable>

                            {libraryBundleGroups.map((g, idx) => {
                                const showTopic =
                                    idx === 0 ||
                                    g.topicLabel !==
                                    libraryBundleGroups[idx - 1]
                                        .topicLabel
                                const [g0, g1] = bundleGradientForSlug(
                                    g.bundleSlug,
                                )
                                return (
                                    <View key={g.key}>
                                        {showTopic ? (
                                            <Text style={styles.hubTopicHeading}>
                                                {g.topicLabel}
                                            </Text>
                                        ) : null}
                                        <Pressable
                                            onPress={() => {
                                                setActiveLibraryBundle(g)
                                                setBrowseStep('libraryBundle')
                                            }}
                                            style={({ pressed }) => [
                                                styles.hubBundleCard,
                                                pressed && {
                                                    opacity: 0.96,
                                                    transform: [
                                                        { scale: 0.995 },
                                                    ],
                                                },
                                            ]}
                                        >
                                            <View style={styles.hubBundleHero}>
                                                {g.coverUri ? (
                                                    <Image
                                                        source={{ uri: g.coverUri }}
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
                                                        <View
                                                            style={
                                                                styles.hubBundleHeroPh
                                                            }
                                                        >
                                                            <MaterialIcon
                                                                name="image-multiple-outline"
                                                                size={40}
                                                                color="rgba(255,255,255,0.92)"
                                                            />
                                                        </View>
                                                    </LinearGradient>
                                                )}
                                                <LinearGradient
                                                    colors={[
                                                        'transparent',
                                                        'rgba(15,23,42,0.75)',
                                                    ]}
                                                    style={styles.hubBundleFade}
                                                />
                                            </View>
                                            <View style={styles.hubBundleBody}>
                                                <Text
                                                    style={styles.hubBundleTopic}
                                                    numberOfLines={1}
                                                >
                                                    {g.topicLabel}
                                                </Text>
                                                <Text
                                                    style={styles.hubBundleName}
                                                    numberOfLines={2}
                                                >
                                                    {g.displayName}
                                                </Text>
                                                <Text style={styles.hubBundleMeta}>
                                                    {g.count} photo
                                                    {g.count !== 1 ? 's' : ''}
                                                </Text>
                                                <View style={styles.hubBundleCue}>
                                                    <Text style={styles.hubBundleCueTxt}>
                                                        Tap to open
                                                    </Text>
                                                    <Feather
                                                        name="chevron-right"
                                                        size={18}
                                                        color={COLORS.cyan}
                                                    />
                                                </View>
                                            </View>
                                        </Pressable>
                                    </View>
                                )
                            })}
                        </>
                    )}

                    {browseStep === 'personal' &&
                        filteredPersonalMemories.map((m) => (
                            <MemoryCard
                                key={m.id}
                                memory={m}
                                primaryPatientId={patientId}
                                onDelete={() => handleDelete(m)}
                                onShare={() => openShare(m)}
                                onEdit={() => openEditMemory(m)}
                            />
                        ))}

                    {browseStep === 'libraryBundle' &&
                        activeLibraryBundle &&
                        activeLibraryBundle.items.map((m) => (
                            <MemoryCard
                                key={m.id}
                                memory={m}
                                primaryPatientId={patientId}
                                onDelete={() => handleDelete(m)}
                                onShare={() => openShare(m)}
                                onEdit={() => openEditMemory(m)}
                            />
                        ))}
                </ScrollView>
            </SafeAreaView>

            <UploadMemoryModal
                visible={uploadOpen}
                onClose={() => setUploadOpen(false)}
                onUploaded={(newMemory) => {
                    setMemories((prev) => [newMemory, ...prev])
                    setUploadOpen(false)
                }}
                patientId={patientId}
                caretakerEmail={caretakerEmail}
            />

            <ShareMemoryModal
                visible={shareOpen}
                onClose={() => {
                    setShareOpen(false)
                    setActiveMemory(null)
                }}
                memory={activeMemory}
                caretakerEmail={caretakerEmail}
                onShared={(updatedMemory) => {
                    setMemories((prev) =>
                        prev.map((m) =>
                            m.id === updatedMemory.id ? updatedMemory : m,
                        ),
                    )
                    setShareOpen(false)
                    setActiveMemory(null)
                }}
            />

            <EditMemoryModal
                visible={editMemoryOpen}
                memory={memoryToEdit}
                caretakerEmail={caretakerEmail}
                onClose={() => {
                    setEditMemoryOpen(false)
                    setMemoryToEdit(null)
                }}
                onSaved={(updated) => {
                    setMemories((prev) =>
                        prev.map((m) => (m.id === updated.id ? updated : m)),
                    )
                    setEditMemoryOpen(false)
                    setMemoryToEdit(null)
                }}
            />

            <EditPatientModal
                visible={editPatientOpen}
                patientId={patientId}
                caretakerEmail={caretakerEmail}
                onClose={() => setEditPatientOpen(false)}
                onSaved={(p) => {
                    navigation.setParams({
                        patientName: p.name || patientName,
                        interests: safeParseInterests(p.interests),
                    })
                    setEditPatientOpen(false)
                }}
            />
        </View>
    )
}

/* -------------------- Memory card -------------------- */

const memoryImagePaths = (memory) => {
    if (Array.isArray(memory.file_paths) && memory.file_paths.length > 0) {
        return memory.file_paths
    }
    return memory.file_path ? [memory.file_path] : []
}

const MemoryCard = ({ memory, primaryPatientId, onDelete, onShare, onEdit }) => {
    const isLibrary = memory.library_type === 'generic'
    const isShared =
        !isLibrary &&
        (memory.patient_id !== primaryPatientId ||
            (memory.shared_with_ids && memory.shared_with_ids.length > 0))
    const isOwnedHere =
        !isLibrary && memory.patient_id === primaryPatientId
    const imagePaths = memoryImagePaths(memory)
    const imageUris = imagePaths
        .map((p) => fileUriOf(p))
        .filter(Boolean)
    const meta = isLibrary
        ? [
            'Library',
            memory.library_topic
                ? String(memory.library_topic).replace(/_/g, ' ')
                : null,
            memory.library_collection_slug
                ? String(memory.library_collection_slug).replace(/_/g, ' ')
                : null,
            memory.location || null,
        ]
            .filter(Boolean)
            .join(' · ')
        : [
            memory.memory_type === 'general'
                ? 'General Memory'
                : 'Specific Memory',
            memory.year ? String(memory.year) : null,
            memory.location ? memory.location : null,
        ]
            .filter(Boolean)
            .join(' · ')

    const personLine = [
        memory.related_person_name,
        memory.related_person_relation,
    ]
        .filter(Boolean)
        .join(' · ')

    return (
        <View style={styles.memoryCard}>
            <View style={styles.thumbWrap}>
                {memory.category === 'image' && imageUris.length === 1 ? (
                    <Image
                        source={{ uri: imageUris[0] }}
                        style={styles.thumb}
                        resizeMode="cover"
                    />
                ) : memory.category === 'image' && imageUris.length > 1 ? (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.thumbScroll}
                        contentContainerStyle={styles.thumbScrollInner}
                    >
                        {imageUris.map((uri, idx) => (
                            <Image
                                key={`${uri}-${idx}`}
                                source={{ uri }}
                                style={styles.thumbTile}
                                resizeMode="cover"
                            />
                        ))}
                    </ScrollView>
                ) : (
                    <LinearGradient
                        colors={['#E9D5FF', '#DBEAFE']}
                        style={styles.thumb}
                    >
                        <MaterialIcon
                            name={
                                memory.category === 'video'
                                    ? 'play-circle-outline'
                                    : memory.category === 'audio'
                                        ? 'music-circle-outline'
                                        : 'image-outline'
                            }
                            size={36}
                            color={COLORS.primary}
                        />
                    </LinearGradient>
                )}
                {(isShared || isLibrary) && (
                    <View
                        style={[
                            styles.sharedBadge,
                            isLibrary && styles.libraryBadge,
                        ]}
                    >
                        <Feather
                            name={isLibrary ? 'book-open' : 'users'}
                            size={11}
                            color="#FFFFFF"
                        />
                    </View>
                )}
            </View>

            <View style={styles.memoryBody}>
                <Text style={styles.memoryTitle} numberOfLines={2}>
                    {memory.related_person_name || memory.title || 'Memory'}
                </Text>
                <Text style={styles.memoryMeta} numberOfLines={2}>
                    {meta}
                </Text>

                {!!personLine && (
                    <View style={styles.personRow}>
                        <Feather name="user" size={12} color={COLORS.primary} />
                        <Text style={styles.personRowText} numberOfLines={2}>
                            {personLine}
                        </Text>
                    </View>
                )}

                {!!memory.description && (
                    <Text style={styles.memoryDesc} numberOfLines={3}>
                        {memory.description}
                    </Text>
                )}

                {memory.shared_with_names &&
                    memory.shared_with_names.length > 0 && (
                        <Text style={styles.sharedNote} numberOfLines={1}>
                            <Feather name="users" size={11} /> Shared with{' '}
                            {memory.shared_with_names.join(', ')}
                        </Text>
                    )}

                <View style={styles.memoryActions}>
                    {!isLibrary && (
                        <Pressable
                            onPress={onEdit}
                            style={({ pressed }) => [
                                styles.actionBtn,
                                pressed && {
                                    backgroundColor: COLORS.primarySoft,
                                },
                            ]}
                            hitSlop={6}
                        >
                            <Feather
                                name="edit-2"
                                size={14}
                                color={COLORS.primary}
                            />
                            <Text style={styles.actionBtnText}>Edit</Text>
                        </Pressable>
                    )}
                    {isLibrary ? (
                        <View style={styles.libraryNote}>
                            <MaterialIcon
                                name="information-outline"
                                size={14}
                                color={COLORS.cyan}
                            />
                            <Text style={styles.libraryNoteText}>
                                From the Memory Library (read-only here; manage on
                                the server).
                            </Text>
                        </View>
                    ) : isOwnedHere ? (
                        <>
                            <Pressable
                                onPress={onShare}
                                style={({ pressed }) => [
                                    styles.actionBtn,
                                    pressed && {
                                        backgroundColor: COLORS.primarySoft,
                                    },
                                ]}
                                hitSlop={6}
                            >
                                <Feather
                                    name="users"
                                    size={14}
                                    color={COLORS.primary}
                                />
                                <Text style={styles.actionBtnText}>Share</Text>
                            </Pressable>
                            <Pressable
                                onPress={onDelete}
                                style={({ pressed }) => [
                                    styles.actionBtn,
                                    styles.actionBtnDanger,
                                    pressed && {
                                        backgroundColor: COLORS.dangerSoft,
                                    },
                                ]}
                                hitSlop={6}
                            >
                                <Feather
                                    name="trash-2"
                                    size={14}
                                    color={COLORS.danger}
                                />
                                <Text
                                    style={[
                                        styles.actionBtnText,
                                        { color: COLORS.danger },
                                    ]}
                                >
                                    Delete
                                </Text>
                            </Pressable>
                        </>
                    ) : (
                        <View style={styles.borrowedTag}>
                            <Feather
                                name="link"
                                size={11}
                                color={COLORS.cyan}
                            />
                            <Text style={styles.borrowedTagText}>
                                Shared from another patient
                            </Text>
                        </View>
                    )}
                </View>
            </View>
        </View>
    )
}

/* -------------------- Upload modal -------------------- */

const UploadMemoryModal = ({
    visible,
    onClose,
    onUploaded,
    patientId,
    caretakerEmail,
}) => {
    const [hint1, setHint1] = useState('')
    const [hint2, setHint2] = useState('')
    const [hint3, setHint3] = useState('')
    const [personName, setPersonName] = useState('')
    const [personRelation, setPersonRelation] = useState('')
    const [descriptionText, setDescriptionText] = useState('')
    const [year, setYear] = useState('')
    const [location, setLocation] = useState('')
    const [memoryType, setMemoryType] = useState('specific')
    const [photos, setPhotos] = useState([])
    const [submitting, setSubmitting] = useState(false)

    const MAX_PHOTOS = 15

    const reset = () => {
        setHint1('')
        setHint2('')
        setHint3('')
        setPersonName('')
        setPersonRelation('')
        setDescriptionText('')
        setYear('')
        setLocation('')
        setMemoryType('specific')
        setPhotos([])
        setSubmitting(false)
    }

    const close = () => {
        if (submitting) return
        reset()
        onClose()
    }

    const pickPhotos = async () => {
        try {
            const remaining = MAX_PHOTOS - photos.length
            if (remaining <= 0) {
                Alert.alert(
                    'Photo limit',
                    `You can add up to ${MAX_PHOTOS} photos per memory.`,
                )
                return
            }
            const result = await launchImageLibrary({
                mediaType: 'photo',
                quality: 0.85,
                selectionLimit: remaining,
            })
            if (result?.didCancel) return
            const assets = result?.assets || []
            const newItems = assets
                .filter((a) => a?.uri)
                .map((asset, i) => ({
                    uri: asset.uri,
                    fileName:
                        asset.fileName ||
                        `memory_${Date.now()}_${i}.jpg`,
                    type: asset.type || 'image/jpeg',
                }))
            if (!newItems.length) return
            setPhotos((prev) =>
                [...prev, ...newItems].slice(0, MAX_PHOTOS),
            )
        } catch (err) {
            Alert.alert('Photo error', err?.message || 'Could not pick images')
        }
    }

    const submit = async () => {
        if (!personName.trim()) {
            return Alert.alert(
                'Missing name',
                'Please enter the name of the person shown in the photo.',
            )
        }
        // if (!photos.length) {
        //     return Alert.alert(
        //         'Missing photos',
        //         'Please pick at least one photo of the person.',
        //     )
        // }
        if (year && Number.isNaN(Number(year))) {
            return Alert.alert('Invalid year', 'Year must be a number')
        }

        const form = new FormData()
        form.append('patient_id', String(patientId))
        form.append('caretaker_email', caretakerEmail)
        form.append('memory_type', memoryType)
        form.append('category', 'image')
        form.append('related_person_name', personName.trim())
        if (hint1.trim()) form.append('hint_1', hint1.trim())
        if (hint2.trim()) form.append('hint_2', hint2.trim())
        if (hint3.trim()) form.append('hint_3', hint3.trim())

        if (personRelation.trim()) {
            form.append('related_person_relation', personRelation.trim())
        }
        if (descriptionText.trim()) {
            form.append('description', descriptionText.trim())
        }
        if (year) form.append('year', String(parseInt(year, 10)))
        if (location.trim()) form.append('location', location.trim())
        photos.forEach((p) => {
            form.append('files', {
                uri: p.uri,
                name: p.fileName,
                type: p.type,
            })
        })

        try {
            setSubmitting(true)

            const res = await fetch(`${API_BASE}/memory/personal/upload`, {
                method: 'POST',
                body: form,
            })
            const data = await res.json()
            if (!res.ok) {
                throw new Error(data?.detail || 'Upload failed')
            }
            onUploaded(data)
            if (data?.ai_training?.status === 'error') {
                Alert.alert(
                    'Memory saved',
                    data.ai_training.detail ||
                    'Face training could not run. Try clearer, front-facing photos.',
                )
            }
            reset()
        } catch (err) {
            Alert.alert('Upload failed', err?.message || 'Something went wrong')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={close}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.modalRoot}
            >
                <Pressable style={styles.modalBackdrop} onPress={close} />
                <View style={styles.modalSheet}>
                    <View style={styles.modalHandle} />
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Upload Memory</Text>
                        <Pressable
                            onPress={close}
                            style={styles.modalCloseBtn}
                            hitSlop={8}
                        >
                            <Feather
                                name="x"
                                size={18}
                                color={COLORS.textMuted}
                            />
                        </Pressable>
                    </View>

                    <ScrollView
                        contentContainerStyle={styles.modalScroll}
                        keyboardShouldPersistTaps="handled"
                    >
                        {photos.length === 0 ? (
                            <Pressable
                                onPress={pickPhotos}
                                style={({ pressed }) => [
                                    styles.dropZone,
                                    pressed && { opacity: 0.85 },
                                ]}
                            >
                                <View style={styles.dropIcon}>
                                    <Feather
                                        name="upload-cloud"
                                        size={26}
                                        color={COLORS.primary}
                                    />
                                </View>
                                <Text style={styles.dropTitle}>
                                    Tap to pick photos
                                </Text>
                                <Text style={styles.dropSubtitle}>
                                    Select one or more (same person)
                                </Text>
                            </Pressable>
                        ) : (
                            <View style={styles.photoStripWrap}>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.photoStrip}
                                >
                                    {photos.map((p, idx) => (
                                        <View
                                            key={`${p.uri}-${idx}`}
                                            style={styles.photoStripItem}
                                        >
                                            <Image
                                                source={{ uri: p.uri }}
                                                style={styles.photoStripThumb}
                                            />
                                            <Pressable
                                                onPress={() =>
                                                    setPhotos((prev) =>
                                                        prev.filter(
                                                            (_, i) =>
                                                                i !== idx,
                                                        ),
                                                    )
                                                }
                                                style={styles.photoStripRemove}
                                                hitSlop={4}
                                            >
                                                <Feather
                                                    name="x"
                                                    size={12}
                                                    color="#FFFFFF"
                                                />
                                            </Pressable>
                                        </View>
                                    ))}
                                    {photos.length < MAX_PHOTOS && (
                                        <Pressable
                                            onPress={pickPhotos}
                                            style={({ pressed }) => [
                                                styles.photoStripAdd,
                                                pressed && { opacity: 0.85 },
                                            ]}
                                        >
                                            <Feather
                                                name="plus"
                                                size={22}
                                                color={COLORS.primary}
                                            />
                                        </Pressable>
                                    )}
                                </ScrollView>
                                <View style={styles.photoStripFooter}>
                                    <Text style={styles.photoStripCount}>
                                        {photos.length} photo
                                        {photos.length !== 1 ? 's' : ''}{' '}
                                        selected
                                    </Text>
                                    <Pressable
                                        onPress={() => setPhotos([])}
                                        style={styles.removeFileBtn}
                                    >
                                        <Feather
                                            name="trash-2"
                                            size={12}
                                            color={COLORS.danger}
                                        />
                                        <Text style={styles.removeFileText}>
                                            Clear all
                                        </Text>
                                    </Pressable>
                                </View>
                            </View>
                        )}

                        <View style={styles.modalSectionBlock}>
                            <Text style={styles.modalSectionTitle}>
                                Person in the photo
                            </Text>
                            <Text style={styles.modalSectionHint}>
                                The name you enter is stored with these images. In
                                quiz mode, the patient chooses this name as the
                                correct answer for this memory. During training they
                                can flag any image that feels distressing or
                                triggering (e.g. PTSD-related) for your review — flags
                                do not delete uploads.
                            </Text>
                        </View>

                        <View style={styles.modalField}>


                            <Text style={styles.modalLabel}>
                                Name{' '}
                                <Text style={styles.modalLabelReq}>*</Text>
                            </Text>
                            <View style={styles.modalInput}>
                                <Feather
                                    name="user"
                                    size={16}
                                    color={COLORS.textSubtle}
                                />
                                <TextInput
                                    value={personName}
                                    onChangeText={setPersonName}
                                    placeholder="e.g. Ahmed Ali"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                />
                            </View>
                            <Text style={styles.modalLabel}>
                                Description
                            </Text>
                            <TextInput
                                value={descriptionText}
                                onChangeText={setDescriptionText}
                                placeholder="Short description of this memory"
                                placeholderTextColor="#94A3B8"
                                style={styles.modalInputText}
                            />
                        </View>

                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>
                                Relation to patient
                            </Text>
                            <View style={styles.modalInput}>
                                <MaterialIcon
                                    name="account-heart-outline"
                                    size={17}
                                    color={COLORS.textSubtle}
                                />
                                <TextInput
                                    value={personRelation}
                                    onChangeText={setPersonRelation}
                                    placeholder="e.g. Grandson, Sister, Friend"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                />
                            </View>
                        </View>

                        <View style={styles.modalField}>
                            <Text style={styles.modalSectionTitle}>
                                Hints (shown one at a time in quiz)
                            </Text>
                            <Text style={styles.modalSectionHint}>
                                Add up to 3 hints. During the quiz the patient
                                can tap Hint 1, Hint 2, Hint 3 to reveal them
                                one by one.
                            </Text>

                            <Text style={styles.modalLabel}>Hint 1</Text>
                            <View style={styles.modalInput}>
                                <Feather name="message-circle" size={16} color={COLORS.textSubtle} />
                                <TextInput
                                    value={hint1}
                                    onChangeText={setHint1}
                                    placeholder="e.g. This person is a close family member"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                    maxLength={300}
                                />
                            </View>

                            <Text style={[styles.modalLabel, { marginTop: 10 }]}>Hint 2</Text>
                            <View style={styles.modalInput}>
                                <Feather name="message-circle" size={16} color={COLORS.textSubtle} />
                                <TextInput
                                    value={hint2}
                                    onChangeText={setHint2}
                                    placeholder="e.g. You have known this person for many years"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                    maxLength={300}
                                />
                            </View>

                            <Text style={[styles.modalLabel, { marginTop: 10 }]}>Hint 3</Text>
                            <View style={styles.modalInput}>
                                <Feather name="message-circle" size={16} color={COLORS.textSubtle} />
                                <TextInput
                                    value={hint3}
                                    onChangeText={setHint3}
                                    placeholder="e.g. Their name starts with the letter A"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                    maxLength={300}
                                />
                            </View>
                        </View>

                        <View style={styles.modalRow}>
                            <View
                                style={[styles.modalField, { flex: 1 }]}
                            >
                                <Text style={styles.modalLabel}>Year</Text>
                                <View style={styles.modalInput}>
                                    <Feather
                                        name="calendar"
                                        size={16}
                                        color={COLORS.textSubtle}
                                    />
                                    <TextInput
                                        value={year}
                                        onChangeText={(t) =>
                                            setYear(
                                                t.replace(/[^0-9]/g, ''),
                                            )
                                        }
                                        placeholder="2002"
                                        placeholderTextColor="#94A3B8"
                                        style={styles.modalInputText}
                                        keyboardType="number-pad"
                                        maxLength={4}
                                    />
                                </View>
                            </View>
                            <View style={[styles.modalField, { flex: 1.4 }]}>
                                <Text style={styles.modalLabel}>Location</Text>
                                <View style={styles.modalInput}>
                                    <Feather
                                        name="map-pin"
                                        size={16}
                                        color={COLORS.textSubtle}
                                    />
                                    <TextInput
                                        value={location}
                                        onChangeText={setLocation}
                                        placeholder="Lahore"
                                        placeholderTextColor="#94A3B8"
                                        style={styles.modalInputText}
                                    />
                                </View>
                            </View>
                        </View>

                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>Memory Type</Text>
                            <View style={styles.segmented}>
                                {[
                                    {
                                        key: 'specific',
                                        label: 'Specific',
                                        icon: 'star',
                                    },
                                    {
                                        key: 'general',
                                        label: 'General',
                                        icon: 'globe',
                                    },
                                ].map((opt) => {
                                    const active = memoryType === opt.key
                                    return (
                                        <Pressable
                                            key={opt.key}
                                            onPress={() =>
                                                setMemoryType(opt.key)
                                            }
                                            style={[
                                                styles.segmentItem,
                                                active &&
                                                styles.segmentItemActive,
                                            ]}
                                        >
                                            <Feather
                                                name={opt.icon}
                                                size={14}
                                                color={
                                                    active
                                                        ? '#FFFFFF'
                                                        : COLORS.textMuted
                                                }
                                            />
                                            <Text
                                                style={[
                                                    styles.segmentText,
                                                    active && {
                                                        color: '#FFFFFF',
                                                    },
                                                ]}
                                            >
                                                {opt.label}
                                            </Text>
                                        </Pressable>
                                    )
                                })}
                            </View>
                        </View>

                        <Pressable
                            onPress={submit}
                            disabled={submitting}
                            android_ripple={{
                                color: 'rgba(255,255,255,0.18)',
                            }}
                            style={({ pressed }) => [
                                styles.modalCta,
                                pressed && { transform: [{ scale: 0.98 }] },
                                submitting && { opacity: 0.7 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.modalCtaInner}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Feather
                                            name="upload"
                                            size={16}
                                            color="#FFFFFF"
                                        />
                                        <Text style={styles.modalCtaText}>
                                            Upload Memory
                                        </Text>
                                    </>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    )
}

/* -------------------- Share modal -------------------- */

const ShareMemoryModal = ({
    visible,
    onClose,
    memory,
    caretakerEmail,
    onShared,
}) => {
    const [candidates, setCandidates] = useState([])
    const [selected, setSelected] = useState(new Set())
    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)

    const load = useCallback(async () => {
        if (!memory) return
        try {
            setLoading(true)
            const res = await fetch(
                `${API_BASE}/memory/personal/${memory.id}/shareable-patients?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
            )
            if (!res.ok) {
                const body = await res.json().catch(() => ({}))
                throw new Error(body?.detail || `Failed (${res.status})`)
            }
            const data = await res.json()
            setCandidates(Array.isArray(data) ? data : [])
            setSelected(
                new Set(
                    (data || [])
                        .filter((c) => c.has_access)
                        .map((c) => c.id),
                ),
            )
        } catch (err) {
            Alert.alert('Failed', err?.message || 'Could not load patients')
        } finally {
            setLoading(false)
        }
    }, [memory, caretakerEmail])

    React.useEffect(() => {
        if (visible) load()
    }, [visible, load])

    const toggle = (id) => {
        setSelected((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const save = async () => {
        try {
            setSaving(true)
            const res = await fetch(
                `${API_BASE}/memory/personal/${memory.id}/share?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        patient_ids: Array.from(selected),
                    }),
                },
            )
            const data = await res.json()
            if (!res.ok) {
                throw new Error(data?.detail || 'Share failed')
            }
            onShared(data)
        } catch (err) {
            Alert.alert('Failed', err?.message || 'Could not share')
        } finally {
            setSaving(false)
        }
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View style={styles.modalRoot}>
                <Pressable style={styles.modalBackdrop} onPress={onClose} />
                <View style={styles.modalSheet}>
                    <View style={styles.modalHandle} />
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Share Memory</Text>
                        <Pressable
                            onPress={onClose}
                            style={styles.modalCloseBtn}
                            hitSlop={8}
                        >
                            <Feather
                                name="x"
                                size={18}
                                color={COLORS.textMuted}
                            />
                        </Pressable>
                    </View>
                    <Text style={styles.shareSubtitle}>
                        Pick the other patients who should also see this
                        memory.
                    </Text>

                    {loading ? (
                        <View style={styles.loadingRow}>
                            <ActivityIndicator color={COLORS.primary} />
                            <Text style={styles.loadingText}>
                                Loading patients...
                            </Text>
                        </View>
                    ) : candidates.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptySubtitle}>
                                You only have one patient. Add another to
                                share memories.
                            </Text>
                        </View>
                    ) : (
                        <FlatList
                            data={candidates}
                            keyExtractor={(item) => String(item.id)}
                            contentContainerStyle={{ paddingHorizontal: 16 }}
                            renderItem={({ item }) => {
                                const checked = selected.has(item.id)
                                const photo = fileUriOf(
                                    item.profile_photo_path,
                                )
                                return (
                                    <Pressable
                                        onPress={() => toggle(item.id)}
                                        style={[
                                            styles.shareRow,
                                            checked && styles.shareRowActive,
                                        ]}
                                    >
                                        <View style={styles.shareAvatar}>
                                            {photo ? (
                                                <Image
                                                    source={{ uri: photo }}
                                                    style={
                                                        styles.shareAvatarImg
                                                    }
                                                />
                                            ) : (
                                                <Text
                                                    style={
                                                        styles.shareAvatarTxt
                                                    }
                                                >
                                                    {(item.name || 'P')
                                                        .charAt(0)
                                                        .toUpperCase()}
                                                </Text>
                                            )}
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.shareName}>
                                                {item.name}
                                            </Text>
                                            {item.relation && (
                                                <Text
                                                    style={styles.shareRelation}
                                                >
                                                    {item.relation}
                                                </Text>
                                            )}
                                        </View>
                                        <View
                                            style={[
                                                styles.checkbox,
                                                checked &&
                                                styles.checkboxActive,
                                            ]}
                                        >
                                            {checked && (
                                                <Feather
                                                    name="check"
                                                    size={13}
                                                    color="#FFFFFF"
                                                />
                                            )}
                                        </View>
                                    </Pressable>
                                )
                            }}
                        />
                    )}

                    <View style={styles.shareFooter}>
                        <Pressable
                            onPress={save}
                            disabled={saving || loading}
                            android_ripple={{
                                color: 'rgba(255,255,255,0.18)',
                            }}
                            style={({ pressed }) => [
                                styles.modalCta,
                                pressed && { transform: [{ scale: 0.98 }] },
                                (saving || loading) && { opacity: 0.7 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.modalCtaInner}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.modalCtaText}>
                                        Save sharing
                                    </Text>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    )
}

/* -------------------- Edit memory (personal only) -------------------- */

const EditMemoryModal = ({
    visible,
    memory,
    caretakerEmail,
    onClose,
    onSaved,
}) => {
    const [personName, setPersonName] = useState('')
    const [personRelation, setPersonRelation] = useState('')
    const [titleText, setTitleText] = useState('')
    const [descriptionText, setDescriptionText] = useState('')
    const [year, setYear] = useState('')
    const [location, setLocation] = useState('')
    const [memoryType, setMemoryType] = useState('specific')
    const [submitting, setSubmitting] = useState(false)

    React.useEffect(() => {
        if (!visible || !memory) return
        setPersonName((memory.related_person_name || '').trim())
        setPersonRelation((memory.related_person_relation || '').trim())
        setTitleText((memory.title || '').trim())
        setDescriptionText((memory.description || '').trim())
        setYear(memory.year != null ? String(memory.year) : '')
        setLocation((memory.location || '').trim())
        setMemoryType(memory.memory_type === 'general' ? 'general' : 'specific')
    }, [visible, memory])

    const close = () => {
        if (submitting) return
        onClose()
    }

    const submit = async () => {
        if (!memory || !caretakerEmail) return
        setSubmitting(true)
        try {
            const fd = new FormData()
            fd.append('title', titleText.trim())
            fd.append('related_person_name', personName.trim())
            fd.append('related_person_relation', personRelation.trim())
            fd.append('description', descriptionText.trim())
            fd.append('location', location.trim())
            fd.append('memory_type', memoryType)
            const y = parseInt(year, 10)
            if (year.trim() && !Number.isNaN(y)) fd.append('year', String(y))

            const res = await fetch(
                `${API_BASE}/memory/personal/${memory.id}?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                {
                    method: 'PATCH',
                    body: fd,
                    headers: { Accept: 'application/json' },
                },
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(data?.detail || 'Update failed')
            }
            onSaved(data)
        } catch (e) {
            Alert.alert('Update failed', e?.message || 'Try again')
        } finally {
            setSubmitting(false)
        }
    }

    if (!memory) return null

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={close}
        >
            <KeyboardAvoidingView
                style={styles.modalRoot}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <Pressable style={styles.modalBackdrop} onPress={close} />
                <View style={styles.modalSheet}>
                    <View style={styles.modalHandle} />
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Edit memory</Text>
                        <Pressable
                            onPress={close}
                            style={styles.modalCloseBtn}
                            hitSlop={8}
                        >
                            <Feather
                                name="x"
                                size={18}
                                color={COLORS.textMuted}
                            />
                        </Pressable>
                    </View>

                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ paddingBottom: 28 }}
                    >
                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>Person shown</Text>
                            <View style={styles.modalInput}>
                                <TextInput
                                    value={personName}
                                    onChangeText={setPersonName}
                                    placeholder="Name"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                />
                            </View>
                        </View>
                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>Relationship</Text>
                            <View style={styles.modalInput}>
                                <TextInput
                                    value={personRelation}
                                    onChangeText={setPersonRelation}
                                    placeholder="e.g. Grandson"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                />
                            </View>
                        </View>
                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>Short title (optional)</Text>
                            <View style={styles.modalInput}>
                                <TextInput
                                    value={titleText}
                                    onChangeText={setTitleText}
                                    placeholder="Shown if no person name"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputText}
                                />
                            </View>
                        </View>
                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>Description / story</Text>
                            <TextInput
                                value={descriptionText}
                                onChangeText={setDescriptionText}
                                placeholder="Context for training and quiz…"
                                placeholderTextColor="#94A3B8"
                                style={styles.modalTextArea}
                                multiline
                            />
                        </View>
                        <View style={styles.modalRow}>
                            <View style={[styles.modalField, { flex: 1 }]}>
                                <Text style={styles.modalLabel}>Year</Text>
                                <TextInput
                                    value={year}
                                    onChangeText={setYear}
                                    placeholder="2002"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputBare}
                                    keyboardType="number-pad"
                                    maxLength={4}
                                />
                            </View>
                            <View style={[styles.modalField, { flex: 1.4 }]}>
                                <Text style={styles.modalLabel}>Location</Text>
                                <TextInput
                                    value={location}
                                    onChangeText={setLocation}
                                    placeholder="City"
                                    placeholderTextColor="#94A3B8"
                                    style={styles.modalInputBare}
                                />
                            </View>
                        </View>
                        <View style={styles.modalField}>
                            <Text style={styles.modalLabel}>Memory type</Text>
                            <View style={styles.segmented}>
                                {[
                                    { key: 'specific', label: 'Specific' },
                                    { key: 'general', label: 'General' },
                                ].map((opt) => {
                                    const active = memoryType === opt.key
                                    return (
                                        <Pressable
                                            key={opt.key}
                                            onPress={() => setMemoryType(opt.key)}
                                            style={[
                                                styles.segmentItem,
                                                active && styles.segmentItemActive,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.segmentText,
                                                    active && { color: '#FFFFFF' },
                                                ]}
                                            >
                                                {opt.label}
                                            </Text>
                                        </Pressable>
                                    )
                                })}
                            </View>
                        </View>

                        <Pressable
                            onPress={submit}
                            disabled={submitting}
                            android_ripple={{
                                color: 'rgba(255,255,255,0.18)',
                            }}
                            style={({ pressed }) => [
                                styles.modalCta,
                                pressed && { transform: [{ scale: 0.98 }] },
                                submitting && { opacity: 0.7 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.modalCtaInner}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.modalCtaText}>
                                        Save changes
                                    </Text>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    )
}

/* -------------------- Edit patient profile -------------------- */

const EditPatientModal = ({
    visible,
    patientId,
    caretakerEmail,
    onClose,
    onSaved,
}) => {
    const [loading, setLoading] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [name, setName] = useState('')
    const [age, setAge] = useState('')
    const [relation, setRelation] = useState('')
    const [profession, setProfession] = useState('')
    const [dob, setDob] = useState('')
    const [location, setLocation] = useState('')
    const [loginId, setLoginId] = useState('')
    const [gender, setGender] = useState('')
    const [medicalInfo, setMedicalInfo] = useState('')
    const [interestsComma, setInterestsComma] = useState('')
    const [subInterestsComma, setSubInterestsComma] = useState('')

    const load = useCallback(async () => {
        if (!visible || !patientId || !caretakerEmail) return
        setLoading(true)
        try {
            const res = await fetch(
                `${API_BASE}/dashboard/patients/${patientId}?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                { headers: { Accept: 'application/json' } },
            )
            const p = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(p?.detail || 'Could not load patient')
            }
            setName((p.name || '').trim())
            setAge(p.age != null && p.age !== 0 ? String(p.age) : '')
            setRelation((p.relation || '').trim())
            setProfession((p.profession || '').trim())
            setDob((p.dob || '').trim())
            setLocation((p.location || '').trim())
            setLoginId((p.login_id || '').trim())
            setGender((p.gender || '').trim())
            setMedicalInfo((p.medical_info || '').trim())
            setInterestsComma(interestsToComma(p.interests))
            setSubInterestsComma(interestsToComma(p.sub_interests))
        } catch (e) {
            Alert.alert('Error', e?.message || 'Load failed')
            onClose()
        } finally {
            setLoading(false)
        }
    }, [visible, patientId, caretakerEmail, onClose])

    React.useEffect(() => {
        if (visible) load()
    }, [visible, load])

    const close = () => {
        if (submitting) return
        onClose()
    }

    const save = async () => {
        if (!patientId || !caretakerEmail) return
        setSubmitting(true)
        try {
            const body = {}
            body.name = name.trim()
            body.relation = relation.trim()
            body.profession = profession.trim()
            body.dob = dob.trim()
            body.location = location.trim()
            body.login_id = loginId.trim()
            body.gender = gender.trim()
            body.medical_info = medicalInfo.trim()
            if (age.trim() === '') {
                body.age = 0
            } else {
                const ai = parseInt(age, 10)
                if (!Number.isNaN(ai)) body.age = ai
            }
            const iArr = interestsComma
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            body.interests = JSON.stringify(iArr)
            const siArr = subInterestsComma
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            body.sub_interests = JSON.stringify(siArr)

            const res = await fetch(
                `${API_BASE}/dashboard/patients/${patientId}?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                {
                    method: 'PATCH',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(body),
                },
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(data?.detail || 'Save failed')
            }
            onSaved(data)
        } catch (e) {
            Alert.alert('Save failed', e?.message || 'Try again')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={close}
        >
            <KeyboardAvoidingView
                style={styles.modalRoot}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <Pressable style={styles.modalBackdrop} onPress={close} />
                <View style={[styles.modalSheet, { maxHeight: '92%' }]}>
                    <View style={styles.modalHandle} />
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Edit patient</Text>
                        <Pressable
                            onPress={close}
                            style={styles.modalCloseBtn}
                            hitSlop={8}
                        >
                            <Feather
                                name="x"
                                size={18}
                                color={COLORS.textMuted}
                            />
                        </Pressable>
                    </View>

                    {loading ? (
                        <View style={styles.loadingRow}>
                            <ActivityIndicator color={COLORS.primary} />
                            <Text style={styles.loadingText}>Loading…</Text>
                        </View>
                    ) : (
                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={{ paddingBottom: 28 }}
                        >
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Name</Text>
                                <TextInput
                                    value={name}
                                    onChangeText={setName}
                                    style={styles.modalInputBare}
                                    placeholder="Patient name"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.modalRow}>
                                <View style={[styles.modalField, { flex: 1 }]}>
                                    <Text style={styles.modalLabel}>Age</Text>
                                    <TextInput
                                        value={age}
                                        onChangeText={setAge}
                                        style={styles.modalInputBare}
                                        keyboardType="number-pad"
                                        placeholder="—"
                                        placeholderTextColor="#94A3B8"
                                    />
                                </View>
                                <View style={[styles.modalField, { flex: 1.2 }]}>
                                    <Text style={styles.modalLabel}>Gender</Text>
                                    <TextInput
                                        value={gender}
                                        onChangeText={setGender}
                                        style={styles.modalInputBare}
                                        placeholder="—"
                                        placeholderTextColor="#94A3B8"
                                    />
                                </View>
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Relation to you</Text>
                                <TextInput
                                    value={relation}
                                    onChangeText={setRelation}
                                    style={styles.modalInputBare}
                                    placeholder="e.g. Mother"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Profession</Text>
                                <TextInput
                                    value={profession}
                                    onChangeText={setProfession}
                                    style={styles.modalInputBare}
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Date of birth</Text>
                                <TextInput
                                    value={dob}
                                    onChangeText={setDob}
                                    style={styles.modalInputBare}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Location</Text>
                                <TextInput
                                    value={location}
                                    onChangeText={setLocation}
                                    style={styles.modalInputBare}
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Reference ID</Text>
                                <TextInput
                                    value={loginId}
                                    onChangeText={setLoginId}
                                    style={styles.modalInputBare}
                                    placeholder="Optional display ID"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>Medical notes</Text>
                                <TextInput
                                    value={medicalInfo}
                                    onChangeText={setMedicalInfo}
                                    style={styles.modalTextArea}
                                    multiline
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>
                                    Interests (comma-separated)
                                </Text>
                                <TextInput
                                    value={interestsComma}
                                    onChangeText={setInterestsComma}
                                    style={styles.modalInputBare}
                                    placeholder="music, travel"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.modalField}>
                                <Text style={styles.modalLabel}>
                                    Sub-interests (comma-separated)
                                </Text>
                                <TextInput
                                    value={subInterestsComma}
                                    onChangeText={setSubInterestsComma}
                                    style={styles.modalInputBare}
                                />
                            </View>

                            <Pressable
                                onPress={save}
                                disabled={submitting}
                                android_ripple={{
                                    color: 'rgba(255,255,255,0.18)',
                                }}
                                style={({ pressed }) => [
                                    styles.modalCta,
                                    pressed && { transform: [{ scale: 0.98 }] },
                                    submitting && { opacity: 0.7 },
                                ]}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.modalCtaInner}
                                >
                                    {submitting ? (
                                        <ActivityIndicator color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.modalCtaText}>
                                            Save patient
                                        </Text>
                                    )}
                                </LinearGradient>
                            </Pressable>
                        </ScrollView>
                    )}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    )
}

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
        paddingTop: 6,
        paddingBottom: 6,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    iconBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.7)',
        shadowColor: '#1A2238',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },
    iconBtnPressed: { transform: [{ scale: 0.95 }] },
    headerCenter: { flex: 1, alignItems: 'center' },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 19,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    headerSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        marginTop: -1,
        textAlign: 'center',
        paddingHorizontal: 8,
    },

    hubHint: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        lineHeight: 18,
        marginBottom: 14,
        textAlign: 'center',
    },
    hubTopicHeading: {
        fontFamily: 'Poppins-Bold',
        fontSize: 13,
        color: COLORS.textDark,
        marginBottom: 8,
        marginTop: 4,
    },
    hubPersonalCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: COLORS.card,
        borderRadius: 18,
        padding: 14,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.divider,
        ...Platform.select({
            ios: {
                shadowColor: '#0F172A',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.08,
                shadowRadius: 12,
            },
            android: { elevation: 4 },
        }),
    },
    hubPersonalIcon: {
        width: 52,
        height: 52,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hubPersonalTextCol: { flex: 1, minWidth: 0 },
    hubPersonalTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.textDark,
    },
    hubPersonalSub: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    hubBundleCard: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        overflow: 'hidden',
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.divider,
        ...Platform.select({
            ios: {
                shadowColor: '#0F172A',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.1,
                shadowRadius: 16,
            },
            android: { elevation: 6 },
        }),
    },
    hubBundleHero: {
        height: 120,
        position: 'relative',
        backgroundColor: '#E2E8F0',
    },
    hubBundleHeroPh: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hubBundleFade: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 56,
    },
    hubBundleBody: { padding: 14 },
    hubBundleTopic: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.cyan,
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    hubBundleName: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.textDark,
        marginTop: 4,
        lineHeight: 21,
    },
    hubBundleMeta: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        marginTop: 8,
    },
    hubBundleCue: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: COLORS.divider,
    },
    hubBundleCueTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.cyan,
    },

    scroll: { paddingHorizontal: 16, paddingBottom: 36, paddingTop: 6 },

    interestsBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: COLORS.primarySoft,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 9,
        marginBottom: 12,
    },
    interestsLabel: {
        fontFamily: 'Poppins-Bold',
        color: COLORS.primary,
    },
    interestsText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textDark,
    },

    uploadBtnShadow: {
        borderRadius: 999,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.3,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
        marginBottom: 14,
    },
    uploadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 13,
        borderRadius: 999,
    },
    uploadBtnText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15.5,
        color: '#FFFFFF',
        letterSpacing: 0.2,
    },

    filtersCard: {
        backgroundColor: COLORS.card,
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 14,
        gap: 12,
        shadowColor: '#1A2238',
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },
    filterGroup: { gap: 8 },
    filterLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.textSubtle,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    filterChipsRow: {
        flexDirection: 'row',
        gap: 8,
        flexWrap: 'wrap',
    },
    filterChipsScroll: {
        flexDirection: 'row',
        gap: 8,
        paddingRight: 12,
    },
    filterChip: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: COLORS.chipBg,
        borderWidth: 1,
        borderColor: COLORS.inputBorder,
    },
    filterChipActive: {
        backgroundColor: COLORS.chipActiveBg,
        borderColor: COLORS.primary,
    },
    filterChipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12.5,
        color: COLORS.textMuted,
    },

    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 18,
    },
    loadingText: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: COLORS.textMuted,
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FFE6E9',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 12,
    },
    errorText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: '#B00020',
    },

    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 50,
    },
    emptyIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(142,28,207,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    emptyTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.textDark,
    },
    emptySubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textMuted,
        marginTop: 4,
        textAlign: 'center',
        paddingHorizontal: 20,
    },

    /* memory card */
    memoryCard: {
        backgroundColor: COLORS.card,
        borderRadius: 18,
        marginBottom: 12,
        flexDirection: 'row',
        padding: 12,
        gap: 12,
        shadowColor: '#1A2238',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
    },
    thumbWrap: {
        position: 'relative',
    },
    thumb: {
        width: 88,
        height: 88,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    thumbScroll: {
        width: 88,
        height: 88,
        borderRadius: 14,
        overflow: 'hidden',
    },
    thumbScrollInner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingRight: 4,
    },
    thumbTile: {
        width: 72,
        height: 88,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
    },
    sharedBadge: {
        position: 'absolute',
        top: -4,
        right: -4,
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: COLORS.cyan,
        borderWidth: 2,
        borderColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    libraryBadge: {
        backgroundColor: COLORS.primary,
    },
    libraryNote: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        width: '100%',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    libraryNoteText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 11.5,
        color: COLORS.textMuted,
        lineHeight: 16,
    },
    memoryBody: { flex: 1, justifyContent: 'space-between' },
    memoryTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.textDark,
    },
    memoryMeta: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    personRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
        marginTop: 6,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 10,
        backgroundColor: COLORS.primarySoft,
        alignSelf: 'flex-start',
        maxWidth: '100%',
    },
    personRowText: {
        flex: 1,
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12.5,
        color: COLORS.textDark,
    },
    memoryDesc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textSubtle,
        marginTop: 6,
        lineHeight: 17,
    },
    sharedNote: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11.5,
        color: COLORS.cyan,
        marginTop: 4,
    },
    memoryActions: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 8,
        flexWrap: 'wrap',
    },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: COLORS.primarySoft,
    },
    actionBtnDanger: {
        backgroundColor: COLORS.dangerSoft,
    },
    actionBtnText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.primary,
    },
    borrowedTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: '#E0F4FA',
    },
    borrowedTagText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11.5,
        color: COLORS.cyan,
    },

    /* modals */
    modalRoot: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    modalBackdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: COLORS.overlay,
    },
    modalSheet: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingBottom: 20,
        maxHeight: '90%',
    },
    modalHandle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#CBD5E1',
        alignSelf: 'center',
        marginTop: 8,
        marginBottom: 4,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    modalTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.textDark,
    },
    modalCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: COLORS.inputBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalScroll: {
        paddingHorizontal: 18,
        paddingTop: 14,
        paddingBottom: 24,
        gap: 14,
    },

    dropZone: {
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        borderRadius: 16,
        backgroundColor: '#F8FAFC',
        paddingVertical: 26,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        minHeight: 150,
    },
    dropPreview: {
        width: '100%',
        height: 180,
        borderRadius: 12,
    },
    dropIcon: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: COLORS.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    dropTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.textDark,
    },
    dropSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textSubtle,
        marginTop: 2,
    },
    removeFileBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: COLORS.dangerSoft,
        marginTop: -4,
    },
    removeFileText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.danger,
    },

    photoStripWrap: {
        gap: 10,
    },
    photoStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 4,
    },
    photoStripItem: {
        position: 'relative',
    },
    photoStripThumb: {
        width: 76,
        height: 96,
        borderRadius: 14,
        backgroundColor: '#F1F5F9',
    },
    photoStripRemove: {
        position: 'absolute',
        top: 4,
        right: 4,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: 'rgba(15,23,42,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    photoStripAdd: {
        width: 76,
        height: 96,
        borderRadius: 14,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
    },
    photoStripFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
    },
    photoStripCount: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textMuted,
    },

    modalRow: { flexDirection: 'row', gap: 10 },
    modalField: { gap: 6 },
    modalLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textDark,
        marginLeft: 2,
    },
    modalLabelReq: {
        fontFamily: 'Poppins-Bold',
        color: COLORS.primary,
    },
    modalSectionBlock: {
        marginTop: 4,
        marginBottom: 2,
        gap: 4,
    },
    modalSectionTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 14,
        color: COLORS.textDark,
        marginLeft: 2,
    },
    modalSectionHint: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        marginLeft: 2,
        lineHeight: 17,
    },
    modalInput: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        paddingHorizontal: 12,
        borderWidth: 1.2,
        borderColor: COLORS.inputBorder,
    },
    modalTextareaWrap: {
        alignItems: 'flex-start',
        paddingVertical: 8,
        minHeight: 100,
    },
    modalInputText: {
        flex: 1,
        paddingVertical: Platform.OS === 'ios' ? 12 : 9,
        fontFamily: 'Poppins-Medium',
        fontSize: 14.5,
        color: COLORS.textDark,
    },
    modalInputBare: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 12 : 9,
        borderWidth: 1.2,
        borderColor: COLORS.inputBorder,
        fontFamily: 'Poppins-Medium',
        fontSize: 14.5,
        color: COLORS.textDark,
    },
    modalTextArea: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1.2,
        borderColor: COLORS.inputBorder,
        minHeight: 100,
        textAlignVertical: 'top',
        fontFamily: 'Poppins-Medium',
        fontSize: 14.5,
        color: COLORS.textDark,
    },
    modalTextarea: {
        minHeight: 88,
        paddingTop: Platform.OS === 'ios' ? 4 : 2,
    },

    segmented: {
        flexDirection: 'row',
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        padding: 4,
        gap: 4,
    },
    segmentItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 9,
    },
    segmentItemActive: {
        backgroundColor: COLORS.primary,
    },
    segmentText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textMuted,
    },

    modalCta: {
        marginTop: 8,
        borderRadius: 999,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.3,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
    },
    modalCtaInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        borderRadius: 999,
    },
    modalCtaText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15.5,
        color: '#FFFFFF',
        letterSpacing: 0.2,
    },

    /* share */
    shareSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        paddingHorizontal: 18,
        paddingBottom: 8,
    },
    shareRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: COLORS.inputBg,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 8,
        borderWidth: 1.2,
        borderColor: 'transparent',
    },
    shareRowActive: {
        backgroundColor: COLORS.primarySoft,
        borderColor: COLORS.primary,
    },
    shareAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    shareAvatarImg: { width: '100%', height: '100%' },
    shareAvatarTxt: {
        fontFamily: 'Poppins-Bold',
        color: '#FFFFFF',
        fontSize: 16,
    },
    shareName: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.textDark,
    },
    shareRelation: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 1,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxActive: {
        borderColor: COLORS.primary,
        backgroundColor: COLORS.primary,
    },
    shareFooter: {
        paddingHorizontal: 18,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: COLORS.divider,
    },
})

export default PatientMemories
