import React, { useCallback, useRef, useState } from 'react'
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
    Button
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

function authQuizQuery(passcode, qrToken) {
    if (qrToken) return `qr_token=${encodeURIComponent(qrToken)}`
    if (passcode) return `passcode=${encodeURIComponent(passcode)}`
    return ''
}

async function postStruggleWrong(patientId, memoryItemId, passcode, qrToken) {
    if (!patientId || !memoryItemId) return
    const auth = authQuizQuery(passcode, qrToken)
    if (!auth) return
    try {
        await fetch(
            `${API_BASE}/memory/quiz/${patientId}/struggle/wrong?${auth}`,
            {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ memory_item_id: memoryItemId }),
            },
        )
    } catch {
        /* non-blocking */
    }
}

/** Server sends `quiz_answer` (person name for personal); fall back for older APIs. */
function quizCorrectAnswerLabel(questionItem) {
    if (!questionItem) return ''
    const v =
        questionItem.quiz_answer ??
        questionItem.name ??
        questionItem.title
    return String(v ?? '').trim()
}

function PatientQuizMode({ navigation, route }) {

    const patientId = route.params?.patientId
    const patientName = route.params?.patientName || 'Friend'
    const passcode = route.params?.passcode || ''
    const qrToken = route.params?.qrToken || ''

    const [quizQ, setQuizQ] = useState(null)
    // which hint is currently revealed: null | 1 | 2 | 3
    const [revealedHint, setRevealedHint] = useState(null)

    const [excludedIds, setExcludedIds] = useState([])
    

    const [correctCount, setCorrectCount] = useState(0)
    const correctRef = useRef(0)
    const [quizLoading, setQuizLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    /** Target correct count from API (10 for caretaker-defined and legacy pool). */
    const [requiredCorrect, setRequiredCorrect] = useState(3)
    const quizFormatRef = useRef('legacy_pool')
    const wrongCountRef = useRef(0)
    /** Wrong attempts for current question (ref = source of truth; avoids stale closure in async verify). */
    const wrongTriesThisQuestionRef = useRef(0)
    const [wrongTriesThisQuestion, setWrongTriesThisQuestion] = useState(0)

    const fetchQuiz = useCallback(
        async (excludeList) => {
            if (!patientId) return
            if (!passcode && !qrToken) {
                Alert.alert('Session', 'Please sign in again.')
                return
            }
            setQuizLoading(true)
            try {
                const q = excludeList.join(',')
                const auth = authQuizQuery(passcode, qrToken)
                const sep = auth ? '&' : ''
                const res = await fetch(
                    `${API_BASE}/memory/quiz/${patientId}?exclude_ids=${encodeURIComponent(
                        q,
                    )}${sep}${auth}`,
                )
                const data = await res.json()
                if (res.status === 403) {
                    throw new Error(
                        data?.detail ||
                        'Quiz unlocks after three training sessions.',
                    )
                }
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
                    if (data.quiz_format) {
                        quizFormatRef.current = data.quiz_format
                    }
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

    React.useEffect(() => {
        setExcludedIds([])
        setCorrectCount(0)
        correctRef.current = 0
        wrongCountRef.current = 0
        wrongTriesThisQuestionRef.current = 0
        setWrongTriesThisQuestion(0)
        setRequiredCorrect(3)
        quizFormatRef.current = 'legacy_pool'
        fetchQuiz([])
    }, [fetchQuiz])

    React.useEffect(() => {
        wrongTriesThisQuestionRef.current = 0
        setWrongTriesThisQuestion(0)
        setRevealedHint(null)
    }, [quizQ?.question_item?.id])

    const advanceToNextQuestion = async (memoryId) => {
        const nextEx = [...excludedIds, memoryId]
        setExcludedIds(nextEx)
        await fetchQuiz(nextEx)
    }

    const pickAnswer = async (option) => {
        if (!quizQ?.question_item || quizLoading) return
        const correct = quizCorrectAnswerLabel(quizQ.question_item)
        if (option !== correct) {
            wrongCountRef.current += 1
            postStruggleWrong(
                patientId,
                quizQ.question_item.id,
                passcode,
                qrToken,
            )
            wrongTriesThisQuestionRef.current += 1
            const tries = wrongTriesThisQuestionRef.current
            setWrongTriesThisQuestion(tries)
            if (tries >= 2) {
                await advanceToNextQuestion(quizQ.question_item.id)
                return
            }
            Alert.alert(
                'Almost',
                'That was not quite right. You have one more try on this photo.',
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
                    wrongCountRef.current += 1
                    postStruggleWrong(
                        patientId,
                        quizQ.question_item.id,
                        passcode,
                        qrToken,
                    )
                    wrongTriesThisQuestionRef.current += 1
                    const tries = wrongTriesThisQuestionRef.current
                    setWrongTriesThisQuestion(tries)
                    if (tries >= 2) {
                        await advanceToNextQuestion(quizQ.question_item.id)
                        return
                    }
                    Alert.alert(
                        'Face check',
                        data?.detail ||
                        'The photo did not match that answer closely enough. One more try on this photo.',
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
        const nextC = correctRef.current + 1
        correctRef.current = nextC
        setCorrectCount(nextC)
        await advanceToNextQuestion(id)
    }

    // const FetchHints = async () => {
    //     try {
    //         const res = await fetch(
    //             `${API_BASE}/memory/quiz/${patientId}/record-attempt${qs}`,
    //             {
    //                 method: 'POST',
    //                 headers: {
    //                     Accept: 'application/json',
    //                     'Content-Type': 'application/json',
    //                 },
    //                 body: JSON.stringify({
    //                     quiz_format: quizFormatRef.current || 'legacy_pool',
    //                     correct_count: correctRef.current,
    //                     wrong_count: wrongCountRef.current,
    //                     target_score: requiredCorrect,
    //                 }),
    //             },
    //         )
    //         const data = await res.json().catch(() => ({}))
    //         if (!res.ok) {
    //             throw new Error(data?.detail || 'Could not save your quiz result')
    //         }
    //         Alert.alert(
    //             'Great work',
    //             'Your score was saved. Complete three gentle training sessions again before the next quiz.',
    //             [
    //                 {
    //                     text: 'OK',
    //                     onPress: () =>
    //                         navigation.replace('PatientHome', {
    //                             patientId,
    //                             patientName,
    //                             passcode,
    //                             qrToken,
    //                         }),
    //                 },
    //             ],
    //         )
    //     } catch (e) {
    //         Alert.alert('Save failed', e?.message || 'Try again')
    //     }



    // }

    const finishQuiz = async () => {
        if (correctRef.current < requiredCorrect) {
            Alert.alert(
                'A few more',
                `Answer at least ${requiredCorrect} correctly. You have ${correctRef.current} so far.`,
            )
            return
        }
        if (!passcode && !qrToken) return
        setSaving(true)
        try {
            const auth = authQuizQuery(passcode, qrToken)
            const qs = auth ? `?${auth}` : ''
            const res = await fetch(
                `${API_BASE}/memory/quiz/${patientId}/record-attempt${qs}`,
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        quiz_format: quizFormatRef.current || 'legacy_pool',
                        correct_count: correctRef.current,
                        wrong_count: wrongCountRef.current,
                        target_score: requiredCorrect,
                    }),
                },
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not save your quiz result')
            }
            Alert.alert(
                'Great work',
                'Your score was saved. Complete three gentle training sessions again before the next quiz.',
                [
                    {
                        text: 'OK',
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
        } catch (e) {
            Alert.alert('Save failed', e?.message || 'Try again')
        } finally {
            setSaving(false)
        }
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
                    <Pressable
                        hitSlop={10}
                        onPress={() =>
                            navigation.replace('PatientHome', {
                                patientId,
                                patientName,
                                passcode,
                                qrToken,
                            })
                        }
                    >
                        <Feather name="arrow-left" size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.topTitle}>Quiz mode</Text>
                    <View style={{ width: 28 }} />


                </View>

                <ScrollView contentContainerStyle={styles.quizScroll}>
                    <Text style={styles.phaseTitle}>What is the name of this memory?</Text>
                    <Text style={styles.quizHint}>
                        Correct answers: {correctCount} / {requiredCorrect} to finish
                    </Text>
                    <Text style={styles.quizHintLabel}>
                        Each photo allows up to two tries; then the quiz moves on.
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
                                    source={{
                                        uri: imageUri(quizQ.question_item.file_path),
                                    }}
                                    style={styles.quizImg}
                                    resizeMode="cover"
                                />
                            ) : null}

                            {/* ---- Hint buttons ---- */}
                            {(quizQ.question_item.hint_1 ||
                                quizQ.question_item.hint_2 ||
                                quizQ.question_item.hint_3) && (
                                <View style={styles.hintRow}>
                                    {[1, 2, 3].map((n) => {
                                        const hintText = quizQ.question_item[`hint_${n}`]
                                        if (!hintText) return null
                                        const isActive = revealedHint === n
                                        return (
                                            <Pressable
                                                key={n}
                                                onPress={() =>
                                                    setRevealedHint(isActive ? null : n)
                                                }
                                                style={({ pressed }) => [
                                                    styles.hintBtn,
                                                    isActive && styles.hintBtnActive,
                                                    pressed && { opacity: 0.8 },
                                                ]}
                                            >
                                                <Feather
                                                    name="eye"
                                                    size={13}
                                                    color={isActive ? '#FFFFFF' : COLORS.primary}
                                                />
                                                <Text
                                                    style={[
                                                        styles.hintBtnText,
                                                        isActive && styles.hintBtnTextActive,
                                                    ]}
                                                >
                                                    Hint {n}
                                                </Text>
                                            </Pressable>
                                        )
                                    })}
                                </View>
                            )}

                            {/* ---- Revealed hint text ---- */}
                            {revealedHint !== null &&
                                quizQ.question_item[`hint_${revealedHint}`] && (
                                    <View style={styles.hintBox}>
                                        <Feather
                                            name="info"
                                            size={15}
                                            color={COLORS.primary}
                                            style={{ marginRight: 6 }}
                                        />
                                        <Text style={styles.hintBoxText}>
                                            {quizQ.question_item[`hint_${revealedHint}`]}
                                        </Text>
                                    </View>
                                )}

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
                    {!quizLoading &&
                        quizQ?.status === 'finished' &&
                        correctCount < requiredCorrect && (
                            <Text style={styles.welcomeBody}>
                                {quizQ?.quiz_format === 'caretaker_defined' ||
                                    (typeof quizQ?.required_correct_total === 'number' &&
                                        quizQ.required_correct_total >= 10)
                                    ? 'You have finished this quiz round, or try again from the home screen.'
                                    : `You have seen all quiz items for now. You can finish after ${requiredCorrect} correct answers — try again from the start if you like.`}
                            </Text>
                        )}
                    {correctCount >= requiredCorrect && (
                        <Pressable
                            onPress={finishQuiz}
                            disabled={saving}
                            style={({ pressed }) => [
                                styles.bigCta,
                                pressed && { opacity: 0.9 },
                            ]}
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
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 20 },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
        marginBottom: 4,
    },
    topTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.text,
    },
    quizScroll: { paddingBottom: 40, paddingTop: 8 },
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
    quizImg: {
        width: SLIDE_W - 48,
        height: 260,
        borderRadius: 20,
        alignSelf: 'center',
        marginBottom: 12,
        backgroundColor: COLORS.border,
    },
    slideLoc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 17,
        color: COLORS.muted,
        marginTop: 6,
        textAlign: 'center',
    },
    options: { gap: 12, marginTop: 8 },
    hintRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 10,
        marginTop: 4,
        flexWrap: 'wrap',
    },
    hintBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1.5,
        borderColor: COLORS.primary,
        borderRadius: 20,
        paddingVertical: 6,
        paddingHorizontal: 14,
        backgroundColor: '#F8F0FF',
    },
    hintBtnActive: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
    },
    hintBtnText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.primary,
    },
    hintBtnTextActive: {
        color: '#FFFFFF',
    },
    hintBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: '#F3E8FB',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        borderLeftWidth: 3,
        borderLeftColor: COLORS.primary,
    },
    hintBoxText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.text,
        lineHeight: 20,
    },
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
    welcomeBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 16,
        lineHeight: 24,
        color: COLORS.muted,
        marginTop: 12,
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
})

export default PatientQuizMode
