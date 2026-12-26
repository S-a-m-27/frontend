import React, { useCallback, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    StatusBar,
    ActivityIndicator,
    Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { useFocusEffect } from '@react-navigation/native'

import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#E8F4FC',
    bgBottom: '#F5FAFF',
    text: '#0F172A',
    muted: '#475569',
    card: '#FFFFFF',
    primary: '#8E1CCF',
    primarySoft: '#F3E8FB',
    cyan: '#1AA7C9',
    border: '#E2E8F0',
    lock: '#94A3B8',
    success: '#16A34A',
}

const REQUIRED_SESSIONS = 3

function progressQuery(patientId, passcode, qrToken) {
    const q = [`patient_id=${patientId}`]
    if (qrToken) q.push(`qr_token=${encodeURIComponent(qrToken)}`)
    else if (passcode) q.push(`passcode=${encodeURIComponent(passcode)}`)
    return q.join('&')
}

function PatientHome({ navigation, route }) {
    const patientName = route.params?.patientName || 'Friend'
    const patientId = route.params?.patientId
    const passcode = route.params?.passcode || ''
    const qrToken = route.params?.qrToken || ''

    const [sessions, setSessions] = useState(
        Number(route.params?.trainingSessions) || 0,
    )
    const [loading, setLoading] = useState(false)

    const loadProgress = useCallback(async () => {
        if (!patientId || (!passcode && !qrToken)) return
        setLoading(true)
        try {
            const qs = progressQuery(patientId, passcode, qrToken)
            const res = await fetch(
                `${API_BASE}/memory/patient/training-progress?${qs}`,
            )
            const data = await res.json()
            if (res.ok && data) {
                const n = Number(
                    data.training_sessions_completed ??
                    data.trainingSessionsCompleted ??
                    0,
                )
                setSessions(
                    Math.min(REQUIRED_SESSIONS, Number.isFinite(n) ? n : 0),
                )
            }
        } catch {
            /* keep last */
        } finally {
            setLoading(false)
        }
    }, [patientId, passcode, qrToken])

    useFocusEffect(
        useCallback(() => {
            loadProgress()
        }, [loadProgress]),
    )

    const quizUnlocked = sessions >= REQUIRED_SESSIONS

    const openTraining = () => {
        navigation.navigate('PatientTrainingSession', {
            patientId,
            patientName,
            passcode,
            qrToken,
        })
    }

    const openQuiz = () => {
        if (!quizUnlocked) return
        navigation.navigate('PatientQuizMode', {
            patientId,
            patientName,
            passcode,
            qrToken,
        })
    }

    const openStrugglePractice = () => {
        if (!quizUnlocked) return
        navigation.navigate('PatientStruggleTraining', {
            patientId,
            patientName,
            passcode,
            qrToken,
        })
    }

    return (
        <View style={styles.root}>
            <StatusBar barStyle="dark-content" />
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />
            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.topBar}>
                    <View style={styles.topBarSpacer} />
                    <Pressable
                        onPress={() => navigation.replace('LoginScreen')}
                        style={({ pressed }) => [
                            styles.topBarBtn,
                            pressed && { opacity: 0.85 },
                        ]}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Log out"
                    >
                        <Feather name="log-out" size={22} color={COLORS.text} />
                    </Pressable>
                </View>
                <View style={styles.hero}>
                    <LinearGradient
                        colors={['rgba(142,28,207,0.12)', 'rgba(26,167,201,0.1)']}
                        style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.heroIcon}>
                        <MaterialIcon name="home-heart" size={36} color={COLORS.primary} />
                    </View>
                    <Text style={styles.welcome}>Welcome back,</Text>
                    <Text style={styles.name}>{patientName}</Text>
                    <Text style={styles.tagline}>
                        Take your time. Training helps your mind stay warm; quiz is
                        optional after three short sessions.
                    </Text>
                </View>

                <View style={styles.progressCard}>
                    <Text style={styles.progressLabel}>Training progress</Text>
                    <View style={styles.dotsRow}>
                        {[0, 1, 2].map((i) => (
                            <View
                                key={i}
                                style={[
                                    styles.sessionDot,
                                    i < sessions && styles.sessionDotOn,
                                ]}
                            >
                                {i < sessions ? (
                                    <MaterialIcon
                                        name="check"
                                        size={18}
                                        color="#FFFFFF"
                                    />
                                ) : (
                                    <Text style={styles.sessionNum}>{i + 1}</Text>
                                )}
                            </View>
                        ))}
                    </View>
                    <Text style={styles.progressSub}>
                        {sessions} of {REQUIRED_SESSIONS} gentle sessions done
                        {quizUnlocked ? ' · Quiz unlocked' : ''}
                    </Text>
                    {loading ? (
                        <ActivityIndicator
                            style={{ marginTop: 8 }}
                            color={COLORS.primary}
                        />
                    ) : null}
                </View>

                <Pressable
                    onPress={openTraining}
                    style={({ pressed }) => [
                        styles.modeCard,
                        styles.modeCardTrain,
                        pressed && { opacity: 0.95 },
                    ]}
                >
                    <LinearGradient
                        colors={[COLORS.primary, COLORS.cyan]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.modeIconRing}
                    >
                        <MaterialIcon name="school-outline" size={28} color="#FFFFFF" />
                    </LinearGradient>
                    <View style={styles.modeTextCol}>
                        <Text style={styles.modeTitle}>Training mode</Text>
                        <Text style={styles.modeBody}>
                            Look at familiar photos and tap stars — it helps your
                            care team and unlocks quiz mode.
                        </Text>
                    </View>
                    <Feather name="chevron-right" size={22} color={COLORS.cyan} />
                </Pressable>

                <Pressable
                    onPress={openQuiz}
                    disabled={!quizUnlocked}
                    style={({ pressed }) => [
                        styles.modeCard,
                        !quizUnlocked && styles.modeCardLocked,
                        pressed && quizUnlocked && { opacity: 0.95 },
                    ]}
                >
                    <View
                        style={[
                            styles.modeIconRing,
                            !quizUnlocked && styles.modeIconMuted,
                        ]}
                    >
                        <MaterialIcon
                            name={quizUnlocked ? 'puzzle-check' : 'lock-outline'}
                            size={26}
                            color={quizUnlocked ? COLORS.primary : COLORS.lock}
                        />
                    </View>
                    <View style={styles.modeTextCol}>
                        <Text
                            style={[
                                styles.modeTitle,
                                !quizUnlocked && { color: COLORS.muted },
                            ]}
                        >
                            Quiz mode
                        </Text>
                        <Text style={styles.modeBody}>
                            {quizUnlocked
                                ? 'Name the memory from the picture — gentle and unrushed.'
                                : `Complete ${REQUIRED_SESSIONS} training sessions above to unlock.`}
                        </Text>
                    </View>
                    {quizUnlocked ? (
                        <Feather name="chevron-right" size={22} color={COLORS.cyan} />
                    ) : (
                        <MaterialIcon name="lock" size={20} color={COLORS.lock} />
                    )}
                </Pressable>

                <Pressable
                    onPress={openStrugglePractice}
                    disabled={!quizUnlocked}
                    style={({ pressed }) => [
                        styles.modeCard,
                        !quizUnlocked && styles.modeCardLocked,
                        pressed && quizUnlocked && { opacity: 0.95 },
                    ]}
                >
                    <View
                        style={[
                            styles.modeIconRing,
                            !quizUnlocked && styles.modeIconMuted,
                        ]}
                    >
                        <MaterialIcon
                            name={
                                quizUnlocked
                                    ? 'head-lightbulb-outline'
                                    : 'lock-outline'
                            }
                            size={26}
                            color={quizUnlocked ? '#C2410C' : COLORS.lock}
                        />
                    </View>
                    <View style={styles.modeTextCol}>
                        <Text
                            style={[
                                styles.modeTitle,
                                !quizUnlocked && { color: COLORS.muted },
                            ]}
                        >
                            Extra practice
                        </Text>
                        <Text style={styles.modeBody}>
                            {quizUnlocked
                                ? 'Read through photos you often mix up in quiz, with their stories.'
                                : `Complete ${REQUIRED_SESSIONS} training sessions to unlock.`}
                        </Text>
                    </View>
                    {quizUnlocked ? (
                        <Feather name="chevron-right" size={22} color={COLORS.cyan} />
                    ) : (
                        <MaterialIcon name="lock" size={20} color={COLORS.lock} />
                    )}
                </Pressable>

                <Pressable
                    onPress={() =>
                        navigation.navigate('PatientLibraryBrowse', {
                            patientId,
                            patientName,
                            passcode,
                            qrToken,
                        })
                    }
                    style={({ pressed }) => [
                        styles.linkRow,
                        pressed && { opacity: 0.88 },
                    ]}
                >
                    <Feather name="layers" size={20} color={COLORS.primary} />
                    <Text style={styles.linkText}>Browse memory library</Text>
                    <Feather name="chevron-right" size={18} color={COLORS.muted} />
                </Pressable>

                <View style={{ height: 24 }} />
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 22, paddingTop: 4 },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
        minHeight: 44,
    },
    topBarSpacer: { flex: 1 },
    topBarBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    hero: {
        borderRadius: 24,
        paddingVertical: 22,
        paddingHorizontal: 18,
        marginBottom: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.card,
    },
    heroIcon: { alignItems: 'center', marginBottom: 10 },
    welcome: {
        fontFamily: 'Poppins-Medium',
        fontSize: 16,
        color: COLORS.muted,
        textAlign: 'center',
    },
    name: {
        fontFamily: 'Poppins-Bold',
        fontSize: 28,
        color: COLORS.text,
        textAlign: 'center',
        marginBottom: 8,
    },
    tagline: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        lineHeight: 21,
        color: COLORS.muted,
        textAlign: 'center',
    },
    progressCard: {
        backgroundColor: COLORS.card,
        borderRadius: 18,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    progressLabel: {
        fontFamily: 'Poppins-Bold',
        fontSize: 13,
        color: COLORS.text,
        marginBottom: 12,
        textAlign: 'center',
    },
    dotsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 14,
        marginBottom: 10,
    },
    sessionDot: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.primarySoft,
    },
    sessionDotOn: {
        borderColor: COLORS.success,
        backgroundColor: COLORS.success,
    },
    sessionNum: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.muted,
    },
    progressSub: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.muted,
        textAlign: 'center',
    },
    modeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: COLORS.card,
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        ...Platform.select({
            ios: {
                shadowColor: '#0F172A',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.08,
                shadowRadius: 12,
            },
            android: { elevation: 3 },
        }),
    },
    modeCardTrain: {},
    modeCardLocked: {
        opacity: 0.72,
        backgroundColor: '#F8FAFC',
    },
    modeIconRing: {
        width: 54,
        height: 54,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.primarySoft,
    },
    modeIconMuted: {
        backgroundColor: '#E2E8F0',
    },
    modeTextCol: { flex: 1, minWidth: 0 },
    modeTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.text,
        marginBottom: 4,
    },
    modeBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        lineHeight: 19,
        color: COLORS.muted,
    },
    linkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 14,
        paddingHorizontal: 4,
        marginTop: 4,
    },
    linkText: {
        flex: 1,
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        color: COLORS.primary,
    },
})

export default PatientHome
