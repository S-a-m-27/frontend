import React, { useState, useMemo } from 'react'
import {
    View,
    Text,
    Pressable,
    TextInput,
    StyleSheet,
    ScrollView,
    StatusBar,
    Alert,
    Image,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { launchImageLibrary } from 'react-native-image-picker'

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
    cyanSoft: '#E0F4FA',
    pink: '#FF4D7E',
    pinkSoft: '#FFE2EC',
    inputBg: '#F5F7FB',
    inputBorder: '#E5ECF3',
    inputBorderFocus: '#8E1CCF',
    placeholder: '#94A3B8',
    chipBg: '#FFFFFF',
    chipBorder: '#E5ECF3',
    chipActiveBg: '#F3E8FB',
    chipActiveBorder: '#8E1CCF',
    chipActiveText: '#8E1CCF',
    danger: '#E53935',
    success: '#16A34A',
    bannerBg: '#EEF6FF',
    bannerBorder: '#D6E7F8',
    bannerText: '#1F4F7A',
}

const INTEREST_OPTIONS = [
    {
        key: 'Family',
        label: 'Family',
        iconLib: 'm',
        icon: 'home-heart',
        accent: '#FF4D7E',
        soft: '#FFE2EC',
    },
    {
        key: 'Cricket',
        label: 'Cricket',
        iconLib: 'm',
        icon: 'cricket',
        accent: '#1AA7C9',
        soft: '#E0F4FA',
    },
    {
        key: 'History',
        label: 'History',
        iconLib: 'm',
        icon: 'book-open-variant',
        accent: '#B45309',
        soft: '#FEF3C7',
    },
    {
        key: 'Movies',
        label: 'Movies',
        iconLib: 'm',
        icon: 'movie-open',
        accent: '#7C3AED',
        soft: '#EDE9FE',
    },
    {
        key: 'Music',
        label: 'Music',
        iconLib: 'f',
        icon: 'music',
        accent: '#0EA5E9',
        soft: '#E0F2FE',
    },
    {
        key: 'Art',
        label: 'Art',
        iconLib: 'm',
        icon: 'palette',
        accent: '#DB2777',
        soft: '#FCE7F3',
    },
]

const GENDER_OPTIONS = [
    { key: 'Female', label: 'Female' },
    { key: 'Male', label: 'Male' },
    { key: 'Non-binary', label: 'Non-binary' },
    { key: 'Prefer not to say', label: 'Prefer not to say' },
]

const MEDICAL_MAX = 240

