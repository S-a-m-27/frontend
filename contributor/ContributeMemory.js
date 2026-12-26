import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    StatusBar,
    Image,
    ScrollView,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { launchImageLibrary } from 'react-native-image-picker'

import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#EEF6FF',
    bgBottom: '#F8FAFC',
    text: '#0F172A',
    muted: '#475569',
    subtle: '#64748B',
    card: '#FFFFFF',
    border: '#E5ECF3',
    primary: '#8E1CCF',
    primarySoft: '#F3E8FB',
    cyan: '#1AA7C9',
    inputBg: '#F5F7FB',
    success: '#16A34A',
    danger: '#DC2626',
    amber: '#CA7500',
    amberSoft: '#FEF3C7',
}

function humanize(slug) {
    return String(slug || '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase())
}

function makeImageId() {
    return `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function ContributeMemory({ navigation }) {
    const [email, setEmail] = useState('')
    const [topicLabel, setTopicLabel] = useState('')
    const [bundleLabel, setBundleLabel] = useState('')
    const [bundleDescription, setBundleDescription] = useState('')

    /** Pricing toggle and inputs for the whole bundle. */
    const [isFree, setIsFree] = useState(true)
    const [priceText, setPriceText] = useState('')
    const [currency, setCurrency] = useState('USD')

    /** Each entry: { id, uri, fileName, type, title, description, location } */
    const [images, setImages] = useState([])

    const [topics, setTopics] = useState([])
    const [topicsLoading, setTopicsLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [doneMessage, setDoneMessage] = useState('')

    const loadTopics = useCallback(async () => {
        try {
            setTopicsLoading(true)
            const res = await fetch(`${API_BASE}/memory/contribute/topics`)
            const data = await res.json().catch(() => ({}))
            if (res.ok && Array.isArray(data?.topics)) {
                setTopics(data.topics)
            } else {
                setTopics([])
            }
        } catch {
            setTopics([])
        } finally {
            setTopicsLoading(false)
        }
    }, [])

    useEffect(() => {
        loadTopics()
    }, [loadTopics])

    const activeTopicBundles = useMemo(() => {
        const norm = topicLabel.trim().toLowerCase()
        if (!norm) return []
        const match = topics.find((t) => (t.slug || '').toLowerCase() === norm)
        return match ? match.bundles || [] : []
    }, [topicLabel, topics])

    const isExistingBundle = useMemo(() => {
        const bn = bundleLabel.trim().toLowerCase()
        if (!bn) return false
        return activeTopicBundles.some((b) => b.toLowerCase() === bn)
    }, [bundleLabel, activeTopicBundles])

    const pickImages = async () => {
        try {
            const res = await launchImageLibrary({
                mediaType: 'photo',
                quality: 0.85,
                selectionLimit: 0,
            })
            if (res?.didCancel) return
            const assets = Array.isArray(res?.assets) ? res.assets : []
            if (!assets.length) return
            const additions = assets
                .filter((a) => a?.uri)
                .map((asset, idx) => ({
                    id: makeImageId(),
                    uri: asset.uri,
                    fileName:
                        asset.fileName ||
                        `contribution_${Date.now()}_${idx}.jpg`,
                    type: asset.type || 'image/jpeg',
                    title: '',
                    description: '',
                    location: '',
                }))
            setImages((cur) => [...cur, ...additions])
        } catch (e) {
            Alert.alert('Photo error', e?.message || 'Could not pick image')
        }
    }

    const updateImageField = (id, field, value) => {
        setImages((cur) =>
            cur.map((img) => (img.id === id ? { ...img, [field]: value } : img)),
        )
    }

    const removeImage = (id) => {
        setImages((cur) => cur.filter((img) => img.id !== id))
    }

    const resetForm = () => {
        setBundleDescription('')
        setImages([])
        setPriceText('')
        setIsFree(true)
        setDoneMessage('')
    }

    const submit = async () => {
        const cleanEmail = email.trim()
        const cleanTopic = topicLabel.trim()
        const cleanBundle = bundleLabel.trim()
        if (!cleanEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
            return Alert.alert('Email', 'Please enter a valid email address.')
        }
        if (!cleanTopic) {
            return Alert.alert(
                'Topic',
                'Please type or pick a topic (e.g. war, cars, landmark).',
            )
        }
        if (!cleanBundle) {
            return Alert.alert(
                'Bundle',
                'Please type or pick a bundle name for this set of photos.',
            )
        }
        if (!images.length) {
            return Alert.alert(
                'Photos',
                'Please add at least one image to your bundle.',
            )
        }
        for (let i = 0; i < images.length; i += 1) {
            if (!images[i].title.trim()) {
                return Alert.alert(
                    'Title needed',
                    `Image #${i + 1} is missing a short title.`,
                )
            }
        }

        let priceCents = 0
        if (!isFree) {
            const n = Number(priceText.replace(',', '.'))
            if (!Number.isFinite(n) || n <= 0) {
                return Alert.alert(
                    'Price',
                    'Enter a price greater than 0, or switch the bundle to free.',
                )
            }
            priceCents = Math.round(n * 100)
        }

        const meta = images.map((img) => ({
            title: img.title.trim(),
            description: img.description.trim() || undefined,
            location: img.location.trim() || undefined,
        }))

        const form = new FormData()
        form.append('contributor_email', cleanEmail)
        form.append('library_topic', cleanTopic)
        form.append('library_collection_slug', cleanBundle)
        if (bundleDescription.trim()) {
            form.append('bundle_description', bundleDescription.trim())
        }
        form.append('is_free', isFree ? 'true' : 'false')
        form.append('price_cents', String(priceCents))
        form.append('currency', (currency || 'USD').toUpperCase())
        form.append('images_metadata', JSON.stringify(meta))
        images.forEach((img) => {
            form.append('files', {
                uri: img.uri,
                name: img.fileName,
                type: img.type,
            })
        })

        try {
            setSubmitting(true)
            const res = await fetch(`${API_BASE}/memory/contribute`, {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: form,
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(
                    Array.isArray(data?.detail)
                        ? data.detail.map((d) => d.msg || d).join(', ')
                        : data?.detail || 'Upload failed',
                )
            }
            const fallback =
                `Thanks! Your bundle of ${data.image_count} photo(s) was sent ` +
                `for review and will appear in “${humanize(
                    data.library_topic,
                )} · ${humanize(
                    data.library_collection_slug,
                )}” once an admin approves it.`
            setDoneMessage(data?.message || fallback)
            loadTopics()
        } catch (e) {
            Alert.alert('Upload failed', e?.message || 'Try again')
        } finally {
            setSubmitting(false)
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
                <View style={styles.header}>
                    <Pressable
                        onPress={() => navigation.goBack()}
                        style={({ pressed }) => [
                            styles.iconBtn,
                            pressed && { opacity: 0.85 },
                        ]}
                        hitSlop={10}
                    >
                        <Feather name="arrow-left" size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Contribute a bundle</Text>
                    <View style={{ width: 42 }} />
                </View>

                <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.heroCard}>
                            <MaterialIcon
                                name="image-multiple-outline"
                                size={28}
                                color={COLORS.primary}
                            />
                            <Text style={styles.heroTitle}>
                                Build a memory bundle
                            </Text>
                            <Text style={styles.heroBody}>
                                No account needed. Add your email so we can
                                credit you, then describe the bundle, set its
                                price (or keep it free), and attach as many
                                photos as you like — each with its own short
                                title. An admin reviews every submission before
                                it appears in the library.
                            </Text>
                        </View>

                        {doneMessage ? (
                            <View style={styles.doneCard}>
                                <Feather
                                    name="check-circle"
                                    size={20}
                                    color={COLORS.success}
                                />
                                <Text style={styles.doneText}>{doneMessage}</Text>
                                <Pressable
                                    onPress={resetForm}
                                    style={({ pressed }) => [
                                        styles.doneBtn,
                                        pressed && { opacity: 0.9 },
                                    ]}
                                >
                                    <Text style={styles.doneBtnText}>
                                        Send another bundle
                                    </Text>
                                </Pressable>
                            </View>
                        ) : null}

                        <View style={styles.field}>
                            <Text style={styles.label}>Your email</Text>
                            <TextInput
                                value={email}
                                onChangeText={setEmail}
                                placeholder="you@example.com"
                                placeholderTextColor="#94A3B8"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                style={styles.input}
                            />
                            <Text style={styles.helper}>
                                Used only to credit your contribution and
                                contact you if needed.
                            </Text>
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Topic</Text>
                            <TextInput
                                value={topicLabel}
                                onChangeText={setTopicLabel}
                                placeholder="e.g. war, cars, landmark"
                                placeholderTextColor="#94A3B8"
                                style={styles.input}
                                autoCapitalize="none"
                            />
                            {topicsLoading ? (
                                <View style={styles.chipsRow}>
                                    <ActivityIndicator
                                        size="small"
                                        color={COLORS.primary}
                                    />
                                </View>
                            ) : topics.length > 0 ? (
                                <View style={styles.chipsRow}>
                                    {topics.map((t) => (
                                        <Pressable
                                            key={t.slug}
                                            onPress={() => {
                                                setTopicLabel(t.slug)
                                                setBundleLabel('')
                                            }}
                                            style={({ pressed }) => [
                                                styles.chip,
                                                topicLabel
                                                    .trim()
                                                    .toLowerCase() ===
                                                    (t.slug || '').toLowerCase() &&
                                                    styles.chipActive,
                                                pressed && { opacity: 0.9 },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    topicLabel
                                                        .trim()
                                                        .toLowerCase() ===
                                                        (t.slug || '')
                                                            .toLowerCase() &&
                                                        styles.chipTextActive,
                                                ]}
                                            >
                                                {humanize(t.slug)}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            ) : null}
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Bundle name</Text>
                            <TextInput
                                value={bundleLabel}
                                onChangeText={setBundleLabel}
                                placeholder="e.g. naked bikes, vintage cars"
                                placeholderTextColor="#94A3B8"
                                style={styles.input}
                                autoCapitalize="none"
                            />
                            {activeTopicBundles.length > 0 ? (
                                <View style={styles.chipsRow}>
                                    {activeTopicBundles.map((b) => (
                                        <Pressable
                                            key={b}
                                            onPress={() => setBundleLabel(b)}
                                            style={({ pressed }) => [
                                                styles.chip,
                                                bundleLabel
                                                    .trim()
                                                    .toLowerCase() ===
                                                    b.toLowerCase() &&
                                                    styles.chipActive,
                                                pressed && { opacity: 0.9 },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    bundleLabel
                                                        .trim()
                                                        .toLowerCase() ===
                                                        b.toLowerCase() &&
                                                        styles.chipTextActive,
                                                ]}
                                            >
                                                {humanize(b)}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            ) : null}
                            {isExistingBundle ? (
                                <View style={styles.noticeRow}>
                                    <Feather
                                        name="info"
                                        size={13}
                                        color={COLORS.amber}
                                    />
                                    <Text style={styles.noticeText}>
                                        This bundle already exists. Your photos
                                        will be added to it. The original
                                        bundle's price is kept; the price set
                                        below is ignored.
                                    </Text>
                                </View>
                            ) : null}
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>
                                Bundle description{' '}
                                <Text style={styles.labelOptional}>
                                    (optional)
                                </Text>
                            </Text>
                            <TextInput
                                value={bundleDescription}
                                onChangeText={setBundleDescription}
                                placeholder="What ties these photos together?"
                                placeholderTextColor="#94A3B8"
                                style={styles.textarea}
                                multiline
                            />
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>Pricing</Text>
                            <View style={styles.toggleRow}>
                                <Pressable
                                    onPress={() => setIsFree(true)}
                                    style={({ pressed }) => [
                                        styles.toggleBtn,
                                        isFree && styles.toggleBtnOn,
                                        pressed && { opacity: 0.9 },
                                    ]}
                                >
                                    <Feather
                                        name="gift"
                                        size={14}
                                        color={
                                            isFree
                                                ? '#FFFFFF'
                                                : COLORS.primary
                                        }
                                    />
                                    <Text
                                        style={[
                                            styles.toggleTxt,
                                            isFree && styles.toggleTxtOn,
                                        ]}
                                    >
                                        Free
                                    </Text>
                                </Pressable>
                                <Pressable
                                    onPress={() => setIsFree(false)}
                                    style={({ pressed }) => [
                                        styles.toggleBtn,
                                        !isFree && styles.toggleBtnOn,
                                        pressed && { opacity: 0.9 },
                                    ]}
                                >
                                    <Feather
                                        name="tag"
                                        size={14}
                                        color={
                                            !isFree
                                                ? '#FFFFFF'
                                                : COLORS.primary
                                        }
                                    />
                                    <Text
                                        style={[
                                            styles.toggleTxt,
                                            !isFree && styles.toggleTxtOn,
                                        ]}
                                    >
                                        Paid
                                    </Text>
                                </Pressable>
                            </View>
                            {!isFree ? (
                                <View style={styles.priceRow}>
                                    <View style={styles.priceField}>
                                        <Text style={styles.priceLabel}>
                                            Price
                                        </Text>
                                        <TextInput
                                            value={priceText}
                                            onChangeText={setPriceText}
                                            placeholder="4.99"
                                            placeholderTextColor="#94A3B8"
                                            keyboardType="decimal-pad"
                                            style={styles.input}
                                        />
                                    </View>
                                    <View
                                        style={[
                                            styles.priceField,
                                            { maxWidth: 110 },
                                        ]}
                                    >
                                        <Text style={styles.priceLabel}>
                                            Currency
                                        </Text>
                                        <TextInput
                                            value={currency}
                                            onChangeText={(t) =>
                                                setCurrency(
                                                    t
                                                        .toUpperCase()
                                                        .replace(
                                                            /[^A-Z]/g,
                                                            '',
                                                        )
                                                        .slice(0, 3),
                                                )
                                            }
                                            placeholder="USD"
                                            placeholderTextColor="#94A3B8"
                                            autoCapitalize="characters"
                                            style={styles.input}
                                        />
                                    </View>
                                </View>
                            ) : null}
                            <Text style={styles.helper}>
                                {isFree
                                    ? 'Bundle will be visible to all patients at no cost.'
                                    : 'Caretakers pay this amount to unlock the bundle for a patient.'}
                            </Text>
                        </View>

                        <View style={styles.field}>
                            <View style={styles.imagesHeader}>
                                <Text style={styles.label}>
                                    Photos ({images.length})
                                </Text>
                                <Pressable
                                    onPress={pickImages}
                                    style={({ pressed }) => [
                                        styles.addPhotoBtn,
                                        pressed && { opacity: 0.9 },
                                    ]}
                                >
                                    <Feather
                                        name="plus"
                                        size={14}
                                        color={COLORS.primary}
                                    />
                                    <Text style={styles.addPhotoBtnTxt}>
                                        Add photos
                                    </Text>
                                </Pressable>
                            </View>

                            {images.length === 0 ? (
                                <Pressable
                                    onPress={pickImages}
                                    style={({ pressed }) => [
                                        styles.photoPicker,
                                        pressed && { opacity: 0.92 },
                                    ]}
                                >
                                    <Feather
                                        name="image"
                                        size={28}
                                        color={COLORS.primary}
                                    />
                                    <Text style={styles.photoPickerText}>
                                        Tap to pick one or more photos
                                    </Text>
                                    <Text style={styles.photoPickerHint}>
                                        JPG, PNG or WEBP · up to 12 MB each
                                    </Text>
                                </Pressable>
                            ) : (
                                images.map((img, idx) => (
                                    <View
                                        key={img.id}
                                        style={styles.imageCard}
                                    >
                                        <View style={styles.imageCardTop}>
                                            <Image
                                                source={{ uri: img.uri }}
                                                style={styles.imageThumb}
                                                resizeMode="cover"
                                            />
                                            <View style={styles.imageMetaCol}>
                                                <Text
                                                    style={styles.imageIndex}
                                                >
                                                    Photo {idx + 1}
                                                </Text>
                                                <Pressable
                                                    onPress={() =>
                                                        removeImage(img.id)
                                                    }
                                                    style={({ pressed }) => [
                                                        styles.removeBtn,
                                                        pressed && {
                                                            opacity: 0.85,
                                                        },
                                                    ]}
                                                >
                                                    <Feather
                                                        name="trash-2"
                                                        size={13}
                                                        color={COLORS.danger}
                                                    />
                                                    <Text
                                                        style={
                                                            styles.removeBtnTxt
                                                        }
                                                    >
                                                        Remove
                                                    </Text>
                                                </Pressable>
                                            </View>
                                        </View>

                                        <Text style={styles.subLabel}>
                                            Title
                                        </Text>
                                        <TextInput
                                            value={img.title}
                                            onChangeText={(t) =>
                                                updateImageField(
                                                    img.id,
                                                    'title',
                                                    t,
                                                )
                                            }
                                            placeholder="e.g. Desert Interceptor"
                                            placeholderTextColor="#94A3B8"
                                            style={styles.input}
                                        />
                                        <Text style={styles.subLabel}>
                                            Description{' '}
                                            <Text
                                                style={styles.labelOptional}
                                            >
                                                (optional)
                                            </Text>
                                        </Text>
                                        <TextInput
                                            value={img.description}
                                            onChangeText={(t) =>
                                                updateImageField(
                                                    img.id,
                                                    'description',
                                                    t,
                                                )
                                            }
                                            placeholder="What is happening in the photo?"
                                            placeholderTextColor="#94A3B8"
                                            style={styles.textareaSm}
                                            multiline
                                        />
                                        <Text style={styles.subLabel}>
                                            Location{' '}
                                            <Text
                                                style={styles.labelOptional}
                                            >
                                                (optional)
                                            </Text>
                                        </Text>
                                        <TextInput
                                            value={img.location}
                                            onChangeText={(t) =>
                                                updateImageField(
                                                    img.id,
                                                    'location',
                                                    t,
                                                )
                                            }
                                            placeholder="e.g. Mojave Desert, USA"
                                            placeholderTextColor="#94A3B8"
                                            style={styles.input}
                                        />
                                    </View>
                                ))
                            )}
                        </View>

                        <Pressable
                            onPress={submit}
                            disabled={submitting}
                            style={({ pressed }) => [
                                styles.cta,
                                pressed && !submitting && { opacity: 0.92 },
                                submitting && { opacity: 0.7 },
                            ]}
                        >
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.ctaInner}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Feather
                                            name="upload"
                                            size={18}
                                            color="#FFFFFF"
                                        />
                                        <Text style={styles.ctaText}>
                                            Send bundle for review
                                        </Text>
                                    </>
                                )}
                            </LinearGradient>
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 18 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 6,
        marginBottom: 4,
    },
    iconBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: COLORS.card,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.text,
    },
    scroll: { paddingBottom: 32 },
    heroCard: {
        backgroundColor: COLORS.card,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 16,
        gap: 8,
        marginBottom: 14,
    },
    heroTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 17,
        color: COLORS.text,
    },
    heroBody: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13.5,
        color: COLORS.muted,
        lineHeight: 20,
    },
    doneCard: {
        backgroundColor: '#ECFDF5',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#BBF7D0',
        padding: 14,
        gap: 8,
        marginBottom: 14,
        alignItems: 'flex-start',
    },
    doneText: {
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: '#065F46',
        lineHeight: 21,
    },
    doneBtn: {
        marginTop: 4,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: COLORS.success,
    },
    doneBtnText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: '#FFFFFF',
    },
    field: { marginBottom: 14, gap: 6 },
    label: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.text,
    },
    labelOptional: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.subtle,
    },
    subLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.muted,
        marginTop: 6,
    },
    helper: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.subtle,
        lineHeight: 17,
    },
    input: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 1.2,
        borderColor: COLORS.border,
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 12 : 9,
        fontFamily: 'Poppins-Medium',
        fontSize: 14.5,
        color: COLORS.text,
    },
    textarea: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 1.2,
        borderColor: COLORS.border,
        paddingHorizontal: 12,
        paddingVertical: 10,
        minHeight: 100,
        textAlignVertical: 'top',
        fontFamily: 'Poppins-Medium',
        fontSize: 14.5,
        color: COLORS.text,
    },
    textareaSm: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 1.2,
        borderColor: COLORS.border,
        paddingHorizontal: 12,
        paddingVertical: 10,
        minHeight: 72,
        textAlignVertical: 'top',
        fontFamily: 'Poppins-Medium',
        fontSize: 14,
        color: COLORS.text,
    },
    chipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 4,
    },
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: COLORS.inputBg,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    chipActive: {
        backgroundColor: COLORS.primarySoft,
        borderColor: COLORS.primary,
    },
    chipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.muted,
    },
    chipTextActive: {
        color: COLORS.primary,
    },
    noticeRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
        marginTop: 6,
        backgroundColor: COLORS.amberSoft,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: 'rgba(202,117,0,0.35)',
    },
    noticeText: {
        flex: 1,
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: '#92400E',
        lineHeight: 17,
    },
    toggleRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 4,
    },
    toggleBtn: {
        flex: 1,
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1.4,
        borderColor: COLORS.primary,
        backgroundColor: COLORS.card,
    },
    toggleBtnOn: {
        backgroundColor: COLORS.primary,
    },
    toggleTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.primary,
    },
    toggleTxtOn: {
        color: '#FFFFFF',
    },
    priceRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 4,
    },
    priceField: {
        flex: 1,
        gap: 4,
    },
    priceLabel: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.muted,
    },
    imagesHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    addPhotoBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: COLORS.primarySoft,
    },
    addPhotoBtnTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.primary,
    },
    photoPicker: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 14,
        borderWidth: 1.4,
        borderColor: COLORS.border,
        borderStyle: 'dashed',
        paddingVertical: 26,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    photoPickerText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: COLORS.primary,
    },
    photoPickerHint: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.subtle,
    },
    imageCard: {
        backgroundColor: COLORS.card,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        marginTop: 10,
        gap: 4,
    },
    imageCardTop: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 4,
    },
    imageThumb: {
        width: 78,
        height: 78,
        borderRadius: 12,
        backgroundColor: COLORS.inputBg,
    },
    imageMetaCol: {
        flex: 1,
        justifyContent: 'space-between',
        alignItems: 'flex-end',
    },
    imageIndex: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.primary,
        backgroundColor: COLORS.primarySoft,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    removeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#FEE2E2',
    },
    removeBtnTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.danger,
    },
    cta: {
        marginTop: 6,
        borderRadius: 16,
        overflow: 'hidden',
        elevation: 3,
    },
    ctaInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 16,
    },
    ctaText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: '#FFFFFF',
    },
})

export default ContributeMemory
