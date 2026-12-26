import React, { useCallback, useMemo, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    ScrollView,
    StatusBar,
    ActivityIndicator,
    Image,
    Alert,
    Modal,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    FlatList,
    useWindowDimensions,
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
    cyan: '#1AA7C9',
    border: '#E2E8F0',
}

const NUM_SLOTS = 10

function fileUri(path) {
    if (!path) return null
    if (String(path).replace(/\\/g, '/') === 'static/default.jpg') return null
    if (path.startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
}

function emptyDraft() {
    const d = {}
    for (let s = 1; s <= NUM_SLOTS; s += 1) {
        d[s] = {
            memory_item_id: null,
            correct_title: '',
            file_path: '',
            library_type: '',
            wrong_option_1: '',
            wrong_option_2: '',
            wrong_option_3: '',
            four_options: null,
            correctOptionIndex: null,
        }
    }
    return d
}

function slotComplete(x) {
    if (!x?.memory_item_id) return false
    if (Array.isArray(x.four_options) && x.four_options.length === 4 && x.correctOptionIndex != null) {
        return true
    }
    return Boolean(
        x.wrong_option_1?.trim() &&
        x.wrong_option_2?.trim() &&
        x.wrong_option_3?.trim(),
    )
}

function CaretakerPatientQuizPool({ navigation, route }) {
    const { width: winW } = useWindowDimensions()
    const thumbW = Math.floor((winW - 32 - 24) / 3)

    const caretakerEmail =
        route?.params?.caretakerEmail || route?.params?.user?.userEmail || ''
    const patientId = route?.params?.patientId
    const patientName = route?.params?.patientName || 'Patient'

    const [loading, setLoading] = useState(true)
    const [hints, setHints] = useState([])
    const [saving, setSaving] = useState(false)
    const [hasQuiz, setHasQuiz] = useState(false)
    const [genericPicks, setGenericPicks] = useState([])
    const [personalPicks, setPersonalPicks] = useState([])
    const [draft, setDraft] = useState(emptyDraft)
    const [personDefaults, setPersonDefaults] = useState(null)

    const [modalOpen, setModalOpen] = useState(false)
    const [activeSlot, setActiveSlot] = useState(1)
    const [pickerTab, setPickerTab] = useState('generic') // generic | personal
    const [personalSubTab, setPersonalSubTab] = useState('existing') // existing | quick
    const [step, setStep] = useState('pick') // pick | options

    const [quickPhoto, setQuickPhoto] = useState(null)
    const [quickOpts, setQuickOpts] = useState(['', '', '', ''])
    const [quickCorrectIx, setQuickCorrectIx] = useState(0)
    const [quickUploading, setQuickUploading] = useState(false)


    const load = useCallback(async () => {
        if (!caretakerEmail || !patientId) {
            setLoading(false)
            return
        }
        setLoading(true)
        try {
            const res = await fetch(
                `${API_BASE}/memory/caretaker/patient/${patientId}/defined-quiz/editor?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                { headers: { Accept: 'application/json' } },
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data?.detail || 'Could not load editor')
            setHasQuiz(Boolean(data.has_quiz))
            setGenericPicks(Array.isArray(data.generic_purchased_memories) ? data.generic_purchased_memories : [])
            setPersonalPicks(Array.isArray(data.personal_memories) ? data.personal_memories : [])
            const next = emptyDraft()
            const slots = Array.isArray(data.slots) ? data.slots : []
            slots.forEach((row) => {
                const s = Number(row.slot)
                if (s >= 1 && s <= NUM_SLOTS && row.memory_item_id) {
                    const fo =
                        Array.isArray(row.four_options) && row.four_options.length === 4
                            ? row.four_options.map((t) => String(t || ''))
                            : null
                    const cix =
                        row.correct_option_index != null && fo
                            ? Number(row.correct_option_index)
                            : null
                    next[s] = {
                        memory_item_id: row.memory_item_id,
                        correct_title: row.correct_title || '',
                        file_path: row.file_path || '',
                        library_type: row.library_type || '',
                        wrong_option_1: row.wrong_option_1 || '',
                        wrong_option_2: row.wrong_option_2 || '',
                        wrong_option_3: row.wrong_option_3 || '',
                        four_options: fo,
                        correctOptionIndex: Number.isFinite(cix) ? cix : null,
                    }
                }
            })
            setDraft(next)

            const r2 = await fetch(
                `${API_BASE}/memory/caretaker/patient/${patientId}/quiz-person-defaults?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                { headers: { Accept: 'application/json' } },
            )
            if (r2.ok) {
                setPersonDefaults(await r2.json())
            } else {
                setPersonDefaults(null)
            }
        } catch (e) {
            Alert.alert('Error', e?.message || 'Load failed')
        } finally {
            setLoading(false)
        }
    }, [caretakerEmail, patientId])

    useFocusEffect(
        useCallback(() => {
            load()
        }, [load]),
    )

    const filledCount = useMemo(() => Object.values(draft).filter(slotComplete).length, [draft])

    const openSlot = (slot) => {
        setActiveSlot(slot)
        const row = draft[slot]
        if (row.memory_item_id && slotComplete(row)) {
            setStep('options')
        } else {
            setStep('pick')
        }
        setPickerTab('generic')
        setPersonalSubTab('existing')
        setQuickPhoto(null)
        setQuickOpts(['', '', '', ''])
        setQuickCorrectIx(0)
        setModalOpen(true)
    }

    const selectMemory = (m) => {
        const isPersonal = (m.library_type || '').toLowerCase() === 'personal'
        const title = isPersonal
            ? (m.related_person_name || '').trim() ||
            (m.title || '').trim() ||
            'Untitled'
            : (m.title || '').trim() || 'Untitled'
        setDraft((prev) => ({
            ...prev,
            [activeSlot]: {
                ...prev[activeSlot],
                memory_item_id: m.id,
                correct_title: title,
                file_path: m.file_path || '',
                library_type: m.library_type || '',
                wrong_option_1: '',
                wrong_option_2: '',
                wrong_option_3: '',
                four_options: null,
                correctOptionIndex: null,
            },
        }))
        setStep('options')
    }

    const saveSlotToDraft = () => {
        const row = draft[activeSlot]
        if (!row.memory_item_id) {
            Alert.alert('Pick an image', 'Choose a memory image first.')
            return
        }
        if (row.four_options?.length === 4) {
            setModalOpen(false)
            return
        }
        const w1 = row.wrong_option_1.trim()
        const w2 = row.wrong_option_2.trim()
        const w3 = row.wrong_option_3.trim()
        if (!w1 || !w2 || !w3) {
            Alert.alert('Missing', 'Enter three wrong answers (different from the correct title).')
            return
        }
        const c = (row.correct_title || '').trim().casefold()
        if ([w1, w2, w3].some((w) => w.trim().casefold() === c)) {
            Alert.alert('Check answers', 'Wrong options must not match the correct title.')
            return
        }
        const setW = new Set([w1.casefold(), w2.casefold(), w3.casefold()])
        if (setW.size < 3) {
            Alert.alert('Check answers', 'The three wrong options must all be different.')
            return
        }
        setModalOpen(false)
    }

    const publishQuiz = async () => {
        if (filledCount !== NUM_SLOTS) {
            Alert.alert('Incomplete', `Configure all ${NUM_SLOTS} questions (${filledCount} done).`)
            return
        }
        const used = new Set()
        const questions = []
        for (let s = 1; s <= NUM_SLOTS; s += 1) {
            const r = draft[s]
            if (used.has(r.memory_item_id)) {
                Alert.alert('Duplicate image', 'Each question must use a different memory.')
                return
            }
            used.add(r.memory_item_id)
            const useFour =
                Array.isArray(r.four_options) &&
                r.four_options.length === 4 &&
                r.correctOptionIndex != null
            if (useFour) {
                const fo = r.four_options.map((x) => String(x || '').trim())
                questions.push({
                    slot: s,
                    memory_item_id: r.memory_item_id,
                    four_options: fo,
                    correct_option_index: Number(r.correctOptionIndex),
                })
            } else {
                questions.push({
                    slot: s,
                    memory_item_id: r.memory_item_id,
                    wrong_option_1: r.wrong_option_1.trim(),
                    wrong_option_2: r.wrong_option_2.trim(),
                    wrong_option_3: r.wrong_option_3.trim(),
                })
            }
        }
        setSaving(true)
        try {
            const res = await fetch(
                `${API_BASE}/memory/caretaker/patient/${patientId}/defined-quiz?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                {
                    method: 'PUT',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ questions }),
                },
            )
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data?.detail || 'Save failed')
            Alert.alert('Saved', 'The patient will get this 10-question quiz in Quiz mode.')
            await load()
        } catch (e) {
            Alert.alert('Error', e?.message || 'Save failed')
        } finally {
            setSaving(false)
        }
    }

    const clearDefinedQuiz = () => {
        Alert.alert(
            'Remove custom quiz?',
            'The patient will use the default random quiz again.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const res = await fetch(
                                `${API_BASE}/memory/caretaker/patient/${patientId}/defined-quiz?email=${encodeURIComponent(
                                    caretakerEmail,
                                )}`,
                                { method: 'DELETE', headers: { Accept: 'application/json' } },
                            )
                            if (!res.ok) {
                                const d = await res.json().catch(() => ({}))
                                throw new Error(d?.detail || 'Delete failed')
                            }
                            await load()
                        } catch (e) {
                            Alert.alert('Error', e?.message || 'Delete failed')
                        }
                    },
                },
            ],
        )
    }

    const pickQuickPhoto = async () => {
        const r = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 })
        const a = r.assets?.[0]
        if (!a?.uri) return
        setQuickPhoto({
            uri: a.uri,
            type: a.type || 'image/jpeg',
            fileName: a.fileName || 'photo.jpg',
        })
    }

    const submitQuickPersonal = async () => {
        const pname = (personDefaults?.related_person_name || '').trim()
        if (!pname) {
            Alert.alert(
                'Library setup',
                'Add at least one personal memory for this patient in the Library first. The app reuses that person’s name for face matching on all personal quiz photos.',
            )
            return
        }
        if (!quickPhoto?.uri) {
            Alert.alert('Photo', 'Choose a photo for this question.')
            return
        }
        const trimmed = quickOpts.map((s) => (s || '').trim())
        if (trimmed.some((t) => !t)) {
            Alert.alert('Options', 'Fill in all four answer choices.')
            return
        }
        const key = (t) => t.toLowerCase()
        if (new Set(trimmed.map(key)).size < 4) {
            Alert.alert('Options', 'All four choices must be different.')
            return
        }
        const correctLabel = trimmed[quickCorrectIx]
        const form = new FormData()

        form.append('patient_id', String(patientId))
        form.append('caretaker_email', caretakerEmail)
        form.append('memory_type', 'specific')
        form.append('category', 'image')
        form.append('related_person_name', pname)
        if (hints) {
            Alert.alert(hints)
            form.append('hints', hints)

        }

        const rel = (personDefaults?.related_person_relation || '').trim()
        if (rel) form.append('related_person_relation', rel)
        form.append('files', {
            uri: quickPhoto.uri,
            name: quickPhoto.fileName,
            type: quickPhoto.type,
        })
        setQuickUploading(true)
        try {
            const res = await fetch(`${API_BASE}/memory/personal/upload`, {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: form,
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data?.detail || 'Upload failed')
            setDraft((prev) => ({
                ...prev,
                [activeSlot]: {
                    ...prev[activeSlot],
                    memory_item_id: data.id,
                    correct_title: correctLabel,
                    file_path: data.file_path || '',
                    library_type: 'personal',
                    wrong_option_1: '',
                    wrong_option_2: '',
                    wrong_option_3: '',
                    four_options: trimmed,
                    correctOptionIndex: quickCorrectIx,
                },
            }))
            setQuickPhoto(null)
            setQuickOpts(['', '', '', ''])
            setQuickCorrectIx(0)
            setModalOpen(false)
            await load()
            Alert.alert('Added', 'Personal question saved to this slot. Configure the other slots, then save the full quiz.')
        } catch (e) {
            Alert.alert('Upload failed', e?.message || 'Try again')
        } finally {
            setQuickUploading(false)
        }
    }

    const renderMemoryThumb = ({ item }) => {
        const uri = fileUri(item.file_path)

        const sel = draft[activeSlot]?.memory_item_id === item.id

        return (
            <Pressable
                onPress={() => selectMemory(item)}
                style={({ pressed }) => [
                    {
                        width: thumbW,
                        padding: 6,
                        alignItems: 'center',
                        borderRadius: 12,
                        borderWidth: sel ? 2 : 0,
                        borderColor: COLORS.primary,
                        marginBottom: 8,
                    },
                    pressed && { opacity: 0.9 },
                ]}
            >
                {uri ? (
                    <Image
                        source={{ uri }}
                        style={{ width: thumbW - 12, height: 88, borderRadius: 10, backgroundColor: '#E2E8F0' }}
                    />
                ) : (
                    <View
                        style={{
                            width: thumbW - 12,
                            height: 88,
                            borderRadius: 10,
                            backgroundColor: '#F1F5F9',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <MaterialIcon name="image-outline" size={22} color={COLORS.textSubtle} />
                    </View>
                )}
                <Text style={styles.thumbCap} numberOfLines={2}>
                    {(item.library_type || '').toLowerCase() === 'personal'
                        ? item.related_person_name || item.title || 'Memory'
                        : item.title || 'Memory'}
                </Text>
            </Pressable>
        )
    }

    const row = draft[activeSlot]
    const pname = (personDefaults?.related_person_name || '').trim()

    return (
        <View style={styles.root}>
            <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />
            <LinearGradient colors={[COLORS.bgTop, COLORS.bgBottom]} style={StyleSheet.absoluteFill} />
            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.header}>
                    <Pressable
                        onPress={() => navigation.goBack()}
                        style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.88 }]}
                        hitSlop={10}
                    >
                        <Feather name="arrow-left" size={21} color={COLORS.textDark} />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerTitle}>10-question quiz</Text>
                        <Text style={styles.headerSub} numberOfLines={1}>
                            {patientName}
                        </Text>
                    </View>
                    <View style={{ width: 44 }} />
                </View>

                <Text style={styles.intro}>
                    Build ten questions. For purchased images, pick a photo and add three wrong titles. For personal
                    photos, use the card: upload one image, enter four answer choices, and mark which is correct — the
                    person’s name comes from the Library (same as your first personal upload for this patient).
                </Text>

                {hasQuiz ? (
                    <View style={styles.pillRow}>
                        <View style={styles.livePill}>
                            <MaterialIcon name="check-decagram" size={14} color={COLORS.primary} />
                            <Text style={styles.livePillTxt}>Live on patient app</Text>
                        </View>
                        <Pressable onPress={clearDefinedQuiz} style={styles.clearLink}>
                            <Text style={styles.clearLinkTxt}>Remove custom quiz</Text>
                        </Pressable>
                    </View>
                ) : null}

                {loading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color={COLORS.primary} />
                    </View>
                ) : (
                    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                        <Text style={styles.slotsLabel}>
                            Questions ({filledCount}/{NUM_SLOTS})
                        </Text>
                        <Text style={styles.slotsHint}>
                            A photo alone does not count. Open each slot, then add{' '}
                            <Text style={styles.slotsHintBold}>three wrong titles</Text> and tap{' '}
                            <Text style={styles.slotsHintBold}>Done</Text> (or use Personal quick upload with four
                            choices). Slots with a green outline are ready.
                        </Text>
                        <View style={styles.slotGrid}>
                            {Array.from({ length: NUM_SLOTS }, (_, i) => i + 1).map((slot) => {
                                const d = draft[slot]
                                const ok = slotComplete(d)
                                return (
                                    <Pressable
                                        key={slot}
                                        onPress={() => openSlot(slot)}
                                        style={({ pressed }) => [
                                            styles.slotBtn,
                                            ok && styles.slotBtnOk,
                                            !ok && d.file_path ? styles.slotBtnNeedsOptions : null,
                                            pressed && { opacity: 0.92 },
                                        ]}
                                    >
                                        <Text style={styles.slotNum}>{slot}</Text>
                                        {d.file_path ? (
                                            <Image
                                                source={{ uri: fileUri(d.file_path) }}
                                                style={styles.slotThumb}
                                            />
                                        ) : (
                                            <MaterialIcon
                                                name="plus-circle-outline"
                                                size={26}
                                                color={COLORS.textSubtle}
                                            />
                                        )}
                                    </Pressable>
                                )
                            })}
                        </View>

                        <Pressable
                            onPress={publishQuiz}
                            disabled={saving || filledCount !== NUM_SLOTS}
                            style={({ pressed }) => [
                                styles.publishWrap,
                                (saving || filledCount !== NUM_SLOTS) && { opacity: 0.55 },
                                pressed && { opacity: 0.9 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.publishGrad}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.publishTxt}>Save full quiz</Text>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </ScrollView>
                )}
            </SafeAreaView>

            <Modal visible={modalOpen} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHead}>
                            <Text style={styles.modalTitle}>Question {activeSlot}</Text>
                            <Pressable onPress={() => setModalOpen(false)} hitSlop={12}>
                                <Feather name="x" size={24} color={COLORS.textMuted} />
                            </Pressable>
                        </View>

                        {step === 'pick' ? (
                            <>
                                <View style={styles.tabRow}>
                                    <Pressable
                                        onPress={() => setPickerTab('generic')}
                                        style={[styles.tab, pickerTab === 'generic' && styles.tabOn]}
                                    >
                                        <Text style={[styles.tabTxt, pickerTab === 'generic' && styles.tabTxtOn]}>
                                            Purchased generic
                                        </Text>
                                    </Pressable>
                                    <Pressable
                                        onPress={() => setPickerTab('personal')}
                                        style={[styles.tab, pickerTab === 'personal' && styles.tabOn]}
                                    >
                                        <Text style={[styles.tabTxt, pickerTab === 'personal' && styles.tabTxtOn]}>
                                            Personal
                                        </Text>
                                    </Pressable>
                                </View>
                                {pickerTab === 'generic' && genericPicks.length === 0 ? (
                                    <Text style={styles.emptyList}>
                                        No purchased bundle images yet. Unlock bundles in Library, or use Personal
                                        photos.
                                    </Text>
                                ) : null}
                                {pickerTab === 'personal' ? (
                                    <>
                                        <View style={styles.subTabRow}>
                                            <Pressable
                                                onPress={() => setPersonalSubTab('existing')}
                                                style={[
                                                    styles.subTab,
                                                    personalSubTab === 'existing' && styles.subTabOn,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.subTabTxt,
                                                        personalSubTab === 'existing' && styles.subTabTxtOn,
                                                    ]}
                                                >
                                                    From library
                                                </Text>
                                            </Pressable>
                                            <Pressable
                                                onPress={() => setPersonalSubTab('quick')}
                                                style={[
                                                    styles.subTab,
                                                    personalSubTab === 'quick' && styles.subTabOn,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.subTabTxt,
                                                        personalSubTab === 'quick' && styles.subTabTxtOn,
                                                    ]}
                                                >
                                                    New photo
                                                </Text>
                                            </Pressable>
                                        </View>
                                        {personalSubTab === 'existing' ? (
                                            <>
                                                {personalPicks.length === 0 ? (
                                                    <Text style={styles.emptyList}>
                                                        No personal photos yet. Use «New photo» to add one for this slot,
                                                        or add memories from the patient Library.
                                                    </Text>
                                                ) : null}
                                                <FlatList
                                                    data={personalPicks}
                                                    keyExtractor={(item) => String(item.id)}
                                                    numColumns={3}
                                                    renderItem={renderMemoryThumb}
                                                    scrollEnabled
                                                    style={{ maxHeight: 340 }}
                                                    columnWrapperStyle={{ justifyContent: 'space-between' }}
                                                />
                                            </>
                                        ) : (
                                            <ScrollView
                                                keyboardShouldPersistTaps="handled"
                                                style={{ maxHeight: 400 }}
                                                showsVerticalScrollIndicator={false}
                                            >
                                                <Text style={styles.quickPersonLine}>
                                                    Face name (from Library):{' '}
                                                    <Text style={styles.quickPersonName}>
                                                        {pname || '— add a personal memory in Library first'}
                                                    </Text>
                                                </Text>
                                                {!pname ? (
                                                    <Text style={styles.quickWarn}>
                                                        The quiz checks the face against this name. Add one personal
                                                        memory for this patient in the Library to set it.
                                                    </Text>
                                                ) : null}
                                                <Pressable onPress={pickQuickPhoto} style={styles.pickRow}>
                                                    <Feather name="image" size={18} color={COLORS.primary} />
                                                    <Text style={styles.pickRowTxt}>
                                                        {quickPhoto ? 'Change photo' : 'Choose photo'}
                                                    </Text>
                                                </Pressable>
                                                {quickPhoto?.uri ? (
                                                    <Image
                                                        source={{ uri: quickPhoto.uri }}
                                                        style={styles.quickPreview}
                                                    />
                                                ) : null}
                                                <TextInput onChangeText={(e) => { setHints(e) }} style={styles.input} placeholder='Hints'></TextInput>
                                                {[0, 1, 2, 3].map((ix) => (
                                                    <View key={ix} style={{ marginBottom: 8 }}>


                                                        <Text style={styles.optLabel}>Option {ix + 1}</Text>

                                                        <TextInput
                                                            style={styles.input}
                                                            placeholder={`Answer ${ix + 1}`}
                                                            placeholderTextColor={COLORS.textSubtle}
                                                            value={quickOpts[ix]}
                                                            onChangeText={(t) =>
                                                                setQuickOpts((prev) => {
                                                                    const n = [...prev]
                                                                    n[ix] = t
                                                                    return n
                                                                })
                                                            }
                                                        />
                                                        <Pressable
                                                            onPress={() => setQuickCorrectIx(ix)}
                                                            style={styles.radioRow}
                                                        >
                                                            <View
                                                                style={[
                                                                    styles.radioDot,
                                                                    quickCorrectIx === ix && styles.radioDotOn,
                                                                ]}
                                                            />
                                                            <Text style={styles.radioTxt}>Correct answer</Text>
                                                        </Pressable>
                                                    </View>
                                                ))}
                                                <Pressable
                                                    onPress={submitQuickPersonal}

                                                    style={[
                                                        styles.quickSubmit,

                                                    ]}
                                                >
                                                    {quickUploading ? (
                                                        <ActivityIndicator color="#FFFFFF" />
                                                    ) : (
                                                        <Text style={styles.quickSubmitTxt}>Add to question {activeSlot}</Text>
                                                    )}
                                                </Pressable>
                                            </ScrollView>
                                        )}
                                    </>
                                ) : null}
                                {pickerTab === 'generic' ? (
                                    <FlatList
                                        data={genericPicks}
                                        keyExtractor={(item) => String(item.id)}
                                        numColumns={3}
                                        renderItem={renderMemoryThumb}
                                        scrollEnabled
                                        style={{ maxHeight: 380 }}
                                        columnWrapperStyle={{ justifyContent: 'space-between' }}
                                    />
                                ) : null}
                            </>
                        ) : (
                            <KeyboardAvoidingView
                                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                                style={{ flex: 1 }}
                            >
                                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                                    {row.file_path ? (
                                        <Image
                                            source={{ uri: fileUri(row.file_path) }}
                                            style={styles.previewImg}
                                            resizeMode="cover"
                                        />
                                    ) : null}
                                    <View style={styles.correctBox}>
                                        <Text style={styles.correctLabel}>Correct answer (from title)</Text>
                                        <Text style={styles.correctVal}>{row.correct_title || '—'}</Text>
                                    </View>
                                    {row.four_options?.length === 4 ? (
                                        <>
                                            <Text style={styles.optLabel}>Four quiz choices</Text>
                                            {row.four_options.map((t, ix) => (
                                                <View
                                                    key={ix}
                                                    style={[
                                                        styles.fourOptRow,
                                                        row.correctOptionIndex === ix && styles.fourOptRowCorrect,
                                                    ]}
                                                >
                                                    <Text style={styles.fourOptLetter}>{String.fromCharCode(65 + ix)}</Text>
                                                    <Text style={styles.fourOptText}>{t}</Text>
                                                </View>
                                            ))}
                                            <Text style={styles.fourHint}>
                                                Patient app will match the face to the name you tap. Wrong taps fail
                                                even if the text were guessable.
                                            </Text>
                                        </>
                                    ) : (
                                        <>
                                            <Text style={styles.optLabel}>Wrong option 1</Text>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Different from correct title"
                                                placeholderTextColor={COLORS.textSubtle}
                                                value={row.wrong_option_1}
                                                onChangeText={(t) =>
                                                    setDraft((p) => ({
                                                        ...p,
                                                        [activeSlot]: { ...p[activeSlot], wrong_option_1: t },
                                                    }))
                                                }
                                            />
                                            <Text style={styles.optLabel}>Wrong option 2</Text>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Different from correct title"
                                                placeholderTextColor={COLORS.textSubtle}
                                                value={row.wrong_option_2}
                                                onChangeText={(t) =>
                                                    setDraft((p) => ({
                                                        ...p,
                                                        [activeSlot]: { ...p[activeSlot], wrong_option_2: t },
                                                    }))
                                                }
                                            />
                                            <Text style={styles.optLabel}>Wrong option 3</Text>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Different from correct title"
                                                placeholderTextColor={COLORS.textSubtle}
                                                value={row.wrong_option_3}
                                                onChangeText={(t) =>
                                                    setDraft((p) => ({
                                                        ...p,
                                                        [activeSlot]: { ...p[activeSlot], wrong_option_3: t },
                                                    }))
                                                }
                                            />
                                        </>
                                    )}
                                    <View style={styles.modalActions}>
                                        <Pressable
                                            onPress={() => setStep('pick')}
                                            style={styles.backPick}
                                        >
                                            <Text style={styles.backPickTxt}>Change image</Text>
                                        </Pressable>
                                        <Pressable onPress={saveSlotToDraft} style={styles.doneSlot}>
                                            <Text style={styles.doneSlotTxt}>Save slot</Text>
                                        </Pressable>
                                    </View>
                                </ScrollView>
                            </KeyboardAvoidingView>
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: COLORS.bgTop },
    safe: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    iconBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.9)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    headerCenter: { flex: 1, alignItems: 'center' },
    headerTitle: { fontFamily: 'Poppins-Bold', fontSize: 18, color: COLORS.textDark },
    headerSub: { fontFamily: 'Poppins-Medium', fontSize: 12, color: COLORS.textMuted, maxWidth: 200 },
    intro: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        lineHeight: 18,
        color: COLORS.textMuted,
        paddingHorizontal: 18,
        marginBottom: 10,
    },
    pillRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        marginBottom: 8,
    },
    livePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#ECFDF5',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#A7F3D0',
    },
    livePillTxt: { fontFamily: 'Poppins-SemiBold', fontSize: 11, color: '#047857' },
    clearLink: { paddingVertical: 6, paddingHorizontal: 8 },
    clearLinkTxt: { fontFamily: 'Poppins-SemiBold', fontSize: 12, color: '#DC2626' },
    loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    scroll: { paddingHorizontal: 16, paddingBottom: 40 },
    slotsLabel: {
        fontFamily: 'Poppins-Bold',
        fontSize: 14,
        color: COLORS.textDark,
        marginBottom: 6,
    },
    slotsHint: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        lineHeight: 17,
        marginBottom: 12,
    },
    slotsHintBold: { fontFamily: 'Poppins-SemiBold', color: COLORS.textDark },
    slotGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        justifyContent: 'space-between',
        marginBottom: 20,
    },
    slotBtn: {
        width: '22%',
        aspectRatio: 0.85,
        borderRadius: 14,
        backgroundColor: COLORS.card,
        borderWidth: 1.5,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 4,
    },
    slotBtnOk: { borderColor: COLORS.primary, backgroundColor: '#FAF5FF' },
    slotBtnNeedsOptions: {
        borderColor: '#F59E0B',
        backgroundColor: '#FFFBEB',
    },
    slotNum: {
        position: 'absolute',
        top: 4,
        left: 6,
        fontFamily: 'Poppins-Bold',
        fontSize: 11,
        color: COLORS.textSubtle,
    },
    slotThumb: { width: '100%', height: '72%', borderRadius: 10 },
    publishWrap: { borderRadius: 16, overflow: 'hidden', marginTop: 8 },
    publishGrad: { paddingVertical: 16, alignItems: 'center' },
    publishTxt: { fontFamily: 'Poppins-Bold', fontSize: 17, color: '#FFFFFF' },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.5)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: COLORS.card,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        maxHeight: '92%',
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 24,
    },
    modalHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    modalTitle: { fontFamily: 'Poppins-Bold', fontSize: 18, color: COLORS.textDark },
    tabRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    tab: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
    },
    tabOn: { backgroundColor: 'rgba(142,28,207,0.12)' },
    tabTxt: { fontFamily: 'Poppins-SemiBold', fontSize: 12, color: COLORS.textMuted },
    tabTxtOn: { color: COLORS.primary },
    subTabRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
    subTab: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
    },
    subTabOn: { backgroundColor: 'rgba(26,167,201,0.14)' },
    subTabTxt: { fontFamily: 'Poppins-SemiBold', fontSize: 11, color: COLORS.textMuted },
    subTabTxtOn: { color: COLORS.cyan },
    quickPersonLine: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        marginBottom: 6,
    },
    quickPersonName: { fontFamily: 'Poppins-Bold', color: COLORS.textDark },
    quickWarn: {
        fontFamily: 'Poppins-Regular',
        fontSize: 11,
        color: '#B45309',
        marginBottom: 10,
    },
    quickPreview: {
        width: '100%',
        height: 160,
        borderRadius: 14,
        marginBottom: 12,
        backgroundColor: '#E2E8F0',
    },
    radioRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    radioDot: {
        width: 18,
        height: 18,
        borderRadius: 9,
        borderWidth: 2,
        borderColor: COLORS.border,
    },
    radioDotOn: { borderColor: COLORS.primary, backgroundColor: COLORS.primary },
    radioTxt: { fontFamily: 'Poppins-Medium', fontSize: 12, color: COLORS.textMuted },
    quickSubmit: {
        backgroundColor: COLORS.primary,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 12,
        marginBottom: 8,
    },
    quickSubmitTxt: { fontFamily: 'Poppins-Bold', fontSize: 15, color: '#FFFFFF' },
    fourOptRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginBottom: 8,
        backgroundColor: '#F8FAFC',
    },
    fourOptRowCorrect: { borderColor: COLORS.primary, backgroundColor: '#FAF5FF' },
    fourOptLetter: { fontFamily: 'Poppins-Bold', fontSize: 13, color: COLORS.primary, width: 22 },
    fourOptText: { fontFamily: 'Poppins-Medium', fontSize: 14, color: COLORS.textDark, flex: 1 },
    fourHint: {
        fontFamily: 'Poppins-Regular',
        fontSize: 11,
        color: COLORS.textSubtle,
        marginTop: 4,
        marginBottom: 8,
    },
    emptyList: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        marginBottom: 8,
    },
    thumbCap: {
        fontFamily: 'Poppins-Medium',
        fontSize: 10,
        color: COLORS.textDark,
        marginTop: 4,
        textAlign: 'center',
        width: '100%',
    },
    previewImg: {
        width: '100%',
        height: 200,
        borderRadius: 16,
        marginBottom: 12,
        backgroundColor: '#E2E8F0',
    },
    correctBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    correctLabel: { fontFamily: 'Poppins-SemiBold', fontSize: 11, color: COLORS.textSubtle },
    correctVal: { fontFamily: 'Poppins-Bold', fontSize: 16, color: COLORS.textDark, marginTop: 6 },
    optLabel: { fontFamily: 'Poppins-SemiBold', fontSize: 12, color: COLORS.textMuted, marginBottom: 4 },
    input: {
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 11,
        fontFamily: 'Poppins-Medium',
        fontSize: 15,
        color: COLORS.textDark,
        marginBottom: 10,
    },
    modalActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
    backPick: { paddingVertical: 12 },
    backPickTxt: { fontFamily: 'Poppins-SemiBold', color: COLORS.primary },
    doneSlot: {
        backgroundColor: COLORS.primary,
        paddingHorizontal: 22,
        paddingVertical: 12,
        borderRadius: 12,
    },
    doneSlotTxt: { fontFamily: 'Poppins-Bold', color: '#FFFFFF' },
    pickRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
    pickRowTxt: { fontFamily: 'Poppins-SemiBold', color: COLORS.primary },
})

export default CaretakerPatientQuizPool
