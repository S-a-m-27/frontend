import React from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    ScrollView,
    StatusBar,
    ActivityIndicator,
    RefreshControl,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { useCallback, useState } from 'react'
import { useFocusEffect } from '@react-navigation/native'

import { API_BASE } from '../config/api'

const SESSION_GRADIENTS = [
    ['#8E1CCF', '#1AA7C9'],
    ['#3D8BFF', '#1AA7C9'],
    ['#FF4D7E', '#8E1CCF'],
    ['#22C55E', '#1AA7C9'],
    ['#FF8A65', '#FF4D7E'],
]

const COLORS = {
    bgTop: '#D4E5F5',
    bgBottom: '#EAF3FB',
    card: '#FFFFFF',
    textDark: '#0F172A',
    textMuted: '#475569',
    textSubtle: '#64748B',
    divider: '#E5ECF3',
    avatarBg: '#F3F4F6',
    primary: '#8E1CCF',
    cyan: '#1AA7C9',
    online: '#22C55E',
    statBlue: '#3D8BFF',
    statBlueTint: '#EAF2FF',
    statGreen: '#22C55E',
    statGreenTint: '#E6F8EE',
    statPurple: '#8E1CCF',
    statPurpleTint: '#F3E8FB',
    statPink: '#FF4D7E',
    statPinkTint: '#FFEAF1',
    actionCyan: '#1AA7C9',
    actionCyanBg: '#E6F8FB',
    actionOrange: '#FF8A65',
    actionOrangeBg: '#FFF1EC',
    actionPurple: '#8E1CCF',
    actionPurpleBg: '#F3E8FB',
}

const buildStats = (data = {}) => [
    {
        key: 'patients',
        icon: <MaterialIcon name="account-group" size={26} color="#FFFFFF" />,
        iconBg: COLORS.statBlue,
        cellTint: COLORS.statBlueTint,
        value: String(data.totalPatients ?? 0),
        label: 'Total Patients',
    },
    {
        key: 'memories',
        icon: <MaterialIcon name="brain" size={24} color="#FFFFFF" />,
        iconBg: COLORS.statGreen,
        cellTint: COLORS.statGreenTint,
        value: String(data.totalMemories ?? 0),
        label: 'Total Memories',
    },
    {
        key: 'sessions',
        icon: (
            <MaterialIcon
                name="calendar-check"
                size={24}
                color="#FFFFFF"
            />
        ),
        iconBg: COLORS.statPurple,
        cellTint: COLORS.statPurpleTint,
        value: String(data.sessionsThisWeek ?? 0),
        label: 'Sessions this week',
    },
    {
        key: 'active',
        icon: <MaterialIcon name="heart-pulse" size={24} color="#FFFFFF" />,
        iconBg: COLORS.statPink,
        cellTint: COLORS.statPinkTint,
        value: String(data.activeToday ?? 0),
        label: 'Active Today',
    },
]

const ACTIONS = [
    {
        key: 'patients',
        label: 'Patients',
        icon: <Feather name="users" size={24} color={COLORS.actionCyan} />,
        bg: COLORS.actionCyanBg,
        accent: COLORS.actionCyan,
    },
    {
        key: 'settings',
        label: 'Settings',
        icon: <Feather name="settings" size={24} color={COLORS.actionOrange} />,
        bg: COLORS.actionOrangeBg,
        accent: COLORS.actionOrange,
    },
    {
        key: 'addPatient',
        label: 'Add\nPatient',
        icon: (
            <MaterialIcon
                name="account-multiple-plus-outline"
                size={26}
                color={COLORS.actionCyan}
            />
        ),
        bg: COLORS.actionCyanBg,
        accent: COLORS.actionCyan,
    },
    {
        key: 'libraries',
        label: 'Libraries',
        icon: <Feather name="book-open" size={24} color={COLORS.actionPurple} />,
        bg: COLORS.actionPurpleBg,
        accent: COLORS.actionPurple,
    },
    {
        key: 'patientFlags',
        label: 'Comfort &\nsafety',
        icon: <Feather name="flag" size={24} color="#C026D3" />,
        bg: '#FAE8FF',
        accent: '#C026D3',
    },
]

const decorateSessions = (raw = []) =>
    raw.map((s, i) => ({
        id: String(s.id),
        name: s.patientName || 'Patient',
        mode: s.mode || 'Session',
        minutes: Number(s.minutes ?? 0),
        gradient: SESSION_GRADIENTS[i % SESSION_GRADIENTS.length],
    }))

