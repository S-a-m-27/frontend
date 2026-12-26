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

import { API_BASE } from '../config/api'

const { width: WIN_W } = Dimensions.get('window')

const COLORS = {
    bgTop: '#FFF7ED',
    bgBottom: '#FFFBEB',
    text: '#0F172A',
    muted: '#475569',
    card: '#FFFFFF',
    primary: '#C2410C',
    amber: '#D97706',
    cyan: '#1AA7C9',
    border: '#FED7AA',
}

function authQuizQuery(passcode, qrToken) {
    if (qrToken) return `qr_token=${encodeURIComponent(qrToken)}`
    if (passcode) return `passcode=${encodeURIComponent(passcode)}`
    return ''
}

function imageUri(path) {
    if (!path) return null
    if (String(path).startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
}

/** Same headline as main training: generic uses title; personal uses related name. */
function trainingCaption(item) {
    if (!item) return ''
    if ((item.library_type || '') === 'generic') {
        return (item.title || '').trim() || 'Memory'
    }
    const name = (item.related_person_name || '').trim()
    if (name) return name
    return (item.title || '').trim() || 'Someone close to you'
}

function PatientStruggleTraining({ navigation, route }) {
    const patientId = route.params?.patientId
    const patientName = route.params?.patientName || 'Friend'
    const passcode = route.params?.passcode || ''
    const qrToken = route.params?.qrToken || ''

    const [loading, setLoading] = useState(true)
    const [items, setItems] = useState([])
    const [idx, setIdx] = useState(0)
    const [saving, setSaving] = useState(false)

    const loadQueue = useCallback(async () => {
        if (!patientId || (!passcode && !qrToken)) {
            setLoading(false)
            return
        }
        setLoading(true)
        try {
            const auth = authQuizQuery(passcode, qrToken)
            const res = await fetch(
                `${API_BASE}/memory/quiz/${patientId}/struggle-items?${auth}`,
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not load practice list')
            }
            const list = Array.isArray(data.items) ? data.items : []
            setItems(list)
        } catch (e) {
            Alert.alert('Practice', e?.message || 'Could not load')
            setItems([])
        } finally {
            setLoading(false)
        }
    }, [patientId, passcode, qrToken])

    useEffect(() => {
        loadQueue()
    }, [loadQueue])

    const current = items[idx] || null
    const uri = current ? imageUri(current.file_path) : null
    const last = items.length > 0 && idx >= items.length - 1

    const caption = useMemo(() => trainingCaption(current), [current])
    const descriptionText = useMemo(() => {
        if (!current) return ''
        return String(current.description || '').trim()
    }, [current])

    const personalRelationLine = useMemo(() => {
        if (!current || (current.library_type || '') === 'generic') return ''
        return String(current.related_person_relation || '').trim()
    }, [current])

    const isGeneric = (current?.library_type || '') === 'generic'
    const nameHi = isGeneric
        ? `${patientName}, take a quiet look at this picture and its story.`
        : `${patientName}, take a quiet moment with this photo and its story.`

    const postPracticeCorrect = async (memoryId) => {
        const auth = authQuizQuery(passcode, qrToken)
        const res = await fetch(
            `${API_BASE}/memory/quiz/${patientId}/struggle/correct?${auth}`,
            {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ memory_item_id: memoryId }),
            },
        )
        if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            throw new Error(err?.detail || 'Save failed')
        }
    }

    const goNext = async () => {
        if (!current?.memory_item_id) return
        setSaving(true)
        try {
            await postPracticeCorrect(current.memory_item_id)
            if (last) {
                Alert.alert('Nice work', 'You finished this gentle review round.', [
                    { text: 'OK', onPress: () => navigation.goBack() },
                ])
            } else {
                setIdx((i) => i + 1)
            }
        } catch (e) {
            Alert.alert(
                'Could not save',
                e?.message || 'Try again when you are online.',
            )
        } finally {
            setSaving(false)
        }
    }

    const progressLabel =
        items.length > 0 ? `${idx + 1} / ${items.length}` : '0 / 0'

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
                        onPress={() => navigation.goBack()}
                        style={({ pressed }) => [
                            styles.iconBtn,
                            pressed && { opacity: 0.88 },
                        ]}
                        hitSlop={10}
                    >
                        <Feather name="arrow-left" size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Extra practice</Text>
                    <Text style={styles.headerProg}>{progressLabel}</Text>
                </View>

                <Text style={styles.intro}>
                    These are photos that felt tricky in quiz. There is no test here —
                    just read the name and story, then go on when you are ready.
                </Text>

                {loading ? (
                    <View style={styles.centerBox}>
                        <ActivityIndicator size="large" color={COLORS.primary} />
                    </View>
                ) : items.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <MaterialIcon
                            name="head-lightbulb-outline"
                            size={48}
                            color={COLORS.amber}
                        />
                        <Text style={styles.emptyTitle}>Nothing to practise yet</Text>
                        <Text style={styles.emptyBody}>
                            When you miss the same picture in quiz mode a few times, it
                            will show up here for gentle review.
                        </Text>
                    </View>
                ) : (
                    <View style={styles.sessionBody}>
                        <ScrollView
                            style={styles.scrollFlex}
                            contentContainerStyle={styles.scroll}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                        >
                            <Text style={styles.nameHi}>{nameHi}</Text>
                            {uri ? (
                                <View style={styles.imageCard}>
                                    <Image
                                        source={{ uri }}
                                        style={styles.heroImg}
                                        resizeMode="cover"
                                    />
                                </View>
                            ) : null}
                            {caption ? (
                                <Text style={styles.caption}>{caption}</Text>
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
                        </ScrollView>
                        <Pressable
                            onPress={goNext}
                            disabled={saving}
                            style={({ pressed }) => [
                                styles.nextWrap,
                                pressed && !saving && { opacity: 0.92 },
                                saving && { opacity: 0.65 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.nextInner}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.nextText}>
                                        {last ? 'Finish' : 'Next photo'}
                                    </Text>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </View>
                )}
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 18 },
    sessionBody: { flex: 1 },
    scrollFlex: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    iconBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.card,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.text,
        flex: 1,
        textAlign: 'center',
    },
    headerProg: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.amber,
        minWidth: 52,
        textAlign: 'right',
    },
    intro: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        lineHeight: 20,
        color: COLORS.muted,
        marginBottom: 12,
        textAlign: 'center',
    },
    centerBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyCard: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: COLORS.card,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginBottom: 20,
    },
    emptyTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.text,
        marginTop: 12,
        textAlign: 'center',
    },
    emptyBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.muted,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 21,
    },
    scroll: { paddingBottom: 20 },
    nameHi: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 17,
        color: COLORS.text,
        textAlign: 'center',
        marginBottom: 14,
        lineHeight: 24,
        paddingHorizontal: 4,
    },
    imageCard: {
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: '#E2E8F0',
        marginBottom: 12,
    },
    heroImg: {
        width: WIN_W - 36,
        height: 260,
        alignSelf: 'center',
    },
    caption: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.text,
        textAlign: 'center',
        marginBottom: 6,
    },
    relationLine: {
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        color: COLORS.muted,
        textAlign: 'center',
        marginBottom: 12,
    },
    descLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.amber,
        marginTop: 8,
        marginBottom: 6,
    },
    descBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        lineHeight: 23,
        color: COLORS.text,
    },
    descFallback: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        lineHeight: 21,
        color: COLORS.muted,
        fontStyle: 'italic',
        marginTop: 8,
    },
    nextWrap: {
        borderRadius: 16,
        overflow: 'hidden',
        elevation: 3,
        marginTop: 8,
        marginBottom: 4,
    },
    nextInner: {
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    nextText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: '#FFFFFF',
    },
})

export default PatientStruggleTraining
