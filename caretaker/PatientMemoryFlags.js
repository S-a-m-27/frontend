import React, { useCallback, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    FlatList,
    Image,
    ActivityIndicator,
    Alert,
    RefreshControl,
    StatusBar,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import { useFocusEffect } from '@react-navigation/native'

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
    danger: '#B91C1C',
}

const imageUri = (path) => {
    if (!path) return null
    if (String(path).startsWith('http')) return path
    return `${API_BASE}/${String(path).replace(/^\/+/, '')}`
}

function PatientMemoryFlags({ navigation, route }) {
    const caretakerEmail = route.params?.caretakerEmail || ''
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [clearingId, setClearingId] = useState(null)

    const load = useCallback(async () => {
        if (!caretakerEmail) {
            setRows([])
            setLoading(false)
            return
        }
        try {
            const res = await fetch(
                `${API_BASE}/memory/caretaker/patient-memory-flags?email=${encodeURIComponent(
                    caretakerEmail,
                )}`,
                { headers: { Accept: 'application/json' } },
            )
            const data = await res.json().catch(() => [])
            if (!res.ok) {
                throw new Error(data?.detail || 'Could not load flags')
            }
            setRows(Array.isArray(data) ? data : [])
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not load')
            setRows([])
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [caretakerEmail])

    useFocusEffect(
        useCallback(() => {
            setLoading(true)
            load()
        }, [load]),
    )

    const clearFlag = (item) => {
        Alert.alert(
            'Clear this flag?',
            'Only clear if you and the patient (or their clinician) agree it is safe for them to see this image again in training. Clearing brings the memory back into training and quiz. The file is not deleted by this action — remove or edit it in the library if it should stay hidden.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Clear flag',
                    onPress: async () => {
                        setClearingId(item.flag_id)
                        try {
                            const res = await fetch(
                                `${API_BASE}/memory/caretaker/patient-memory-flags/${item.flag_id}?email=${encodeURIComponent(
                                    caretakerEmail,
                                )}`,
                                { method: 'DELETE', headers: { Accept: 'application/json' } },
                            )
                            const data = await res.json().catch(() => ({}))
                            if (!res.ok) {
                                throw new Error(data?.detail || 'Could not clear')
                            }
                            setRows((prev) => prev.filter((r) => r.flag_id !== item.flag_id))
                        } catch (e) {
                            Alert.alert('Error', e?.message || 'Try again')
                        } finally {
                            setClearingId(null)
                        }
                    },
                },
            ],
        )
    }

    const renderItem = ({ item }) => {
        const uri = imageUri(item.file_path)
        const cap =
            (item.library_type || '').toLowerCase() === 'personal' &&
            (item.related_person_name || '').trim()
                ? item.related_person_name.trim()
                : (item.memory_title || '').trim() || 'Memory'
        return (
            <View style={styles.card}>
                <View style={styles.cardRow}>
                    {uri ? (
                        <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
                    ) : (
                        <View style={[styles.thumb, styles.thumbPh]} />
                    )}
                    <View style={styles.cardBody}>
                        <Text style={styles.patientName}>{item.patient_name}</Text>
                        <Text style={styles.meta} numberOfLines={2}>
                            {cap}
                            {item.library_type
                                ? ` · ${item.library_type === 'generic' ? 'Library' : 'Personal'}`
                                : ''}
                        </Text>
                        {item.patient_note ? (
                            <Text style={styles.note} numberOfLines={4}>
                                Patient note: {item.patient_note}
                            </Text>
                        ) : null}
                        <Text style={styles.date}>
                            Flagged for safety{' '}
                            {item.created_at
                                ? new Date(item.created_at).toLocaleString()
                                : ''}
                        </Text>
                    </View>
                </View>
                <Pressable
                    onPress={() => clearFlag(item)}
                    disabled={clearingId === item.flag_id}
                    style={({ pressed }) => [
                        styles.clearBtn,
                        pressed && { opacity: 0.88 },
                        clearingId === item.flag_id && { opacity: 0.6 },
                    ]}
                >
                    {clearingId === item.flag_id ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                        <>
                            <Feather name="check-circle" size={18} color="#FFFFFF" />
                            <Text style={styles.clearBtnText}>Clear flag (safe to show again)</Text>
                        </>
                    )}
                </Pressable>
            </View>
        )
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
                        style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.85 }]}
                        hitSlop={10}
                    >
                        <Feather name="arrow-left" size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.title}>Comfort & safety flags</Text>
                    <View style={{ width: 40 }} />
                </View>
                <Text style={styles.subtitle}>
                    Patients may flag images that feel distressing or triggering — for
                    example PTSD-related reactions during memory training. Each item shows
                    who flagged it and the image. Nothing is deleted automatically; use this
                    list to respond clinically, then clear the flag only when re-exposure is
                    appropriate, or remove/edit the memory in the library if it should stay
                    hidden.
                </Text>
                {loading ? (
                    <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 32 }} />
                ) : (
                    <FlatList
                        data={rows}
                        keyExtractor={(it) => String(it.flag_id)}
                        renderItem={renderItem}
                        contentContainerStyle={styles.list}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={() => {
                                    setRefreshing(true)
                                    load()
                                }}
                                tintColor={COLORS.primary}
                            />
                        }
                        ListEmptyComponent={
                            <Text style={styles.empty}>No open flags right now.</Text>
                        }
                    />
                )}
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    safe: { flex: 1, paddingHorizontal: 16 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    iconBtn: { padding: 8 },
    title: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.text,
    },
    subtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.muted,
        lineHeight: 19,
        marginBottom: 12,
    },
    list: { paddingBottom: 32, gap: 12 },
    empty: {
        textAlign: 'center',
        marginTop: 40,
        fontFamily: 'Poppins-Medium',
        color: COLORS.muted,
        fontSize: 15,
    },
    card: {
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginBottom: 12,
    },
    cardRow: { flexDirection: 'row', gap: 12 },
    thumb: {
        width: 88,
        height: 88,
        borderRadius: 12,
        backgroundColor: '#E2E8F0',
    },
    thumbPh: { alignItems: 'center', justifyContent: 'center' },
    cardBody: { flex: 1, minWidth: 0 },
    patientName: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.text,
    },
    meta: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.muted,
        marginTop: 2,
    },
    note: {
        fontFamily: 'Poppins-Medium',
        fontSize: 13,
        color: COLORS.text,
        marginTop: 8,
        fontStyle: 'italic',
    },
    date: {
        fontFamily: 'Poppins-Regular',
        fontSize: 11,
        color: COLORS.muted,
        marginTop: 6,
    },
    clearBtn: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: COLORS.primary,
        paddingVertical: 12,
        borderRadius: 12,
    },
    clearBtnText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: '#FFFFFF',
    },
})

export default PatientMemoryFlags
