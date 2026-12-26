import React, { useCallback, useMemo, useRef, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    Image,
    ActivityIndicator,
    FlatList,
    Dimensions,
    Alert,
    StatusBar,
    ScrollView,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'

import { API_BASE } from '../config/api'

const { width: WIN_W } = Dimensions.get('window')
const SLIDE_W = WIN_W

const COLORS = {
    bgTop: '#E8F4FC',
    bgBottom: '#F5FAFF',
    text: '#0F172A',
    muted: '#475569',
    card: '#FFFFFF',
    primary: '#8E1CCF',
    cyan: '#1AA7C9',
    success: '#15803D',
    border: '#E2E8F0',
}

const imageUri = (path) => {
    if (!path) return null
    if (String(path).startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
}

function quizCorrectAnswerLabel(questionItem) {
    if (!questionItem) return ''
    const v =
        questionItem.quiz_answer ??
        questionItem.name ??
        questionItem.title
    return String(v ?? '').trim()
}

function PatientMemoryTraining({ navigation, route }) {
    const patientId = route.params?.patientId
    const patientName = route.params?.patientName || 'Friend'
    const qrToken = route.params?.qrToken || ''
    const passcode = route.params?.passcode || ''

    const [phase, setPhase] = useState('intro')
    const [gallery, setGallery] = useState([])
    const [loading, setLoading] = useState(false)
    const [browseIndex, setBrowseIndex] = useState(0)

    const [quizQ, setQuizQ] = useState(null)
    const [excludedIds, setExcludedIds] = useState([])
    const [correctCount, setCorrectCount] = useState(0)
    const correctRef = useRef(0)
    const [quizLoading, setQuizLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [requiredCorrect, setRequiredCorrect] = useState(3)

    const trainingAuthQuery = useMemo(() => {
        if (qrToken) return `qr_token=${encodeURIComponent(qrToken)}`
        if (passcode) return `passcode=${encodeURIComponent(passcode)}`
        return ''
    }, [qrToken, passcode])

    const loadGallery = useCallback(async () => {
        if (!patientId) return
        setLoading(true)
        try {
            const res = await fetch(
                `${API_BASE}/memory/patient-training-gallery/${patientId}`,
            )
            const data = await res.json()
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not load memories')
            }
            setGallery(Array.isArray(data) ? data : [])
        } catch (e) {
            Alert.alert('Loading', e?.message || 'Try again later')
        } finally {
            setLoading(false)
        }
    }, [patientId])

    const authQuizQuery = (pc, qt) => {
        if (qt) return `&qr_token=${encodeURIComponent(qt)}`
        if (pc) return `&passcode=${encodeURIComponent(pc)}`
        return ''
    }

    const fetchQuiz = useCallback(
        async (excludeList) => {
            if (!patientId) return
            setQuizLoading(true)
            try {
                const q = excludeList.join(',')
                const auth = authQuizQuery(passcode, qrToken)
                const res = await fetch(
                    `${API_BASE}/memory/quiz/${patientId}?exclude_ids=${encodeURIComponent(q)}${auth}`,
                )
                const data = await res.json()
                if (data.status === 'finished') {
                    if (typeof data.required_correct_total === 'number') {
                        setRequiredCorrect(data.required_correct_total)
                    }
                    setQuizQ({
                        status: 'finished',
                        question_item: null,
                        shuffled_options: [],
                        quiz_format: data.quiz_format,
                        required_correct_total: data.required_correct_total,
                    })
                } else if (!res.ok) {
                    throw new Error(data?.detail || 'Quiz unavailable')
                } else {
                    const req =
                        typeof data.required_correct_total === 'number'
                            ? data.required_correct_total
                            : 3
                    setRequiredCorrect(req)
                    setQuizQ(data)
                }
            } catch (e) {
                Alert.alert('Quiz', e?.message || 'Could not load question')
                setQuizQ(null)
            } finally {
                setQuizLoading(false)
            }
        },
        [patientId, passcode, qrToken],
    )

    const startBrowse = () => {
        setPhase('browse')
        loadGallery()
    }

    const startQuiz = () => {
        setPhase('quiz')
        setExcludedIds([])
        setCorrectCount(0)
        correctRef.current = 0
        setRequiredCorrect(3)
        fetchQuiz([])
    }

    const pickAnswer = async (option) => {
        if (!quizQ?.question_item || quizLoading) return
        const correct = quizCorrectAnswerLabel(quizQ.question_item)
        if (option !== correct) {
            Alert.alert(
                'Almost',
                'That was not quite right. Take your time and try another choice.',
            )
            return
        }
        if (quizQ.requires_face_verify) {
            const auth = authQuizQuery(passcode, qrToken)
            const qs = auth ? `?${auth}` : ''
            setQuizLoading(true)
            try {
                const res = await fetch(
                    `${API_BASE}/memory/quiz/${patientId}/verify-personal-face${qs}`,
                    {
                        method: 'POST',
                        headers: {
                            Accept: 'application/json',
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            memory_item_id: quizQ.question_item.id,
                            selected_label: option,
                        }),
                    },
                )
                const data = await res.json().catch(() => ({}))
                if (!data?.ok) {
                    Alert.alert(
                        'Face check',
                        data?.detail ||
                            'The photo did not match that answer closely enough. Try another choice.',
                    )
                    return
                }
            } catch (e) {
                Alert.alert('Network', e?.message || 'Could not verify. Try again.')
                return
            } finally {
                setQuizLoading(false)
            }
        }
        const id = quizQ.question_item.id
        const nextEx = [...excludedIds, id]
        setExcludedIds(nextEx)
        const nextC = correctRef.current + 1
        correctRef.current = nextC
        setCorrectCount(nextC)
        await fetchQuiz(nextEx)
    }

    const confirmFlagMemory = (memory, { duringQuiz = false } = {}) => {
        if (!trainingAuthQuery) {
            Alert.alert('Session', 'Please sign in again to flag a memory.')
            return
        }
        const title = (
            memory.library_type === 'personal'
                ? memory.related_person_name || memory.title
                : memory.title || 'This memory'
        ).trim()
        const msg =
            'This does not delete the photo. It tells your care team this image felt difficult or triggering for you (for example PTSD-related distress). They will see this picture so they can support you safely. It stays hidden from your training and games until they clear the flag.'
        Alert.alert('Flag this memory for your care team?', `${title}\n\n${msg}`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Flag (keep me safe)',
                style: 'destructive',
                onPress: async () => {
                    try {
                        const res = await fetch(
                            `${API_BASE}/memory/patient-training-memory/${patientId}/${memory.id}/flag?${trainingAuthQuery}`,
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
                            throw new Error(data?.detail || 'Could not send flag')
                        }
                        Alert.alert(
                            'Thank you',
                            'Your care team can see this flag and the image. It will stay out of your training until they decide next steps with you. You did the right thing by speaking up.',
                        )
                        if (duringQuiz) {
                            await fetchQuiz(excludedIds)
                        } else {
                            setGallery((prev) => {
                                const next = prev.filter((m) => m.id !== memory.id)
                                setBrowseIndex((ix) =>
                                    Math.min(ix, Math.max(0, next.length - 1)),
                                )
                                return next
                            })
                        }
                    } catch (e) {
                        Alert.alert('Could not flag', e?.message || 'Try again')
                    }
                },
            },
        ])
    }

    const finishTraining = async () => {
        if (correctRef.current < requiredCorrect) {
            Alert.alert(
                'A few more questions',
                `Please answer at least ${requiredCorrect} questions correctly. You have ${correctRef.current} so far.`,
            )
            return
        }
        if (!qrToken && !passcode) {
            Alert.alert('Session', 'Please sign in again from the login screen.')
            return
        }
        setSaving(true)
        try {
            const body = { patient_id: patientId }
            if (qrToken) body.qr_token = qrToken
            if (passcode) body.passcode = passcode
            const res = await fetch(`${API_BASE}/memory/patient-training-complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            })
            const data = await res.json()
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not save progress')
            }
            navigation.replace('PatientHome', {
                patientId,
                patientName,
                qrToken: route.params?.qrToken || '',
                passcode: route.params?.passcode || '',
            })
        } catch (e) {
            Alert.alert('Save failed', e?.message || 'Try again')
        } finally {
            setSaving(false)
        }
    }

    const intro = (
        <View style={styles.centerBlock}>
            <Text style={styles.welcomeHi}>Hello, {patientName}</Text>
            <Text style={styles.welcomeBody}>
                We will look through familiar library pictures and your personal
                memories, then play a short naming game. There is no rush. If any
                image feels upsetting or triggering for you — including PTSD-related
                distress — you can flag it; nothing is deleted, and your care team
                can help.
            </Text>
            <Pressable
                onPress={startBrowse}
                style={({ pressed }) => [styles.bigCta, pressed && { opacity: 0.9 }]}
            >
                <LinearGradient
                    colors={[COLORS.primary, COLORS.cyan]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.bigCtaInner}
                >
                    <Text style={styles.bigCtaText}>Begin</Text>
                    <Feather name="arrow-right" size={22} color="#FFFFFF" />
                </LinearGradient>
            </Pressable>
        </View>
    )

    const browse = (
        <View style={{ flex: 1 }}>
            <Text style={styles.phaseTitle}>Look through these memories</Text>
            {loading ? (
                <ActivityIndicator size="large" color={COLORS.primary} />
            ) : gallery.length === 0 ? (
                <Text style={styles.welcomeBody}>
                    No pictures are available yet. Your caretaker can add personal
                    memories for you. Library images will appear when the server
                    is set up.
                </Text>
            ) : (
                <>
                    <FlatList
                        horizontal
                        pagingEnabled
                        data={gallery}
                        keyExtractor={(item) => String(item.id)}
                        showsHorizontalScrollIndicator={false}
                        onMomentumScrollEnd={(ev) => {
                            const i = Math.round(
                                ev.nativeEvent.contentOffset.x / SLIDE_W,
                            )
                            setBrowseIndex(
                                Math.min(Math.max(i, 0), gallery.length - 1),
                            )
                        }}
                        renderItem={({ item }) => {
                            const uri = imageUri(item.file_path)
                            return (
                                <View style={[styles.slide, { width: SLIDE_W }]}>
                                    {uri ? (
                                        <Image
                                            source={{ uri }}
                                            style={styles.slideImg}
                                            resizeMode="cover"
                                        />
                                    ) : (
                                        <View style={[styles.slideImg, styles.slidePh]} />
                                    )}
                                    <Text style={styles.slideTitle}>{item.title}</Text>
                                    {item.location ? (
                                        <Text style={styles.slideLoc}>{item.location}</Text>
                                    ) : null}
                                    {item.description ? (
                                        <Text style={styles.slideDesc} numberOfLines={6}>
                                            {item.description}
                                        </Text>
                                    ) : null}
                                    <Text style={styles.slideTag}>
                                        {item.library_type === 'generic'
                                            ? 'Library memory'
                                            : 'Your memory'}
                                    </Text>
                                    <Pressable
                                        onPress={() => confirmFlagMemory(item)}
                                        style={({ pressed }) => [
                                            styles.flagMemBtn,
                                            pressed && { opacity: 0.85 },
                                        ]}
                                    >
                                        <Feather name="flag" size={18} color="#B45309" />
                                        <Text style={styles.flagMemTxt}>
                                            Flag if upsetting or triggering
                                        </Text>
                                    </Pressable>
                                </View>
                            )
                        }}
                    />
                    <Text style={styles.counter}>
                        {browseIndex + 1} / {gallery.length}
                    </Text>
                    <Pressable
                        onPress={startQuiz}
                        style={({ pressed }) => [styles.bigCta, pressed && { opacity: 0.9 }]}
                    >
                        <LinearGradient
                            colors={[COLORS.primary, COLORS.cyan]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.bigCtaInner}
                        >
                            <Text style={styles.bigCtaText}>Continue to short quiz</Text>
                        </LinearGradient>
                    </Pressable>
                </>
            )}
        </View>
    )

    const quiz = (
        <ScrollView contentContainerStyle={styles.quizScroll}>
            <Text style={styles.phaseTitle}>What is the name of this memory?</Text>
            <Text style={styles.quizHint}>
                Correct answers: {correctCount} / {requiredCorrect} to finish
            </Text>
            {quizLoading && (
                <ActivityIndicator
                    size="large"
                    color={COLORS.primary}
                    style={{ marginVertical: 24 }}
                />
            )}
            {!quizLoading && quizQ?.question_item && (
                <>
                    {imageUri(quizQ.question_item.file_path) ? (
                        <Image
                            source={{ uri: imageUri(quizQ.question_item.file_path) }}
                            style={styles.quizImg}
                            resizeMode="cover"
                        />
                    ) : null}
                    <Pressable
                        onPress={() => confirmFlagMemory(quizQ.question_item, { duringQuiz: true })}
                        style={({ pressed }) => [
                            styles.flagMemBtn,
                            styles.flagMemBtnQuiz,
                            pressed && { opacity: 0.85 },
                        ]}
                    >
                        <Feather name="flag" size={18} color="#B45309" />
                        <Text style={styles.flagMemTxt}>Flag if this image is hard for you</Text>
                    </Pressable>
                    <View style={styles.options}>
                        {(quizQ.shuffled_options || []).map((opt) => (
                            <Pressable
                                key={opt}
                                disabled={quizLoading}
                                onPress={() => pickAnswer(opt)}
                                style={({ pressed }) => [
                                    styles.optBtn,
                                    pressed && { backgroundColor: '#F3E8FB' },
                                    quizLoading && { opacity: 0.5 },
                                ]}
                            >
                                <Text style={styles.optText}>{opt}</Text>
                            </Pressable>
                        ))}
                    </View>
                </>
            )}
            {!quizLoading && quizQ?.status === 'finished' && correctCount < requiredCorrect && (
                <Text style={styles.welcomeBody}>
                    {quizQ?.quiz_format === 'caretaker_defined' ||
                    (typeof quizQ?.required_correct_total === 'number' &&
                        quizQ.required_correct_total >= 10)
                        ? 'You have finished this quiz round, or try again from the beginning.'
                        : `You have seen all quiz items. You can still finish after reaching ${requiredCorrect} correct answers — try again from the beginning of the quiz if needed.`}
                </Text>
            )}
            {correctCount >= requiredCorrect && (
                <Pressable
                    onPress={finishTraining}
                    disabled={saving}
                    style={({ pressed }) => [styles.bigCta, pressed && { opacity: 0.9 }]}
                >
                    <LinearGradient
                        colors={[COLORS.success, COLORS.cyan]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.bigCtaInner}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.bigCtaText}>Finish & go home</Text>
                        )}
                    </LinearGradient>
                </Pressable>
            )}
        </ScrollView>
    )

    return (
        <View style={styles.root}>
            <StatusBar barStyle="dark-content" />
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />
            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                {phase === 'intro' && intro}
                {phase === 'browse' && browse}
                {phase === 'quiz' && quiz}
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 20 },
    centerBlock: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
    welcomeHi: {
        fontFamily: 'Poppins-Bold',
        fontSize: 28,
        color: COLORS.text,
        marginBottom: 16,
    },
    welcomeBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 18,
        lineHeight: 28,
        color: COLORS.muted,
        marginBottom: 28,
    },
    phaseTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 22,
        color: COLORS.text,
        marginBottom: 12,
        marginTop: 8,
    },
    quizHint: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        color: COLORS.primary,
        marginBottom: 8,
    },
    quizHintLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.cyan,
        textAlign: 'center',
        marginTop: 4,
        letterSpacing: 0.3,
    },
    quizDesc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        color: COLORS.text,
        textAlign: 'center',
        lineHeight: 22,
        marginTop: 6,
        marginBottom: 4,
        paddingHorizontal: 12,
    },
    bigCta: {
        borderRadius: 16,
        overflow: 'hidden',
        marginTop: 12,
        elevation: 3,
    },
    bigCtaInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 18,
        paddingHorizontal: 24,
    },
    bigCtaText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: '#FFFFFF',
    },
    slide: {
        paddingTop: 8,
        alignItems: 'center',
    },
    slideImg: {
        width: SLIDE_W - 48,
        height: 280,
        borderRadius: 20,
        backgroundColor: COLORS.border,
    },
    slidePh: { alignItems: 'center', justifyContent: 'center' },
    slideTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.text,
        marginTop: 14,
        textAlign: 'center',
        paddingHorizontal: 8,
    },
    slideLoc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 17,
        color: COLORS.muted,
        marginTop: 6,
        textAlign: 'center',
    },
    slideDesc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.text,
        marginTop: 10,
        textAlign: 'center',
        lineHeight: 21,
        paddingHorizontal: 12,
        opacity: 0.92,
    },
    slideTag: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.cyan,
        marginTop: 8,
    },
    flagMemBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginTop: 14,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FDE68A',
        backgroundColor: '#FFFBEB',
        alignSelf: 'center',
    },
    flagMemBtnQuiz: {
        marginTop: 16,
        marginBottom: 4,
    },
    flagMemTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 15,
        color: '#B45309',
    },
    counter: {
        textAlign: 'center',
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.text,
        marginVertical: 10,
    },
    quizScroll: { paddingBottom: 40, paddingTop: 8 },
    quizImg: {
        width: SLIDE_W - 48,
        height: 260,
        borderRadius: 20,
        alignSelf: 'center',
        marginBottom: 12,
        backgroundColor: COLORS.border,
    },
    options: { gap: 12, marginTop: 8 },
    optBtn: {
        backgroundColor: COLORS.card,
        borderRadius: 14,
        paddingVertical: 18,
        paddingHorizontal: 16,
        borderWidth: 1.5,
        borderColor: COLORS.border,
    },
    optText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 18,
        color: COLORS.text,
        textAlign: 'center',
    },
})

export default PatientMemoryTraining