function AddPatient({ navigation, route }) {
    const caretakerEmail =
        route?.params?.caretakerEmail ||
        route?.params?.user?.userEmail ||
        ''

    const [name, setName] = useState('')
    const [relation, setRelation] = useState('')
    const [age, setAge] = useState('')
    const [profession, setProfession] = useState('')
    const [gender, setGender] = useState('')
    const [subInterestsText, setSubInterestsText] = useState('')
    const [medicalInfo, setMedicalInfo] = useState('')
    const [interests, setInterests] = useState(['Family', 'Cricket'])
    const [customDraft, setCustomDraft] = useState('')
    const [photo, setPhoto] = useState(null) // { uri, fileName, type }
    const [submitting, setSubmitting] = useState(false)
    const [focusedField, setFocusedField] = useState(null)

    const customInterests = useMemo(
        () =>
            interests.filter(
                (i) => !INTEREST_OPTIONS.some((opt) => opt.key === i),
            ),
        [interests],
    )

    const addCustomInterest = () => {
        const value = customDraft.trim()
        if (!value) return
        const exists = interests.some(
            (i) => i.toLowerCase() === value.toLowerCase(),
        )
        if (exists) {
            setCustomDraft('')
            return
        }
        setInterests((prev) => [...prev, value])
        setCustomDraft('')
    }

    const removeCustomInterest = (label) => {
        setInterests((prev) => prev.filter((i) => i !== label))
    }

    const initials = useMemo(() => {
        const parts = name.trim().split(/\s+/).filter(Boolean)
        if (parts.length === 0) return ''
        if (parts.length === 1) return parts[0][0].toUpperCase()
        return (parts[0][0] + parts[1][0]).toUpperCase()
    }, [name])

    const toggleInterest = (item) => {
        setInterests((prev) =>
            prev.includes(item)
                ? prev.filter((i) => i !== item)
                : [...prev, item],
        )
    }

    const pickPhoto = async () => {
        try {
            const result = await launchImageLibrary({
                mediaType: 'photo',
                quality: 0.8,
                selectionLimit: 1,
            })
            if (result?.didCancel) return
            const asset = result?.assets?.[0]
            if (asset?.uri) {
                setPhoto({
                    uri: asset.uri,
                    fileName: asset.fileName || `photo_${Date.now()}.jpg`,
                    type: asset.type || 'image/jpeg',
                })
            }
        } catch (err) {
            Alert.alert('Photo error', err?.message || 'Could not pick image')
        }
    }

    const removePhoto = () => setPhoto(null)

    const validate = () => {
        if (!name.trim()) return 'Patient name is required'
        if (!relation.trim()) return 'Relation is required'
        if (!gender) return 'Gender is required'
        if (age && Number.isNaN(Number(age))) return 'Age must be a number'
        if (!caretakerEmail) return 'Caretaker email is missing'
        return null
    }

    // Patients sign in via QR. We still generate a backup login_id + passcode
    // server-side compatibility (caretaker can view them in the Patients screen).
    const generateBackupCredentials = (patientName) => {
        const slug =
            (patientName || 'patient')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '')
                .slice(0, 16) || 'patient'
        const suffix = Math.floor(1000 + Math.random() * 9000)
        const passcode = String(Math.floor(1000 + Math.random() * 9000))
        return { loginId: `${slug}_${suffix}`, passcode }
    }

    const handleSubmit = async () => {
        const error = validate()
        if (error) {
            Alert.alert('Missing info', error)
            return
        }

        const { loginId, passcode } = generateBackupCredentials(name)

        const form = new FormData()
        form.append('name', name.trim())
        form.append('relation', relation.trim())
        if (age) form.append('age', String(parseInt(age, 10)))
        if (profession.trim()) form.append('profession', profession.trim())
        form.append('login_id', loginId)
        form.append('passcode', passcode)
        if (medicalInfo.trim()) form.append('medicalInfo', medicalInfo.trim())
        form.append('interests', JSON.stringify(interests))
        const subList = subInterestsText
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        form.append('subInterests', JSON.stringify(subList))
        form.append('gender', gender)
        form.append('caretaker_email', caretakerEmail)

        if (photo) {
            form.append('profile_photo', {
                uri: photo.uri,
                name: photo.fileName,
                type: photo.type,
            })
        }

        try {
            setSubmitting(true)
            const res = await fetch(`${API_BASE}/auth/signup-patient`, {
                method: 'POST',
                body: form,
            })
            const data = await res.json()
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not add patient')
            }
            Alert.alert(
                'Patient added',
                `${data?.patient?.name || name} has been added successfully.`,
                [{ text: 'OK', onPress: () => navigation.goBack() }],
            )
        } catch (err) {
            Alert.alert('Failed', err?.message || 'Something went wrong')
        } finally {
            setSubmitting(false)
        }
    }

    const renderInput = ({
        fieldKey,
        icon,
        iconLib = 'f',
        rightSlot,
        ...inputProps
    }) => {
        const focused = focusedField === fieldKey
        const Icon = iconLib === 'm' ? MaterialIcon : Feather
        return (
            <View
                style={[
                    styles.inputContainer,
                    focused && styles.inputContainerFocused,
                ]}
            >
                {icon ? (
                    <Icon
                        name={icon}
                        size={17}
                        color={
                            focused ? COLORS.primary : COLORS.placeholder
                        }
                    />
                ) : null}
                <TextInput
                    {...inputProps}
                    onFocus={() => setFocusedField(fieldKey)}
                    onBlur={() => setFocusedField(null)}
                    placeholderTextColor={COLORS.placeholder}
                    style={styles.input}
                />
                {rightSlot}
            </View>
        )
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
                        onPress={() => navigation.goBack()}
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
                        <Text style={styles.headerTitle}>Add Patient</Text>
                        <Text style={styles.headerSubtitle}>
                            New profile setup
                        </Text>
                    </View>
                    <View style={{ width: 42 }} />
                </View>

                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={{ flex: 1 }}
                >
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* HERO CARD with avatar uploader */}
                        <View style={styles.heroCard}>
                            <LinearGradient
                                colors={[
                                    'rgba(142,28,207,0.10)',
                                    'rgba(26,167,201,0.10)',
                                ]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={StyleSheet.absoluteFill}
                            />
                            <Pressable
                                onPress={pickPhoto}
                                style={({ pressed }) => [
                                    styles.avatarRing,
                                    pressed && { transform: [{ scale: 0.97 }] },
                                ]}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.cyan]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.avatarRingGradient}
                                >
                                    <View style={styles.avatarInner}>
                                        {photo ? (
                                            <Image
                                                source={{ uri: photo.uri }}
                                                style={styles.avatarImage}
                                            />
                                        ) : initials ? (
                                            <Text style={styles.avatarInitials}>
                                                {initials}
                                            </Text>
                                        ) : (
                                            <Feather
                                                name="user"
                                                size={36}
                                                color={COLORS.placeholder}
                                            />
                                        )}
                                    </View>
                                </LinearGradient>
                                <View style={styles.cameraBadge}>
                                    <Feather
                                        name={photo ? 'edit-2' : 'camera'}
                                        size={13}
                                        color="#FFFFFF"
                                    />
                                </View>
                            </Pressable>

                            <Text style={styles.heroTitle}>
                                {name.trim() || 'New Patient'}
                            </Text>
                            <Text style={styles.heroSubtitle}>
                                {photo
                                    ? 'Tap photo to change it'
                                    : 'Tap to add a profile photo'}
                            </Text>

                            {photo ? (
                                <Pressable
                                    onPress={removePhoto}
                                    style={({ pressed }) => [
                                        styles.removePhotoLink,
                                        pressed && { opacity: 0.6 },
                                    ]}
                                    hitSlop={6}
                                >
                                    <Feather
                                        name="trash-2"
                                        size={12}
                                        color={COLORS.pink}
                                    />
                                    <Text style={styles.removePhotoText}>
                                        Remove photo
                                    </Text>
                                </Pressable>
                            ) : null}
                        </View>

                        {/* SECTION: Basic Information */}
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View
                                    style={[
                                        styles.sectionDot,
                                        { backgroundColor: COLORS.primary },
                                    ]}
                                />
                                <Text style={styles.sectionTitle}>
                                    Basic Information
                                </Text>
                            </View>

                            <View style={styles.row}>
                                <View style={[styles.field, styles.flex1]}>
                                    <Text style={styles.label}>
                                        Patient Name
                                    </Text>
                                    {renderInput({
                                        fieldKey: 'name',
                                        icon: 'user',
                                        value: name,
                                        onChangeText: setName,
                                        placeholder: 'John',
                                    })}
                                </View>
                                <View style={[styles.field, styles.flex1]}>
                                    <Text style={styles.label}>Relation</Text>
                                    {renderInput({
                                        fieldKey: 'relation',
                                        icon: 'heart',
                                        value: relation,
                                        onChangeText: setRelation,
                                        placeholder: 'Father',
                                    })}
                                </View>
                            </View>

                            <View style={styles.row}>
                                <View style={[styles.field, styles.flex1]}>
                                    <Text style={styles.label}>Age</Text>
                                    {renderInput({
                                        fieldKey: 'age',
                                        icon: 'calendar',
                                        value: age,
                                        onChangeText: (t) =>
                                            setAge(t.replace(/[^0-9]/g, '')),
                                        placeholder: 'e.g. 68',
                                        keyboardType: 'number-pad',
                                        maxLength: 3,
                                    })}
                                </View>
                                <View style={[styles.field, styles.flex1]}>
                                    <Text style={styles.label}>Profession</Text>
                                    {renderInput({
                                        fieldKey: 'profession',
                                        icon: 'briefcase-outline',
                                        iconLib: 'm',
                                        value: profession,
                                        onChangeText: setProfession,
                                        placeholder: 'Retired Teacher',
                                    })}
                                </View>
                            </View>
                        </View>

                        {/* SECTION: Gender */}
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View
                                    style={[
                                        styles.sectionDot,
                                        { backgroundColor: COLORS.cyan },
                                    ]}
                                />
                                <Text style={styles.sectionTitle}>Gender</Text>
                            </View>
                            <Text style={styles.sectionHelp}>
                                Used to better match optional library bundles when
                                available.
                            </Text>
                            <View style={styles.chipsRow}>
                                {GENDER_OPTIONS.map((item) => {
                                    const active = gender === item.key
                                    return (
                                        <Pressable
                                            key={item.key}
                                            onPress={() => setGender(item.key)}
                                            style={({ pressed }) => [
                                                styles.chip,
                                                active && {
                                                    backgroundColor:
                                                        COLORS.cyanSoft,
                                                    borderColor: COLORS.cyan,
                                                },
                                                pressed && {
                                                    transform: [
                                                        { scale: 0.96 },
                                                    ],
                                                },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    active && {
                                                        color: COLORS.cyan,
                                                    },
                                                ]}
                                            >
                                                {item.label}
                                            </Text>
                                            {active ? (
                                                <Feather
                                                    name="check"
                                                    size={13}
                                                    color={COLORS.cyan}
                                                />
                                            ) : null}
                                        </Pressable>
                                    )
                                })}
                            </View>
                        </View>

                        {/* SECTION: Interests */}
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View
                                    style={[
                                        styles.sectionDot,
                                        { backgroundColor: COLORS.pink },
                                    ]}
                                />
                                <Text style={styles.sectionTitle}>
                                    Interests
                                </Text>
                                <View style={styles.countPill}>
                                    <Text style={styles.countPillText}>
                                        {interests.length}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.sectionHelp}>
                                Pick the topics that bring back fond memories.
                            </Text>

                            <View style={styles.chipsRow}>
                                {INTEREST_OPTIONS.map((item) => {
                                    const active = interests.includes(item.key)
                                    const Icon =
                                        item.iconLib === 'm'
                                            ? MaterialIcon
                                            : Feather
                                    return (
                                        <Pressable
                                            key={item.key}
                                            onPress={() =>
                                                toggleInterest(item.key)
                                            }
                                            style={({ pressed }) => [
                                                styles.chip,
                                                active && {
                                                    backgroundColor: item.soft,
                                                    borderColor: item.accent,
                                                },
                                                pressed && {
                                                    transform: [
                                                        { scale: 0.96 },
                                                    ],
                                                },
                                            ]}
                                        >
                                            <Icon
                                                name={item.icon}
                                                size={15}
                                                color={
                                                    active
                                                        ? item.accent
                                                        : COLORS.textSubtle
                                                }
                                            />
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    active && {
                                                        color: item.accent,
                                                    },
                                                ]}
                                            >
                                                {item.label}
                                            </Text>
                                            {active ? (
                                                <Feather
                                                    name="check"
                                                    size={13}
                                                    color={item.accent}
                                                />
                                            ) : null}
                                        </Pressable>
                                    )
                                })}

                                {customInterests.map((label) => (
                                    <Pressable
                                        key={`custom-${label}`}
                                        onPress={() =>
                                            removeCustomInterest(label)
                                        }
                                        style={({ pressed }) => [
                                            styles.chip,
                                            styles.customChip,
                                            pressed && {
                                                transform: [{ scale: 0.96 }],
                                            },
                                        ]}
                                    >
                                        <MaterialIcon
                                            name="star-four-points"
                                            size={15}
                                            color={COLORS.primary}
                                        />
                                        <Text
                                            style={[
                                                styles.chipText,
                                                { color: COLORS.primary },
                                            ]}
                                        >
                                            {label}
                                        </Text>
                                        <Feather
                                            name="x"
                                            size={13}
                                            color={COLORS.primary}
                                        />
                                    </Pressable>
                                ))}
                            </View>

                            <View style={styles.customInterestRow}>
                                <View
                                    style={[
                                        styles.inputContainer,
                                        styles.customInterestInput,
                                        focusedField === 'customInterest' &&
                                        styles.inputContainerFocused,
                                    ]}
                                >
                                    <Feather
                                        name="plus-circle"
                                        size={17}
                                        color={
                                            focusedField === 'customInterest'
                                                ? COLORS.primary
                                                : COLORS.placeholder
                                        }
                                    />
                                    <TextInput
                                        value={customDraft}
                                        onChangeText={setCustomDraft}
                                        placeholder="Add another interest..."
                                        placeholderTextColor={
                                            COLORS.placeholder
                                        }
                                        style={styles.input}
                                        onFocus={() =>
                                            setFocusedField('customInterest')
                                        }
                                        onBlur={() => setFocusedField(null)}
                                        onSubmitEditing={addCustomInterest}
                                        returnKeyType="done"
                                        maxLength={24}
                                    />
                                </View>
                                <Pressable
                                    onPress={addCustomInterest}
                                    disabled={!customDraft.trim()}
                                    style={({ pressed }) => [
                                        styles.addChipBtn,
                                        !customDraft.trim() && {
                                            opacity: 0.5,
                                        },
                                        pressed && { transform: [{ scale: 0.94 }] },
                                    ]}
                                >
                                    <LinearGradient
                                        colors={[COLORS.primary, COLORS.cyan]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.addChipBtnInner}
                                    >
                                        <Feather
                                            name="plus"
                                            size={20}
                                            color="#FFFFFF"
                                        />
                                    </LinearGradient>
                                </Pressable>
                            </View>
                        </View>

                        {/* SECTION: Sub-interests */}
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View
                                    style={[
                                        styles.sectionDot,
                                        { backgroundColor: '#7C3AED' },
                                    ]}
                                />
                                <Text style={styles.sectionTitle}>
                                    Sub-interests
                                </Text>
                                <Text style={styles.optionalTag}>Optional</Text>
                            </View>
                            <Text style={styles.sectionHelp}>
                                Finer preferences (e.g. favourite singers, teams,
                                movie genres). Separate with commas — helps match
                                memory bundles inside a topic.
                            </Text>
                            <View
                                style={[
                                    styles.inputContainer,
                                    styles.textareaContainer,
                                    focusedField === 'subInterests' &&
                                        styles.inputContainerFocused,
                                ]}
                            >
                                <Feather
                                    name="list"
                                    size={17}
                                    color={
                                        focusedField === 'subInterests'
                                            ? COLORS.primary
                                            : COLORS.placeholder
                                    }
                                />
                                <TextInput
                                    value={subInterestsText}
                                    onChangeText={setSubInterestsText}
                                    placeholder="e.g. Elvis, 1960s rock, Lahore Qalandars"
                                    placeholderTextColor={COLORS.placeholder}
                                    style={[styles.input, styles.textarea]}
                                    multiline
                                    textAlignVertical="top"
                                    onFocus={() =>
                                        setFocusedField('subInterests')
                                    }
                                    onBlur={() => setFocusedField(null)}
                                />
                            </View>
                        </View>

                        {/* SECTION: Medical Info */}
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View
                                    style={[
                                        styles.sectionDot,
                                        { backgroundColor: COLORS.success },
                                    ]}
                                />
                                <Text style={styles.sectionTitle}>
                                    Medical Info
                                </Text>
                                <Text style={styles.optionalTag}>Optional</Text>
                            </View>

                            <View
                                style={[
                                    styles.inputContainer,
                                    styles.textareaContainer,
                                    focusedField === 'medical' &&
                                    styles.inputContainerFocused,
                                ]}
                            >
                                <TextInput
                                    value={medicalInfo}
                                    onChangeText={(t) =>
                                        setMedicalInfo(t.slice(0, MEDICAL_MAX))
                                    }
                                    placeholder="Conditions, medications, allergies..."
                                    placeholderTextColor={COLORS.placeholder}
                                    style={[styles.input, styles.textarea]}
                                    multiline
                                    textAlignVertical="top"
                                    onFocus={() => setFocusedField('medical')}
                                    onBlur={() => setFocusedField(null)}
                                />
                            </View>
                            <View style={styles.counterRow}>
                                <Text style={styles.counterText}>
                                    {medicalInfo.length}/{MEDICAL_MAX}
                                </Text>
                            </View>
                        </View>

                        {/* SUBMIT */}
                        <Pressable
                            onPress={handleSubmit}
                            disabled={submitting}
                            android_ripple={{
                                color: 'rgba(255,255,255,0.18)',
                            }}
                            style={({ pressed }) => [
                                styles.ctaShadow,
                                pressed && styles.ctaPressed,
                                submitting && { opacity: 0.7 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cta}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Feather
                                            name="user-plus"
                                            size={17}
                                            color="#FFFFFF"
                                        />
                                        <Text style={styles.ctaText}>
                                            Add Patient
                                        </Text>
                                        <Feather
                                            name="arrow-right"
                                            size={17}
                                            color="#FFFFFF"
                                        />
                                    </>
                                )}
                            </LinearGradient>
                        </Pressable>

                        <Text style={styles.footerNote}>
                            A unique QR code is generated automatically for the
                            patient.
                        </Text>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </View>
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
        fontSize: 22,
        color: COLORS.textDark,
        letterSpacing: 0.2,
    },
    headerSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textSubtle,
        marginTop: -2,
    },

    scroll: { paddingHorizontal: 16, paddingBottom: 36, paddingTop: 6 },

    /* HERO */
    heroCard: {
        backgroundColor: COLORS.card,
        borderRadius: 24,
        paddingTop: 22,
        paddingBottom: 18,
        paddingHorizontal: 18,
        alignItems: 'center',
        marginBottom: 14,
        overflow: 'hidden',
        shadowColor: '#1A2238',
        shadowOpacity: 0.08,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    avatarRing: {
        width: 108,
        height: 108,
        borderRadius: 54,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    avatarRingGradient: {
        width: 108,
        height: 108,
        borderRadius: 54,
        padding: 3,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInner: {
        width: '100%',
        height: '100%',
        borderRadius: 52,
        backgroundColor: '#F5F7FB',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    avatarImage: { width: '100%', height: '100%' },
    avatarInitials: {
        fontFamily: 'Poppins-Bold',
        fontSize: 42,
        color: COLORS.primary,
    },
    cameraBadge: {
        position: 'absolute',
        right: 4,
        bottom: 4,
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: COLORS.primary,
        borderWidth: 2.5,
        borderColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.textDark,
        marginTop: 6,
    },
    heroSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: COLORS.textSubtle,
        marginTop: 3,
    },
    removePhotoLink: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 10,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: COLORS.pinkSoft,
    },
    removePhotoText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12.5,
        color: COLORS.pink,
    },

    /* SECTION CARD */
    sectionCard: {
        backgroundColor: COLORS.card,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 16,
        marginBottom: 12,
        gap: 12,
        shadowColor: '#1A2238',
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    sectionDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    sectionTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.textDark,
        flex: 1,
        letterSpacing: 0.2,
    },
    sectionHelp: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.textMuted,
        marginTop: -2,
        marginLeft: 2,
    },
    optionalTag: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11.5,
        color: COLORS.textSubtle,
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
        overflow: 'hidden',
    },
    countPill: {
        backgroundColor: COLORS.pinkSoft,
        paddingHorizontal: 9,
        minWidth: 24,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    countPillText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 12.5,
        color: COLORS.pink,
    },

    row: { flexDirection: 'row', gap: 12 },
    flex1: { flex: 1 },
    field: { gap: 6 },

    label: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.textDark,
        marginLeft: 2,
    },

    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.inputBg,
        borderRadius: 14,
        paddingHorizontal: 13,
        borderWidth: 1.4,
        borderColor: COLORS.inputBorder,
    },
    inputContainerFocused: {
        borderColor: COLORS.inputBorderFocus,
        backgroundColor: '#FFFFFF',
    },
    input: {
        flex: 1,
        paddingVertical: Platform.OS === 'ios' ? 14 : 11,
        paddingLeft: 9,
        fontFamily: 'Poppins-Medium',
        fontSize: 15.5,
        color: COLORS.textDark,
    },
    eyeBtn: {
        paddingHorizontal: 4,
        paddingVertical: 4,
    },
    textareaContainer: {
        borderRadius: 14,
        paddingVertical: 10,
        alignItems: 'flex-start',
    },
    textarea: { minHeight: 96, paddingLeft: 4 },
    counterRow: {
        alignItems: 'flex-end',
        marginTop: -4,
    },
    counterText: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textSubtle,
    },

    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: COLORS.bannerBg,
        borderRadius: 12,
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: COLORS.bannerBorder,
    },
    bannerIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    bannerText: {
        flex: 1,
        fontFamily: 'Poppins-Regular',
        fontSize: 11.5,
        color: COLORS.bannerText,
        lineHeight: 16,
    },

    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: COLORS.chipBg,
        borderWidth: 1.2,
        borderColor: COLORS.chipBorder,
    },
    chipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.textMuted,
    },
    customChip: {
        backgroundColor: COLORS.primarySoft,
        borderColor: COLORS.primary,
        borderStyle: 'dashed',
    },

    customInterestRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    customInterestInput: {
        flex: 1,
    },
    addChipBtn: {
        borderRadius: 14,
        shadowColor: COLORS.primary,
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    addChipBtnInner: {
        width: 46,
        height: 46,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },

    ctaShadow: {
        marginTop: 4,
        borderRadius: 999,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.3,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
    },
    ctaPressed: { transform: [{ scale: 0.98 }], shadowOpacity: 0.18 },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 16,
        borderRadius: 999,
    },
    ctaText: {
        color: '#FFFFFF',
        fontFamily: 'Poppins-Bold',
        fontSize: 17.5,
        letterSpacing: 0.3,
    },
    footerNote: {
        textAlign: 'center',
        marginTop: 12,
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textSubtle,
    },
})

export default AddPatient
