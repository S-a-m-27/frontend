import React, { useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    StatusBar,
    ScrollView,
    ActivityIndicator,
    Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'

import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#E8F4FC',
    bgBottom: '#F5FAFF',
    text: '#0F172A',
    muted: '#475569',
    card: '#FFFFFF',
    primary: '#8E1CCF',
    cyan: '#1AA7C9',
    border: '#E2E8F0',
    soft: '#F8FAFC',
}

const STEPS = [
    {
        title: 'A calm moment',
        body: 'There is no timer. Take a breath. When you are ready, tap the choice that feels right for you right now.',
        options: [
            { key: 'a', label: 'I feel calm enough to continue' },
            { key: 'b', label: 'I need a little more time — that is OK too' },
        ],
    },
    {
        title: 'Your pace',
        body: 'Short sessions are best. You can always pause and come back later.',
        options: [
            { key: 'a', label: 'I would like to go slowly today' },
            { key: 'b', label: 'I am ready for a gentle activity' },
        ],
    },
    {
        title: 'Almost there',
        body: 'Next you will see your home screen with training and quiz modes. Your caretaker has chosen photos to help you remember kindly.',
        options: [{ key: 'ok', label: 'Continue to my home screen' }],
    },
]

function PatientIntroQuiz({ navigation, route }) {
    const patientId = route.params?.patientId
    const patientName = route.params?.patientName || 'Friend'
    const passcode = route.params?.passcode || ''
    const qrToken = route.params?.qrToken || ''

    const [step, setStep] = useState(0)
    const [busy, setBusy] = useState(false)

    const goDashboard = () => {
        navigation.replace('PatientHome', {
            patientId,
            patientName,
            passcode,
            qrToken,
            trainingSessions: route.params?.trainingSessions ?? 0,
        })
    }

    const finishIntro = async () => {
        if (!patientId || (!passcode && !qrToken)) {
            goDashboard()
            return
        }
        setBusy(true)
        try {
            const body = { patient_id: patientId }
            if (qrToken) body.qr_token = qrToken
            else body.passcode = passcode
            const res = await fetch(
                `${API_BASE}/memory/patient/wellness-intro-complete`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                },
            )
            if (!res.ok) {
                const d = await res.json().catch(() => ({}))
                throw new Error(d?.detail || 'Could not save')
            }
            goDashboard()
        } catch (e) {
            Alert.alert('Note', e?.message || 'Could not reach server — continuing.')
            goDashboard()
        } finally {
            setBusy(false)
        }
    }

    const pick = () => {
        if (step < STEPS.length - 1) {
            setStep(step + 1)
        } else {
            finishIntro()
        }
    }

    const s = STEPS[step]

    return (
        <View style={styles.root}>
            <StatusBar barStyle="dark-content" />
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />
            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.topRow}>
                    <View style={styles.stepDots}>
                        {STEPS.map((_, i) => (
                            <View
                                key={i}
                                style={[
                                    styles.dot,
                                    i === step && styles.dotOn,
                                    i < step && styles.dotDone,
                                ]}
                            />
                        ))}
                    </View>
                </View>

                <ScrollView
                    contentContainerStyle={styles.scroll}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.iconWrap}>
                        <LinearGradient
                            colors={[COLORS.primary, COLORS.cyan]}
                            style={styles.iconGrad}
                        >
                            <MaterialIcon
                                name="head-heart-outline"
                                size={40}
                                color="#FFFFFF"
                            />
                        </LinearGradient>
                    </View>

                    <Text style={styles.hi}>Hello, {patientName}</Text>
                    <Text style={styles.title}>{s.title}</Text>
                    <Text style={styles.body}>{s.body}</Text>

                    <View style={styles.optCol}>
                        {s.options.map((o) => (
                            <Pressable
                                key={o.key}
                                onPress={pick}
                                disabled={busy}
                                style={({ pressed }) => [
                                    styles.optBtn,
                                    pressed && { opacity: 0.92 },
                                    busy && { opacity: 0.5 },
                                ]}
                            >
                                <Text style={styles.optText}>{o.label}</Text>
                                <Feather
                                    name="chevron-right"
                                    size={20}
                                    color={COLORS.cyan}
                                />
                            </Pressable>
                        ))}
                    </View>
                </ScrollView>

                {busy && (
                    <View style={styles.busy}>
                        <ActivityIndicator size="large" color={COLORS.primary} />
                    </View>
                )}
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 22 },
    topRow: { paddingTop: 8, paddingBottom: 12 },
    stepDots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.border,
    },
    dotOn: {
        width: 22,
        backgroundColor: COLORS.primary,
    },
    dotDone: { backgroundColor: COLORS.cyan },
    scroll: { paddingBottom: 40 },
    iconWrap: { alignItems: 'center', marginTop: 12, marginBottom: 20 },
    iconGrad: {
        width: 80,
        height: 80,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hi: {
        fontFamily: 'Poppins-Bold',
        fontSize: 26,
        color: COLORS.text,
        textAlign: 'center',
        marginBottom: 8,
    },
    title: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.text,
        textAlign: 'center',
        marginBottom: 12,
    },
    body: {
        fontFamily: 'Poppins-Medium',
        fontSize: 17,
        lineHeight: 26,
        color: COLORS.muted,
        textAlign: 'center',
        marginBottom: 28,
    },
    optCol: { gap: 12 },
    optBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: COLORS.card,
        borderRadius: 16,
        paddingVertical: 18,
        paddingHorizontal: 18,
        borderWidth: 1.5,
        borderColor: COLORS.border,
    },
    optText: {
        flex: 1,
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        color: COLORS.text,
        paddingRight: 8,
    },
    busy: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(255,255,255,0.35)',
        justifyContent: 'center',
        alignItems: 'center',
    },
})

export default PatientIntroQuiz