// Insert a space at camelCase boundaries so "SarahJohnson" -> "Sarah Johnson".
// Safe for already-spaced names too.
const humanizeName = (raw = '') =>
    raw
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\s+/g, ' ')
        .trim()

const initialsOf = (name) => {
    const cleaned = humanizeName(name)
    if (!cleaned) return 'U'
    return cleaned
        .split(' ')
        .map((p) => p[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase()
}

function Dashboard({ navigation, route }) {
    const user = route?.params?.user ?? {}
    const email = user.userEmail || user.email

    const [overview, setOverview] = useState(null)
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [errorMsg, setErrorMsg] = useState('')

    const apiName = humanizeName(overview?.profile?.userName)
    const displayName =
        apiName || humanizeName(user.userName) || 'Caretaker'
    const subtitleLine =
        overview?.profile?.userEmail ||
        email ||
        `Member since ${overview?.profile?.memberSince || new Date().getFullYear()}`

    const stats = buildStats(overview?.stats)
    const recentSessions = decorateSessions(overview?.recentSessions)

    const fetchDashboardData = useCallback(async () => {
        if (!email) {
            setErrorMsg('Missing caretaker email')
            setLoading(false)
            return
        }
        try {
            setErrorMsg('')
            const url = `${API_BASE}/dashboard/overview?email=${encodeURIComponent(
                email,
            )}`
            const res = await fetch(url, {
                method: 'GET',
                headers: { Accept: 'application/json' },
            })
            if (!res.ok) {
                throw new Error(`Request failed (${res.status})`)
            }
            const data = await res.json()
            setOverview(data)
        } catch (err) {
            setErrorMsg(err?.message || 'Could not load dashboard')
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [email])

    const onRefresh = useCallback(() => {
        setRefreshing(true)
        fetchDashboardData()
    }, [fetchDashboardData])

    const handleActionPress = useCallback(
        (key) => {
            if (key === 'addPatient') {
                navigation.navigate('AddPatient', {
                    caretakerEmail: email,
                    user,
                })
            } else if (key === 'patients') {
                navigation.navigate('Patients', {
                    caretakerEmail: email,
                    user,
                })
            } else if (key === 'libraries') {
                navigation.navigate('GenericMemoryLibrary', {
                    caretakerEmail: email,
                    user,
                })
            } else if (key === 'patientFlags') {
                navigation.navigate('PatientMemoryFlags', {
                    caretakerEmail: email,
                    user,
                })
            }
        },
        [navigation, email, user],
    )

    useFocusEffect(
        useCallback(() => {
            fetchDashboardData()
        }, [fetchDashboardData]),
    )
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

            {/* Subtle decorative blobs */}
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
                {/* Header */}
                <View style={styles.header}>
                    <Pressable
                        onPress={() => navigation && navigation.goBack && navigation.goBack()}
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
                        <Text style={styles.headerTitle}>Memory Jogger</Text>
                        <Text style={styles.headerSubtitle}>
                            Caretaker Dashboard
                        </Text>
                    </View>
                    <Pressable
                        onPress={() =>
                            navigation.replace('LoginScreen')
                        }
                        style={({ pressed }) => [
                            styles.iconBtn,
                            pressed && styles.iconBtnPressed,
                        ]}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="Log out"
                    >
                        <Feather
                            name="log-out"
                            size={20}
                            color={COLORS.textDark}
                        />
                    </Pressable>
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
                    {/* Profile card */}
                    <View style={styles.profileCard}>
                        <LinearGradient
                            colors={[COLORS.primary, COLORS.cyan]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.avatarRing}
                        >
                            <View style={styles.avatar}>
                                <Feather
                                    name="user"
                                    size={26}
                                    color={COLORS.textMuted}
                                />
                            </View>
                            <View style={styles.onlineDot} />
                        </LinearGradient>

                        <View style={styles.profileText}>
                            <Text style={styles.profileGreeting}>
                                Welcome
                            </Text>
                            <Text style={styles.profileName} numberOfLines={1}>
                                {displayName}
                            </Text>
                            <View style={styles.profileMetaRow}>
                                <View style={styles.proPill}>
                                    <Feather
                                        name="shield"
                                        size={11}
                                        color="#FFFFFF"
                                    />
                                    <Text style={styles.proPillText}>
                                        Caretaker
                                    </Text>
                                </View>
                                <Text
                                    style={styles.profileMeta}
                                    numberOfLines={1}
                                >
                                    {subtitleLine}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {loading && !overview && (
                        <View style={styles.loadingRow}>
                            <ActivityIndicator color={COLORS.primary} />
                            <Text style={styles.loadingText}>
                                Loading dashboard...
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

                    {/* Stats card */}
                    <View style={styles.statsCard}>
                        {stats.map((s, i) => {
                            const isRight = i % 2 === 1
                            const isBottom = i >= 2
                            return (
                                <View
                                    key={s.key}
                                    style={[
                                        styles.statCell,
                                        { backgroundColor: s.cellTint },
                                        !isRight && styles.statCellBorderRight,
                                        !isBottom && styles.statCellBorderBottom,
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.statIcon,
                                            {
                                                backgroundColor: s.iconBg,
                                                shadowColor: s.iconBg,
                                            },
                                        ]}
                                    >
                                        {s.icon}
                                    </View>
                                    <Text style={styles.statValue}>
                                        {s.value}
                                    </Text>
                                    <Text style={styles.statLabel}>
                                        {s.label}
                                    </Text>
                                </View>
                            )
                        })}
                    </View>

                    {/* Quick Actions */}
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Quick Actions</Text>
                        <View style={styles.sectionAccentLine} />
                    </View>
                    <View style={styles.actionsGrid}>
                        {ACTIONS.map((a) => (
                            <Pressable
                                key={a.key}
                                onPress={() => handleActionPress(a.key)}
                                style={({ pressed }) => [
                                    styles.actionCard,
                                    pressed && styles.actionPressed,
                                ]}
                                android_ripple={{ color: 'rgba(0,0,0,0.05)' }}
                            >
                                <View
                                    style={[
                                        styles.actionAccentBar,
                                        { backgroundColor: a.accent },
                                    ]}
                                />
                                <View
                                    style={[
                                        styles.actionIconWrap,
                                        { backgroundColor: a.bg },
                                    ]}
                                >
                                    {a.icon}
                                </View>
                                <Text style={styles.actionLabel}>
                                    {a.label}
                                </Text>
                                <View
                                    style={[
                                        styles.actionChevron,
                                        { backgroundColor: a.bg },
                                    ]}
                                >
                                    <Feather
                                        name="arrow-up-right"
                                        size={14}
                                        color={a.accent}
                                    />
                                </View>
                            </Pressable>
                        ))}
                    </View>

                    {/* Recent Sessions */}
                    <View style={styles.sessionsCard}>
                        <View style={styles.sessionsHeader}>
                            <View>
                                <Text style={styles.sessionsTitle}>
                                    Recent Sessions
                                </Text>
                                <Text style={styles.sessionsSubtitle}>
                                    Your latest activity
                                </Text>
                            </View>
                            <Pressable hitSlop={6} style={styles.viewAllPill}>
                                <Text style={styles.viewAll}>View all</Text>
                                <Feather
                                    name="chevron-right"
                                    size={14}
                                    color={COLORS.cyan}
                                />
                            </Pressable>
                        </View>

                        {recentSessions.length === 0 ? (
                            <View style={styles.emptyRow}>
                                <Feather
                                    name="inbox"
                                    size={18}
                                    color={COLORS.textSubtle}
                                />
                                <Text style={styles.emptyText}>
                                    No sessions yet
                                </Text>
                            </View>
                        ) : (
                            recentSessions.map((s, idx) => (
                                <Pressable
                                    key={s.id}
                                    style={({ pressed }) => [
                                        styles.sessionRow,
                                        idx > 0 && styles.sessionRowDivider,
                                        pressed && styles.sessionRowPressed,
                                    ]}
                                    android_ripple={{
                                        color: 'rgba(0,0,0,0.04)',
                                    }}
                                >
                                    <LinearGradient
                                        colors={s.gradient}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.sessionAvatar}
                                    >
                                        <Text style={styles.sessionAvatarText}>
                                            {initialsOf(s.name)}
                                        </Text>
                                    </LinearGradient>

                                    <View style={{ flex: 1, marginLeft: 12 }}>
                                        <Text style={styles.sessionName}>
                                            {s.name}
                                        </Text>
                                        <View style={styles.sessionModePill}>
                                            <View style={styles.sessionModeDot} />
                                            <Text style={styles.sessionMode}>
                                                {s.mode}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.sessionRightCol}>
                                        <View style={styles.sessionTime}>
                                            <Feather
                                                name="clock"
                                                size={13}
                                                color={COLORS.textMuted}
                                            />
                                            <Text style={styles.sessionTimeText}>
                                                {s.minutes} min
                                            </Text>
                                        </View>
                                        <Feather
                                            name="chevron-right"
                                            size={18}
                                            color={COLORS.textSubtle}
                                        />
                                    </View>
                                </Pressable>
                            ))
                        )}
                    </View>
                </ScrollView>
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

    // Decorative blobs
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

    // Header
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
    iconBtnPressed: {
        transform: [{ scale: 0.95 }],
    },
    headerCenter: {
        flex: 1,
        alignItems: 'center',
    },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 22,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    headerSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: COLORS.textMuted,
        marginTop: -1,
    },

    // Scroll
    scroll: {
        paddingHorizontal: 18,
        paddingBottom: 32,
    },

    // Profile card
    profileCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.card,
        borderRadius: 22,
        padding: 14,
        marginTop: 12,
        marginBottom: 18,
        shadowColor: '#1A2238',
        shadowOpacity: 0.08,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    avatarRing: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: COLORS.avatarBg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 3,
        borderColor: '#FFFFFF',
    },
    onlineDot: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: COLORS.online,
        borderWidth: 2.5,
        borderColor: '#FFFFFF',
    },
    profileText: {
        flex: 1,
        marginLeft: 14,
    },
    profileGreeting: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textSubtle,
        letterSpacing: 0.6,
    },
    profileName: {
        fontFamily: 'Poppins-Bold',
        fontSize: 22,
        color: COLORS.textDark,
        marginTop: 1,
    },
    profileMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
        gap: 8,
    },
    proPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.primary,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        gap: 4,
    },
    proPillText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: '#FFFFFF',
        letterSpacing: 0.3,
    },
    profileMeta: {
        flex: 1,
        flexShrink: 1,
        minWidth: 0,
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textMuted,
    },

    // Stats card
    statsCard: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        flexDirection: 'row',
        flexWrap: 'wrap',
        overflow: 'hidden',
        shadowColor: '#1A2238',
        shadowOpacity: 0.07,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    statCell: {
        width: '50%',
        paddingVertical: 18,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    statCellBorderRight: {
        borderRightWidth: 1,
        borderRightColor: COLORS.divider,
    },
    statCellBorderBottom: {
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    statIcon: {
        width: 50,
        height: 50,
        borderRadius: 25,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
        shadowOpacity: 0.35,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
        elevation: 5,
    },
    statValue: {
        fontFamily: 'Poppins-Bold',
        fontSize: 30,
        color: COLORS.textDark,
        lineHeight: 36,
        letterSpacing: -0.3,
    },
    statLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.textMuted,
        marginTop: 2,
        textAlign: 'center',
    },

    // Section header
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 22,
        marginBottom: 12,
        gap: 10,
    },
    sectionTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    sectionAccentLine: {
        flex: 1,
        height: 2,
        borderRadius: 2,
        backgroundColor: 'rgba(26,34,72,0.06)',
    },

    // Actions
    actionsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        rowGap: 14,
    },
    actionCard: {
        width: '48%',
        backgroundColor: COLORS.card,
        borderRadius: 20,
        paddingVertical: 22,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 138,
        shadowColor: '#1A2238',
        shadowOpacity: 0.07,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 3,
        overflow: 'hidden',
    },
    actionPressed: {
        transform: [{ scale: 0.98 }],
    },
    actionAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        opacity: 0.85,
    },
    actionIconWrap: {
        width: 54,
        height: 54,
        borderRadius: 27,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    actionLabel: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16.5,
        color: COLORS.textDark,
        textAlign: 'center',
        lineHeight: 21,
    },
    actionChevron: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Recent Sessions
    sessionsCard: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        paddingHorizontal: 18,
        paddingTop: 18,
        paddingBottom: 8,
        marginTop: 22,
        shadowColor: '#1A2238',
        shadowOpacity: 0.07,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    sessionsHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    sessionsTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 19,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    sessionsSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textMuted,
        marginTop: 2,
    },
    viewAllPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(26,167,201,0.14)',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        gap: 2,
    },
    viewAll: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.cyan,
    },
    sessionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
    },
    sessionRowDivider: {
        borderTopWidth: 1,
        borderTopColor: COLORS.divider,
    },
    sessionRowPressed: {
        opacity: 0.7,
    },
    sessionAvatar: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sessionAvatarText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: '#FFFFFF',
        letterSpacing: 0.3,
    },
    sessionName: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.textDark,
    },
    sessionModePill: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 5,
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(26,167,201,0.14)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        gap: 6,
    },
    sessionModeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: COLORS.cyan,
    },
    sessionMode: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12.5,
        color: COLORS.cyan,
    },
    sessionRightCol: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    sessionTime: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    sessionTimeText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.textMuted,
    },

    // Status / async UI
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 12,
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
    emptyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 18,
    },
    emptyText: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: COLORS.textSubtle,
    },
})

export default Dashboard
