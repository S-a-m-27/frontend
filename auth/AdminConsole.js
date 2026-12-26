import React, { useCallback, useMemo, useState } from 'react'
import {
    View,
    Text,
    Pressable,
    StyleSheet,
    ScrollView,
    StatusBar,
    ActivityIndicator,
    RefreshControl,
    Alert,
    Platform,
    Image,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Feather from 'react-native-vector-icons/Feather'
import MaterialIcon from 'react-native-vector-icons/MaterialCommunityIcons'
import { useFocusEffect } from '@react-navigation/native'

import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#C8DCF0',
    bgMid: '#DDE8F6',
    bgBottom: '#EEF4FB',
    card: '#FFFFFF',
    cardSoft: '#FAFBFF',
    textDark: '#0B1220',
    textMuted: '#475569',
    textSubtle: '#64748B',
    divider: '#E8EEF5',
    avatarBg: '#F4F6FA',
    primary: '#8E1CCF',
    primaryDeep: '#6B12A3',
    cyan: '#1AA7C9',
    cyanDeep: '#0F8BA8',
    online: '#16A34A',
    statPurpleTint: '#F5EDFC',
    statCyanTint: '#E8F7FA',
    statAmberTint: '#FFF7E8',
    amber: '#CA7500',
    gold: '#C9A227',
    sheetLine: 'rgba(15, 23, 42, 0.06)',
    shadow: '#1A2238',
}

const GRAD = {
    brand: [COLORS.primary, '#A855E8', COLORS.cyan],
    heroMesh: ['rgba(142,28,207,0.07)', 'rgba(26,167,201,0.05)'],
    statA: [COLORS.primary, '#9D4EDD'],
    statB: [COLORS.amber, '#E8953A'],
    statC: [COLORS.cyan, '#38B8D4'],
    stripe: [COLORS.primary, COLORS.cyan],
}

function money(cents, cur) {
    const n = (Number(cents) || 0) / 100
    return `${n.toFixed(2)} ${cur || 'USD'}`
}

function fmtTime(iso) {
    if (!iso) return '—'
    try {
        return new Date(iso).toLocaleString()
    } catch {
        return iso
    }
}

function todayLabel() {
    try {
        return new Date().toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
        })
    } catch {
        return ''
    }
}

function humanizeSlug(slug) {
    return String(slug || '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase())
}

function absMediaUrl(relPath) {
    if (!relPath) return null
    if (/^https?:\/\//i.test(relPath)) return relPath
    const base = (API_BASE || '').replace(/\/+$/, '')
    const tail = String(relPath).replace(/^\/+/, '')
    return `${base}/${tail}`
}

/**
 * Gradient rim around children. Do not use flex:1 on the inner clip — inside
 * ScrollView/cards it stretches vertically and looks like a giant purple bar.
 */
function GradientBorder({
    children,
    colors,
    style,
    borderRadius = 22,
    padding = 1.5,
    /** When the outer gradient is flex:1 in a row, inner should span its width */
    stretchWidth = false,
}) {
    return (
        <LinearGradient
            colors={colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[{ borderRadius, padding }, style]}
        >
            <View
                style={[
                    { borderRadius: borderRadius - padding, overflow: 'hidden' },
                    stretchWidth ? { width: '100%' } : null,
                ]}
            >
                {children}
            </View>
        </LinearGradient>
    )
}

function SectionHeader({ icon, title, subtitle, count, stripeColors = GRAD.stripe }) {
    return (
        <View style={styles.sectionHeaderBlock}>
            <View style={styles.sectionHeaderTop}>
                <LinearGradient
                    colors={['rgba(142,28,207,0.12)', 'rgba(26,167,201,0.08)']}
                    style={styles.sectionIconWrap}
                >
                    <MaterialIcon name={icon} size={20} color={COLORS.primary} />
                </LinearGradient>
                <View style={styles.sectionTitleCol}>
                    <Text style={styles.sectionTitle}>{title}</Text>
                    {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
                </View>
                {count != null && count > 0 ? (
                    <LinearGradient
                        colors={stripeColors}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.sectionBadgeGrad}
                    >
                        <Text style={styles.sectionBadgeText}>{count}</Text>
                    </LinearGradient>
                ) : null}
            </View>
            <View style={styles.sectionHairline} />
        </View>
    )
}

function EmptyBlock({ icon, title, body }) {
    return (
        <View style={styles.emptyBlock}>
            <GradientBorder colors={GRAD.statA} borderRadius={48} padding={2} style={styles.emptyRing}>
                <View style={styles.emptyInner}>
                    <LinearGradient
                        colors={['#FFFFFF', COLORS.statPurpleTint]}
                        style={StyleSheet.absoluteFill}
                    />
                    <MaterialIcon name={icon} size={34} color={COLORS.primary} />
                </View>
            </GradientBorder>
            <Text style={styles.emptyTitle}>{title}</Text>
            <Text style={styles.emptyBody}>{body}</Text>
        </View>
    )
}

function StatBento({ icon, label, value, gradColors, tintBg }) {
    return (
        <GradientBorder
            colors={gradColors}
            borderRadius={18}
            padding={1}
            style={styles.bentoOuter}
            stretchWidth
        >
            <View style={[styles.bentoInner, { backgroundColor: tintBg }]}>
                <LinearGradient colors={gradColors} style={styles.bentoIconDisc}>
                    <MaterialIcon name={icon} size={18} color="#FFFFFF" />
                </LinearGradient>
                <Text style={styles.bentoLabel}>{label}</Text>
                <Text style={styles.bentoValue} numberOfLines={1}>
                    {value}
                </Text>
            </View>
        </GradientBorder>
    )
}

export default function AdminConsole({ navigation, route }) {
    const adminKey = route?.params?.user?.accessToken || ''
    const adminEmail = route?.params?.user?.userEmail || ''

    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [busyId, setBusyId] = useState(null)
    const [wallet, setWallet] = useState(null)
    const [pending, setPending] = useState([])
    /** Pending contributor uploads awaiting admin moderation. */
    const [contribPending, setContribPending] = useState([])
    /** Per-row busy state for contribution approve/reject calls. */
    const [contribBusyId, setContribBusyId] = useState(null)
    /** Unread-only list (for inbox count + default list). */
    const [notifsUnread, setNotifsUnread] = useState([])
    /** All notifications (read + unread), up to API limit. */
    const [notifsAll, setNotifsAll] = useState([])
    /** When true, UI shows unread list; when false, shows `notifsAll`. */
    const [notifsFilterUnreadOnly, setNotifsFilterUnreadOnly] = useState(true)
    const [ledger, setLedger] = useState([])
    const [notifBusyId, setNotifBusyId] = useState(null)

    const headers = { Accept: 'application/json' }
    if (adminKey) headers.Authorization = `Bearer ${adminKey}`

    const displayNotifs = notifsFilterUnreadOnly ? notifsUnread : notifsAll

    const balances = wallet?.balances || []
    const walletTotalCents = useMemo(
        () => balances.reduce((s, b) => s + (Number(b.balance_cents) || 0), 0),
        [balances],
    )
    const primaryCurrency = balances[0]?.currency || 'USD'

    const api = async (path, options = {}) => {
        const { method = 'GET', body } = options
        const init = {
            method,
            headers: { ...headers },
        }
        if (body !== undefined) {
            init.headers['Content-Type'] = 'application/json'
            init.body = JSON.stringify(body)
        }
        const res = await fetch(`${API_BASE}${path}`, init)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
            const d = data?.detail
            const msg = Array.isArray(d)
                ? d.map((x) => x.msg || x).join(', ')
                : d || res.statusText
            throw new Error(msg || 'Request failed')
        }
        return data
    }

    const load = useCallback(async () => {
        if (!adminKey) {
            Alert.alert('Session', 'Missing admin session. Please sign in again.')
            navigation.replace('LoginScreen')
            return
        }
        try {
            const [w, p, nu, na, l, cp] = await Promise.all([
                api('/admin/wallet'),
                api('/admin/purchases/pending'),
                api('/admin/notifications?unread_only=true'),
                api('/admin/notifications?unread_only=false'),
                api('/admin/wallet/ledger?limit=50'),
                api('/admin/contributions/pending?status=pending'),
            ])
            setWallet(w)
            setPending(Array.isArray(p) ? p : [])
            setNotifsUnread(Array.isArray(nu) ? nu : [])
            setNotifsAll(Array.isArray(na) ? na : [])
            setLedger(Array.isArray(l) ? l : [])
            setContribPending(Array.isArray(cp) ? cp : [])
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not load admin data')
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [adminKey, navigation])

    useFocusEffect(
        useCallback(() => {
            setLoading(true)
            load()
        }, [load]),
    )

    const onRefresh = () => {
        setRefreshing(true)
        load()
    }

    const approve = async (id) => {
        setBusyId(id)
        try {
            const data = await api(`/admin/purchases/${id}/approve`, { method: 'POST' })
            Alert.alert(
                'Done',
                data?.already_unlocked
                    ? 'This bundle was already unlocked.'
                    : 'Patient can now access the bundle.',
            )
            await load()
        } catch (e) {
            Alert.alert('Error', e?.message || 'Approve failed')
        } finally {
            setBusyId(null)
        }
    }

    const approveContribution = async (id) => {
        setContribBusyId(id)
        try {
            const data = await api(`/admin/contributions/${id}/approve`, {
                method: 'POST',
            })
            const count = Number(data?.image_count || 0)
            let msg = data?.already_reviewed
                ? 'This bundle was already approved.'
                : `Published ${count} photo${count === 1 ? '' : 's'} to the generic library.`
            if (data?.pricing_preserved) {
                msg += '\n\nNote: the existing bundle already had a price, so the contributor\u2019s price was ignored.'
            }
            Alert.alert('Approved', msg)
            await load()
        } catch (e) {
            Alert.alert('Error', e?.message || 'Approve failed')
        } finally {
            setContribBusyId(null)
        }
    }

    const rejectContribution = (id) => {
        Alert.alert(
            'Reject bundle?',
            'All uploaded photos in this bundle will be deleted permanently and will not appear in the library.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reject',
                    style: 'destructive',
                    onPress: async () => {
                        setContribBusyId(id)
                        try {
                            await api(`/admin/contributions/${id}/reject`, {
                                method: 'POST',
                                body: {},
                            })
                            await load()
                        } catch (e) {
                            Alert.alert(
                                'Error',
                                e?.message || 'Reject failed',
                            )
                        } finally {
                            setContribBusyId(null)
                        }
                    },
                },
            ],
        )
    }

    const markNotificationRead = async (id) => {
        setNotifBusyId(id)
        try {
            await api(`/admin/notifications/${id}/read`, { method: 'POST' })
            await load()
        } catch (e) {
            Alert.alert('Error', e?.message || 'Could not mark notification read')
        } finally {
            setNotifBusyId(null)
        }
    }

    const logout = () => {
        navigation.replace('LoginScreen')
    }

    return (
        <View style={styles.root}>
            <StatusBar
                translucent
                backgroundColor="transparent"
                barStyle="dark-content"
            />
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgMid, COLORS.bgBottom]}
                locations={[0, 0.45, 1]}
                style={StyleSheet.absoluteFill}
            />
            <View style={styles.blobTopRight}>
                <LinearGradient
                    colors={['rgba(142,28,207,0.22)', 'rgba(142,28,207,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>
            <View style={styles.blobBottomLeft}>
                <LinearGradient
                    colors={['rgba(26,167,201,0.2)', 'rgba(26,167,201,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>
            <View style={styles.blobTopLeft}>
                <LinearGradient
                    colors={['rgba(201,162,39,0.12)', 'rgba(201,162,39,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>

            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <View style={styles.header}>
                    <Pressable
                        onPress={logout}
                        style={({ pressed }) => [
                            styles.headerIconBtn,
                            pressed && styles.headerIconPressed,
                        ]}
                        hitSlop={10}
                    >
                        <Feather name="log-out" size={20} color={COLORS.textDark} />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerTitle}>Memory Jogger</Text>
                        <Text style={styles.headerSubtitle}>Admin console</Text>
                    </View>
                    <Pressable
                        onPress={load}
                        style={({ pressed }) => [
                            styles.headerIconBtn,
                            pressed && styles.headerIconPressed,
                        ]}
                        hitSlop={10}
                    >
                        <Feather name="refresh-cw" size={20} color={COLORS.cyan} />
                    </Pressable>
                </View>

                {loading ? (
                    <View style={styles.loadingWrap}>
                        <GradientBorder colors={GRAD.brand} borderRadius={40} padding={2}>
                            <View style={styles.loadingInner}>
                                <ActivityIndicator size="large" color={COLORS.primary} />
                            </View>
                        </GradientBorder>
                        <Text style={styles.loadingText}>Preparing your workspace…</Text>
                        <Text style={styles.loadingHint}>Syncing wallet, queue & ledger</Text>
                    </View>
                ) : (
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        showsVerticalScrollIndicator={false}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={onRefresh}
                                tintColor={COLORS.primary}
                                colors={[COLORS.primary, COLORS.cyan]}
                                progressViewOffset={Platform.OS === 'android' ? 0 : undefined}
                            />
                        }
                    >
                        <Text style={styles.dateRibbon}>{todayLabel()}</Text>

                        <GradientBorder colors={GRAD.brand} borderRadius={26} padding={1.5} style={styles.heroShell}>
                            <View style={styles.heroInner}>
                                <LinearGradient
                                    colors={GRAD.heroMesh}
                                    style={StyleSheet.absoluteFill}
                                />
                                <View style={styles.heroOrb} />
                                <View style={styles.heroRow}>
                                    <LinearGradient
                                        colors={[COLORS.primaryDeep, COLORS.cyanDeep]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.heroRing}
                                    >
                                        <View style={styles.heroAvatar}>
                                            <MaterialIcon
                                                name="shield-crown-outline"
                                                size={30}
                                                color="#FFFFFF"
                                            />
                                        </View>
                                    </LinearGradient>
                                    <View style={styles.heroText}>
                                        <View style={styles.heroBadgeRow}>
                                            <LinearGradient
                                                colors={[COLORS.primary, '#A855E8']}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 0 }}
                                                style={styles.premiumPill}
                                            >
                                                <MaterialIcon
                                                    name="star-four-points"
                                                    size={11}
                                                    color="#FFF9E6"
                                                />
                                                <Text style={styles.premiumPillText}>Full admin</Text>
                                            </LinearGradient>
                                        </View>
                                        <Text style={styles.heroEyebrow}>Administrator</Text>
                                        <Text style={styles.heroName} numberOfLines={1}>
                                            Control center
                                        </Text>
                                        <Text style={styles.heroEmail} numberOfLines={2}>
                                            {adminEmail || '—'}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        </GradientBorder>

                        <Text style={styles.bentoHeading}>At a glance</Text>
                        <View style={styles.chipRow}>
                            <StatBento
                                icon="wallet-outline"
                                label="Platform total"
                                value={
                                    balances.length ? money(walletTotalCents, primaryCurrency) : '—'
                                }
                                gradColors={GRAD.statA}
                                tintBg={COLORS.statPurpleTint}
                            />
                            <StatBento
                                icon="timer-sand"
                                label="Queue"
                                value={String(
                                    pending.length + contribPending.length,
                                )}
                                gradColors={GRAD.statB}
                                tintBg={COLORS.statAmberTint}
                            />
                            <StatBento
                                icon="email-outline"
                                label="Inbox"
                                value={String(notifsUnread.length)}
                                gradColors={GRAD.statC}
                                tintBg={COLORS.statCyanTint}
                            />
                        </View>

                        <SectionHeader
                            icon="cash-multiple"
                            title="Treasury"
                            subtitle="Balances by currency"
                            count={balances.length}
                        />
                        <View style={styles.cardShell}>
                            <LinearGradient
                                colors={GRAD.stripe}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardStripe}
                            />
                            <View style={styles.cardBody}>
                                {balances.length === 0 ? (
                                    <EmptyBlock
                                        icon="bank-outline"
                                        title="No treasury activity"
                                        body="Revenue totals appear once bundle purchases are settled."
                                    />
                                ) : (
                                    <>
                                        <View style={styles.walletHighlight}>
                                            <Text style={styles.walletHighlightLabel}>
                                                Combined platform balance
                                            </Text>
                                            <Text style={styles.walletHighlightAmt}>
                                                {money(walletTotalCents, primaryCurrency)}
                                            </Text>
                                            <View style={styles.walletHighlightBar}>
                                                <LinearGradient
                                                    colors={GRAD.stripe}
                                                    start={{ x: 0, y: 0 }}
                                                    end={{ x: 1, y: 0 }}
                                                    style={StyleSheet.absoluteFill}
                                                />
                                            </View>
                                        </View>
                                        <View style={styles.walletGrid}>
                                            {balances.map((b) => (
                                                <GradientBorder
                                                    key={b.currency}
                                                    colors={['#E9D5FF', '#BAE6FD']}
                                                    borderRadius={16}
                                                    padding={1}
                                                    style={styles.walletTileOuter}
                                                    stretchWidth
                                                >
                                                    <View style={styles.walletTileInner}>
                                                        <Text style={styles.walletCur}>{b.currency}</Text>
                                                        <Text style={styles.walletAmt}>
                                                            {money(b.balance_cents, b.currency)}
                                                        </Text>
                                                    </View>
                                                </GradientBorder>
                                            ))}
                                        </View>
                                    </>
                                )}
                            </View>
                        </View>

                        <SectionHeader
                            icon="clipboard-text-clock-outline"
                            title="Approval queue"
                            subtitle="Paid bundles awaiting unlock"
                            count={pending.length}
                        />
                        <View style={styles.cardShell}>
                            <LinearGradient
                                colors={[COLORS.amber, '#F59E0B']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardStripe}
                            />
                            <View style={styles.cardBody}>
                                {pending.length === 0 ? (
                                    <EmptyBlock
                                        icon="seal"
                                        title="Queue is pristine"
                                        body="Every purchase has been reviewed. New items land here automatically."
                                    />
                                ) : (
                                    pending.map((row) => (
                                        <View key={row.id} style={styles.pendingCard}>
                                            <LinearGradient
                                                colors={['rgba(142,28,207,0.12)', 'rgba(26,167,201,0.06)']}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={StyleSheet.absoluteFill}
                                            />
                                            <View style={styles.pendingCardInner}>
                                                <View style={styles.pendingTop}>
                                                    <View style={styles.pendingIconBox}>
                                                        <MaterialIcon
                                                            name="package-variant-closed"
                                                            size={22}
                                                            color={COLORS.primary}
                                                        />
                                                    </View>
                                                    <View style={{ flex: 1, minWidth: 0 }}>
                                                        <Text style={styles.pendingTitle} numberOfLines={2}>
                                                            {row.library_topic} /{' '}
                                                            {row.library_collection_slug}
                                                        </Text>
                                                        <Text style={styles.pendingMeta} numberOfLines={1}>
                                                            {row.caretaker_email}
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.pendingPrice}>
                                                        {money(row.price_cents, row.currency)}
                                                    </Text>
                                                </View>
                                                <Text style={styles.pendingMeta2} numberOfLines={1}>
                                                    {row.patient_name || `Patient ${row.patient_id}`} ·{' '}
                                                    {fmtTime(row.purchased_at)}
                                                </Text>
                                                <View style={styles.pendingActions}>
                                                    <Pressable
                                                        onPress={() => approve(row.id)}
                                                        disabled={busyId === row.id}
                                                        style={({ pressed }) => [
                                                            styles.approveShadow,
                                                            pressed && { transform: [{ scale: 0.98 }] },
                                                        ]}
                                                    >
                                                        <LinearGradient
                                                            colors={GRAD.brand}
                                                            start={{ x: 0, y: 0 }}
                                                            end={{ x: 1, y: 0 }}
                                                            style={styles.approveGrad}
                                                        >
                                                            {busyId === row.id ? (
                                                                <ActivityIndicator
                                                                    color="#FFFFFF"
                                                                    size="small"
                                                                />
                                                            ) : (
                                                                <>
                                                                    <MaterialIcon
                                                                        name="check-decagram"
                                                                        size={18}
                                                                        color="#FFFFFF"
                                                                    />
                                                                    <Text style={styles.approveTxt}>
                                                                        Approve & unlock
                                                                    </Text>
                                                                </>
                                                            )}
                                                        </LinearGradient>
                                                    </Pressable>
                                                </View>
                                            </View>
                                        </View>
                                    ))
                                )}
                            </View>
                        </View>

                        <SectionHeader
                            icon="image-multiple-outline"
                            title="Pending contributions"
                            subtitle="Anonymous uploads awaiting moderation"
                            count={contribPending.length}
                        />
                        <View style={styles.cardShell}>
                            <LinearGradient
                                colors={[COLORS.primary, COLORS.cyan]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardStripe}
                            />
                            <View style={styles.cardBody}>
                                {contribPending.length === 0 ? (
                                    <EmptyBlock
                                        icon="folder-image"
                                        title="Nothing to review"
                                        body="When a visitor submits a bundle from the public contribute screen it lands here for your approval."
                                    />
                                ) : (
                                    contribPending.map((bundle) => {
                                        const busy =
                                            contribBusyId === bundle.id
                                        const imgs = Array.isArray(
                                            bundle.images,
                                        )
                                            ? bundle.images
                                            : []
                                        const priceText = bundle.is_free
                                            ? 'Free'
                                            : money(
                                                  bundle.price_cents,
                                                  bundle.currency,
                                              )
                                        return (
                                            <View
                                                key={bundle.id}
                                                style={styles.contribCard}
                                            >
                                                <View
                                                    style={styles.contribHeader}
                                                >
                                                    <View
                                                        style={{
                                                            flex: 1,
                                                            minWidth: 0,
                                                        }}
                                                    >
                                                        <Text
                                                            style={
                                                                styles.contribPath
                                                            }
                                                            numberOfLines={1}
                                                        >
                                                            {humanizeSlug(
                                                                bundle.library_topic,
                                                            )}{' '}
                                                            ·{' '}
                                                            {humanizeSlug(
                                                                bundle.library_collection_slug,
                                                            )}
                                                        </Text>
                                                        <Text
                                                            style={
                                                                styles.contribCount
                                                            }
                                                            numberOfLines={1}
                                                        >
                                                            {imgs.length} photo
                                                            {imgs.length === 1
                                                                ? ''
                                                                : 's'}
                                                        </Text>
                                                    </View>
                                                    <View
                                                        style={[
                                                            styles.pricePill,
                                                            bundle.is_free
                                                                ? styles.pricePillFree
                                                                : styles.pricePillPaid,
                                                        ]}
                                                    >
                                                        <MaterialIcon
                                                            name={
                                                                bundle.is_free
                                                                    ? 'gift-outline'
                                                                    : 'tag-outline'
                                                            }
                                                            size={12}
                                                            color={
                                                                bundle.is_free
                                                                    ? COLORS.online
                                                                    : COLORS.primary
                                                            }
                                                        />
                                                        <Text
                                                            style={[
                                                                styles.pricePillTxt,
                                                                bundle.is_free
                                                                    ? {
                                                                          color: COLORS.online,
                                                                      }
                                                                    : {
                                                                          color: COLORS.primary,
                                                                      },
                                                            ]}
                                                        >
                                                            {priceText}
                                                        </Text>
                                                    </View>
                                                </View>

                                                {bundle.bundle_description ? (
                                                    <Text
                                                        style={
                                                            styles.contribDesc
                                                        }
                                                        numberOfLines={3}
                                                    >
                                                        {
                                                            bundle.bundle_description
                                                        }
                                                    </Text>
                                                ) : null}

                                                <Text
                                                    style={styles.contribMeta}
                                                    numberOfLines={1}
                                                >
                                                    <Feather
                                                        name="mail"
                                                        size={11}
                                                        color={
                                                            COLORS.textSubtle
                                                        }
                                                    />
                                                    {'  '}
                                                    {bundle.contributor_email}
                                                </Text>
                                                <Text
                                                    style={styles.contribMeta}
                                                    numberOfLines={1}
                                                >
                                                    <Feather
                                                        name="clock"
                                                        size={11}
                                                        color={
                                                            COLORS.textSubtle
                                                        }
                                                    />
                                                    {'  '}
                                                    {fmtTime(bundle.created_at)}
                                                </Text>

                                                <View
                                                    style={styles.imagesList}
                                                >
                                                    {imgs.map((img, idx) => (
                                                        <View
                                                            key={img.id}
                                                            style={
                                                                styles.imageRow
                                                            }
                                                        >
                                                            <Image
                                                                source={{
                                                                    uri: absMediaUrl(
                                                                        img.file_path,
                                                                    ),
                                                                }}
                                                                style={
                                                                    styles.imageRowThumb
                                                                }
                                                                resizeMode="cover"
                                                            />
                                                            <View
                                                                style={
                                                                    styles.imageRowMeta
                                                                }
                                                            >
                                                                <Text
                                                                    style={
                                                                        styles.imageRowTitle
                                                                    }
                                                                    numberOfLines={
                                                                        2
                                                                    }
                                                                >
                                                                    {idx + 1}.{' '}
                                                                    {img.title}
                                                                </Text>
                                                                {img.description ? (
                                                                    <Text
                                                                        style={
                                                                            styles.imageRowDesc
                                                                        }
                                                                        numberOfLines={
                                                                            2
                                                                        }
                                                                    >
                                                                        {
                                                                            img.description
                                                                        }
                                                                    </Text>
                                                                ) : null}
                                                                {img.location ? (
                                                                    <Text
                                                                        style={
                                                                            styles.imageRowLoc
                                                                        }
                                                                        numberOfLines={
                                                                            1
                                                                        }
                                                                    >
                                                                        <Feather
                                                                            name="map-pin"
                                                                            size={
                                                                                10
                                                                            }
                                                                            color={
                                                                                COLORS.textSubtle
                                                                            }
                                                                        />
                                                                        {'  '}
                                                                        {
                                                                            img.location
                                                                        }
                                                                    </Text>
                                                                ) : null}
                                                            </View>
                                                        </View>
                                                    ))}
                                                </View>

                                                <View
                                                    style={
                                                        styles.contribActions
                                                    }
                                                >
                                                    <Pressable
                                                        onPress={() =>
                                                            approveContribution(
                                                                bundle.id,
                                                            )
                                                        }
                                                        disabled={busy}
                                                        style={({
                                                            pressed,
                                                        }) => [
                                                            styles.approveShadow,
                                                            pressed && {
                                                                transform: [
                                                                    {
                                                                        scale: 0.98,
                                                                    },
                                                                ],
                                                            },
                                                        ]}
                                                    >
                                                        <LinearGradient
                                                            colors={GRAD.brand}
                                                            start={{ x: 0, y: 0 }}
                                                            end={{ x: 1, y: 0 }}
                                                            style={
                                                                styles.approveGrad
                                                            }
                                                        >
                                                            {busy ? (
                                                                <ActivityIndicator
                                                                    color="#FFFFFF"
                                                                    size="small"
                                                                />
                                                            ) : (
                                                                <>
                                                                    <MaterialIcon
                                                                        name="check-decagram"
                                                                        size={18}
                                                                        color="#FFFFFF"
                                                                    />
                                                                    <Text
                                                                        style={
                                                                            styles.approveTxt
                                                                        }
                                                                    >
                                                                        Approve bundle
                                                                    </Text>
                                                                </>
                                                            )}
                                                        </LinearGradient>
                                                    </Pressable>
                                                    <Pressable
                                                        onPress={() =>
                                                            rejectContribution(
                                                                bundle.id,
                                                            )
                                                        }
                                                        disabled={busy}
                                                        style={({
                                                            pressed,
                                                        }) => [
                                                            styles.rejectBtn,
                                                            busy && {
                                                                opacity: 0.55,
                                                            },
                                                            pressed && {
                                                                opacity: 0.85,
                                                            },
                                                        ]}
                                                    >
                                                        <Feather
                                                            name="x"
                                                            size={16}
                                                            color={COLORS.amber}
                                                        />
                                                        <Text
                                                            style={
                                                                styles.rejectBtnTxt
                                                            }
                                                        >
                                                            Reject
                                                        </Text>
                                                    </Pressable>
                                                </View>
                                            </View>
                                        )
                                    })
                                )}
                            </View>
                        </View>

                        <SectionHeader
                            icon="bell-ring-outline"
                            title="Notifications"
                            subtitle={
                                notifsFilterUnreadOnly
                                    ? 'Unread operational alerts'
                                    : 'Recent items including read (last 200)'
                            }
                            count={notifsUnread.length}
                        />
                        <View style={styles.cardShell}>
                            <LinearGradient
                                colors={[COLORS.cyan, '#22D3EE']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardStripe}
                            />
                            <View style={styles.cardBody}>
                                <View style={styles.notifFilterRow}>
                                    <Pressable
                                        onPress={() => setNotifsFilterUnreadOnly(true)}
                                        style={({ pressed }) => [
                                            styles.notifFilterChip,
                                            notifsFilterUnreadOnly && styles.notifFilterChipOn,
                                            pressed && { opacity: 0.9 },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.notifFilterChipText,
                                                notifsFilterUnreadOnly &&
                                                    styles.notifFilterChipTextOn,
                                            ]}
                                        >
                                            Unread
                                        </Text>
                                    </Pressable>
                                    <Pressable
                                        onPress={() => setNotifsFilterUnreadOnly(false)}
                                        style={({ pressed }) => [
                                            styles.notifFilterChip,
                                            !notifsFilterUnreadOnly && styles.notifFilterChipOn,
                                            pressed && { opacity: 0.9 },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.notifFilterChipText,
                                                !notifsFilterUnreadOnly &&
                                                    styles.notifFilterChipTextOn,
                                            ]}
                                        >
                                            All
                                        </Text>
                                    </Pressable>
                                </View>
                                {displayNotifs.length === 0 ? (
                                    <EmptyBlock
                                        icon="bell-sleep-outline"
                                        title={
                                            notifsFilterUnreadOnly
                                                ? 'Nothing unread'
                                                : 'No notifications yet'
                                        }
                                        body={
                                            notifsFilterUnreadOnly
                                                ? 'Payment and approval alerts will surface here. Switch to All to see history.'
                                                : 'Alerts from bundle purchases will appear here.'
                                        }
                                    />
                                ) : (
                                    displayNotifs.map((n, idx) => {
                                        const isRead = Boolean(n.read_at)
                                        return (
                                            <View
                                                key={n.id}
                                                style={[
                                                    styles.notifCard,
                                                    isRead && styles.notifCardRead,
                                                    idx === displayNotifs.length - 1 &&
                                                        styles.notifCardLast,
                                                ]}
                                            >
                                                <LinearGradient
                                                    colors={
                                                        isRead
                                                            ? ['#CBD5E1', '#94A3B8']
                                                            : [COLORS.cyan, COLORS.primary]
                                                    }
                                                    style={styles.notifRail}
                                                />
                                                <View style={styles.notifBody}>
                                                    <Text
                                                        style={[
                                                            styles.notifText,
                                                            isRead && styles.notifTextRead,
                                                        ]}
                                                    >
                                                        {n.message}
                                                    </Text>
                                                    {n.purchase_id != null ? (
                                                        <Text style={styles.notifMeta}>
                                                            Purchase #{n.purchase_id}
                                                        </Text>
                                                    ) : null}
                                                    <Text style={styles.notifTime}>
                                                        {fmtTime(n.created_at)}
                                                        {isRead && n.read_at
                                                            ? ` · Read ${fmtTime(n.read_at)}`
                                                            : ''}
                                                    </Text>
                                                    {!isRead ? (
                                                        <Pressable
                                                            onPress={() =>
                                                                markNotificationRead(n.id)
                                                            }
                                                            disabled={notifBusyId === n.id}
                                                            style={({ pressed }) => [
                                                                styles.notifMarkReadBtn,
                                                                pressed && { opacity: 0.88 },
                                                                notifBusyId === n.id && {
                                                                    opacity: 0.55,
                                                                },
                                                            ]}
                                                        >
                                                            {notifBusyId === n.id ? (
                                                                <ActivityIndicator
                                                                    size="small"
                                                                    color={COLORS.primary}
                                                                />
                                                            ) : (
                                                                <Text style={styles.notifMarkReadTxt}>
                                                                    Mark as read
                                                                </Text>
                                                            )}
                                                        </Pressable>
                                                    ) : (
                                                        <View style={styles.notifReadPill}>
                                                            <MaterialIcon
                                                                name="check"
                                                                size={14}
                                                                color={COLORS.textSubtle}
                                                            />
                                                            <Text style={styles.notifReadPillTxt}>
                                                                Read
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>
                                            </View>
                                        )
                                    })
                                )}
                            </View>
                        </View>

                        <SectionHeader
                            icon="finance"
                            title="Ledger"
                            subtitle="Latest platform credits"
                            count={ledger.length}
                        />
                        <View style={[styles.cardShell, styles.cardShellLast]}>
                            <LinearGradient
                                colors={[COLORS.online, '#4ADE80']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardStripe}
                            />
                            <View style={styles.cardBody}>
                                {ledger.length === 0 ? (
                                    <EmptyBlock
                                        icon="notebook-outline"
                                        title="Ledger is empty"
                                        body="Each approved sale appends a credit line you can audit here."
                                    />
                                ) : (
                                    ledger.map((r, idx) => (
                                        <View
                                            key={r.id}
                                            style={[
                                                styles.ledgerCard,
                                                idx === ledger.length - 1 && styles.ledgerCardLast,
                                            ]}
                                        >
                                            <View style={styles.ledgerIconWrap}>
                                                <MaterialIcon
                                                    name="trending-up"
                                                    size={18}
                                                    color={COLORS.online}
                                                />
                                            </View>
                                            <View style={styles.ledgerMid}>
                                                <Text style={styles.ledgerAmt}>
                                                    +{money(r.amount_cents, r.currency)}
                                                </Text>
                                                <Text style={styles.ledgerDesc} numberOfLines={2}>
                                                    {r.description || '—'}
                                                </Text>
                                            </View>
                                            <Text style={styles.ledgerTime}>{fmtTime(r.created_at)}</Text>
                                        </View>
                                    ))
                                )}
                            </View>
                        </View>
                    </ScrollView>
                )}
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: COLORS.bgTop },
    safe: { flex: 1 },
    blobTopRight: {
        position: 'absolute',
        top: -100,
        right: -90,
        width: 300,
        height: 300,
        borderRadius: 150,
        overflow: 'hidden',
    },
    blobBottomLeft: {
        position: 'absolute',
        bottom: -120,
        left: -100,
        width: 320,
        height: 320,
        borderRadius: 160,
        overflow: 'hidden',
    },
    blobTopLeft: {
        position: 'absolute',
        top: 120,
        left: -120,
        width: 220,
        height: 220,
        borderRadius: 110,
        overflow: 'hidden',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingTop: 6,
        paddingBottom: 10,
    },
    headerIconBtn: {
        width: 46,
        height: 46,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.82)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.sheetLine,
        shadowColor: COLORS.shadow,
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 5,
    },
    headerIconPressed: { opacity: 0.9 },
    headerCenter: { flex: 1, alignItems: 'center' },
    headerTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 20,
        color: COLORS.textDark,
        letterSpacing: 0.3,
    },
    headerSubtitle: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        marginTop: -1,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
    },
    loadingWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 40,
        gap: 16,
    },
    loadingInner: {
        width: 76,
        height: 76,
        borderRadius: 37,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16,
        color: COLORS.textDark,
    },
    loadingHint: {
        fontFamily: 'Poppins-Regular',
        fontSize: 13,
        color: COLORS.textSubtle,
        marginTop: -8,
    },
    scroll: {
        paddingHorizontal: 18,
        paddingBottom: 40,
    },
    dateRibbon: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12,
        color: COLORS.textSubtle,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 10,
        marginTop: 4,
    },
    heroShell: {
        marginBottom: 22,
        shadowColor: COLORS.shadow,
        shadowOpacity: 0.14,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 8,
    },
    heroInner: {
        backgroundColor: COLORS.card,
        borderRadius: 24.5,
        paddingVertical: 18,
        paddingHorizontal: 16,
        overflow: 'hidden',
    },
    heroOrb: {
        position: 'absolute',
        right: -40,
        top: -50,
        width: 160,
        height: 160,
        borderRadius: 80,
        backgroundColor: 'rgba(142,28,207,0.07)',
    },
    heroRow: { flexDirection: 'row', alignItems: 'center' },
    heroRing: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: COLORS.primary,
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
    },
    heroAvatar: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.85)',
    },
    heroText: { flex: 1, marginLeft: 16, minWidth: 0 },
    heroBadgeRow: { marginBottom: 8 },
    premiumPill: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
    },
    premiumPillText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 10,
        color: '#FFFFFF',
        letterSpacing: 1,
        textTransform: 'uppercase',
    },
    heroEyebrow: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 11,
        color: COLORS.textSubtle,
        letterSpacing: 1.2,
        textTransform: 'uppercase',
    },
    heroName: {
        fontFamily: 'Poppins-Bold',
        fontSize: 24,
        color: COLORS.textDark,
        marginTop: 4,
        letterSpacing: -0.5,
    },
    heroEmail: {
        fontFamily: 'Poppins-Medium',
        fontSize: 12.5,
        color: COLORS.textMuted,
        marginTop: 8,
        lineHeight: 18,
    },
    bentoHeading: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.textDark,
        marginBottom: 12,
        letterSpacing: -0.2,
    },
    chipRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 26,
    },
    bentoOuter: { flex: 1, minWidth: 0 },
    bentoInner: {
        borderRadius: 16.5,
        paddingVertical: 14,
        paddingHorizontal: 12,
        minHeight: 118,
        justifyContent: 'flex-end',
    },
    bentoIconDisc: {
        position: 'absolute',
        top: 12,
        left: 12,
        width: 36,
        height: 36,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: COLORS.shadow,
        shadowOpacity: 0.2,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
        elevation: 4,
    },
    bentoLabel: {
        fontFamily: 'Poppins-Medium',
        fontSize: 9.5,
        color: COLORS.textSubtle,
        textTransform: 'uppercase',
        letterSpacing: 0.9,
        marginBottom: 4,
    },
    bentoValue: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.textDark,
    },
    sectionHeaderBlock: { marginBottom: 12, marginTop: 6 },
    sectionHeaderTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 2,
    },
    sectionIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(142,28,207,0.15)',
    },
    sectionTitleCol: { flex: 1, minWidth: 0 },
    sectionTitle: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.textDark,
        letterSpacing: -0.3,
    },
    sectionSubtitle: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textSubtle,
        marginTop: 2,
    },
    sectionBadgeGrad: {
        minWidth: 30,
        height: 30,
        borderRadius: 15,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sectionBadgeText: {
        fontFamily: 'Poppins-Bold',
        fontSize: 13,
        color: '#FFFFFF',
    },
    sectionHairline: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: COLORS.sheetLine,
        marginTop: 12,
        marginLeft: 56,
    },
    cardShell: {
        backgroundColor: COLORS.card,
        borderRadius: 22,
        marginBottom: 26,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.9)',
        shadowColor: COLORS.shadow,
        shadowOpacity: 0.1,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    cardShellLast: { marginBottom: 10 },
    cardStripe: { height: 4, width: '100%' },
    cardBody: { padding: 16, paddingTop: 14, backgroundColor: COLORS.card },
    emptyBlock: {
        alignItems: 'center',
        paddingVertical: 22,
        paddingHorizontal: 14,
    },
    emptyRing: { marginBottom: 14, alignSelf: 'center' },
    emptyInner: {
        width: 88,
        height: 88,
        borderRadius: 44,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    emptyTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 17,
        color: COLORS.textDark,
        marginBottom: 8,
    },
    emptyBody: {
        fontFamily: 'Poppins-Regular',
        fontSize: 13,
        color: COLORS.textMuted,
        textAlign: 'center',
        lineHeight: 21,
        maxWidth: 288,
    },
    walletHighlight: {
        marginBottom: 18,
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.divider,
    },
    walletHighlightLabel: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: COLORS.textSubtle,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
    walletHighlightAmt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 32,
        color: COLORS.textDark,
        marginTop: 8,
        letterSpacing: -1,
    },
    walletHighlightBar: {
        height: 4,
        borderRadius: 4,
        marginTop: 12,
        overflow: 'hidden',
        width: '100%',
    },
    walletGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    walletTileOuter: { flex: 1, minWidth: 130 },
    walletTileInner: {
        backgroundColor: COLORS.cardSoft,
        borderRadius: 15,
        padding: 14,
        paddingTop: 16,
    },
    walletCur: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 10,
        color: COLORS.textSubtle,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    walletAmt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 18,
        color: COLORS.textDark,
        marginTop: 8,
    },
    pendingCard: {
        borderRadius: 18,
        marginBottom: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(142,28,207,0.12)',
    },
    pendingCardInner: { padding: 14 },
    pendingTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    pendingIconBox: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.9)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.sheetLine,
    },
    pendingTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 15,
        color: COLORS.textDark,
        lineHeight: 21,
    },
    pendingMeta: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 6,
    },
    pendingMeta2: {
        fontFamily: 'Poppins-Regular',
        fontSize: 11.5,
        color: COLORS.textSubtle,
        marginTop: 10,
        marginLeft: 56,
    },
    pendingPrice: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.primary,
    },
    pendingActions: { marginTop: 14, marginLeft: 56 },
    approveShadow: {
        borderRadius: 999,
        overflow: 'hidden',
        alignSelf: 'flex-start',
        shadowColor: COLORS.primary,
        shadowOpacity: 0.35,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
    },
    approveGrad: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 20,
        paddingVertical: 12,
    },
    approveTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 14,
        color: '#FFFFFF',
        letterSpacing: 0.2,
    },
    contribCard: {
        borderRadius: 18,
        marginBottom: 14,
        padding: 14,
        backgroundColor: COLORS.cardSoft,
        borderWidth: 1,
        borderColor: 'rgba(142,28,207,0.12)',
        gap: 6,
    },
    contribHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
    },
    contribPath: {
        fontFamily: 'Poppins-Bold',
        fontSize: 15,
        color: COLORS.textDark,
        letterSpacing: -0.1,
    },
    contribCount: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.primary,
        marginTop: 2,
    },
    pricePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
    },
    pricePillFree: {
        backgroundColor: '#ECFDF5',
        borderColor: 'rgba(22,163,74,0.4)',
    },
    pricePillPaid: {
        backgroundColor: COLORS.statPurpleTint,
        borderColor: 'rgba(142,28,207,0.35)',
    },
    pricePillTxt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 12,
        letterSpacing: 0.2,
    },
    contribDesc: {
        fontFamily: 'Poppins-Regular',
        fontSize: 13,
        color: COLORS.textMuted,
        lineHeight: 19,
        marginTop: 2,
    },
    contribMeta: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11.5,
        color: COLORS.textSubtle,
        marginTop: 2,
    },
    imagesList: {
        marginTop: 10,
        gap: 8,
    },
    imageRow: {
        flexDirection: 'row',
        gap: 10,
        backgroundColor: COLORS.card,
        borderRadius: 12,
        padding: 8,
        borderWidth: 1,
        borderColor: COLORS.sheetLine,
    },
    imageRowThumb: {
        width: 64,
        height: 64,
        borderRadius: 10,
        backgroundColor: COLORS.avatarBg,
    },
    imageRowMeta: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
        gap: 2,
    },
    imageRowTitle: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.textDark,
        lineHeight: 18,
    },
    imageRowDesc: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        lineHeight: 16,
    },
    imageRowLoc: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: COLORS.textSubtle,
    },
    contribActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 12,
        alignItems: 'center',
    },
    rejectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: COLORS.statAmberTint,
        borderWidth: 1,
        borderColor: 'rgba(202,117,0,0.35)',
    },
    rejectBtnTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13,
        color: COLORS.amber,
    },
    notifCard: {
        flexDirection: 'row',
        borderRadius: 16,
        marginBottom: 10,
        overflow: 'hidden',
        backgroundColor: COLORS.cardSoft,
        borderWidth: 1,
        borderColor: COLORS.sheetLine,
    },
    notifCardRead: {
        opacity: 0.92,
        backgroundColor: '#F1F5F9',
    },
    notifCardLast: { marginBottom: 0 },
    notifRail: { width: 5 },
    notifBody: { flex: 1, padding: 14, paddingLeft: 12 },
    notifText: {
        fontFamily: 'Poppins-Regular',
        fontSize: 14,
        color: COLORS.textDark,
        lineHeight: 21,
    },
    notifTextRead: {
        color: COLORS.textMuted,
    },
    notifMeta: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: COLORS.primary,
        marginTop: 6,
    },
    notifTime: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: COLORS.textSubtle,
        marginTop: 8,
    },
    notifFilterRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 14,
    },
    notifFilterChip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: COLORS.cardSoft,
        borderWidth: 1,
        borderColor: COLORS.sheetLine,
    },
    notifFilterChipOn: {
        backgroundColor: 'rgba(26,167,201,0.12)',
        borderColor: 'rgba(26,167,201,0.35)',
    },
    notifFilterChipText: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.textMuted,
    },
    notifFilterChipTextOn: {
        color: COLORS.cyanDeep,
    },
    notifMarkReadBtn: {
        alignSelf: 'flex-start',
        marginTop: 10,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: 'rgba(142,28,207,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(142,28,207,0.2)',
    },
    notifMarkReadTxt: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        color: COLORS.primary,
    },
    notifReadPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        marginTop: 10,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: 'rgba(100,116,139,0.12)',
    },
    notifReadPillTxt: {
        fontFamily: 'Poppins-Medium',
        fontSize: 11,
        color: COLORS.textSubtle,
    },
    ledgerCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.divider,
    },
    ledgerCardLast: { borderBottomWidth: 0 },
    ledgerIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: 'rgba(22,163,74,0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    ledgerMid: { flex: 1, minWidth: 0 },
    ledgerAmt: {
        fontFamily: 'Poppins-Bold',
        fontSize: 16,
        color: COLORS.online,
        letterSpacing: -0.3,
    },
    ledgerDesc: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.textMuted,
        marginTop: 4,
        lineHeight: 17,
    },
    ledgerTime: {
        fontFamily: 'Poppins-Medium',
        fontSize: 10.5,
        color: COLORS.textSubtle,
        marginTop: 4,
        maxWidth: 88,
        textAlign: 'right',
    },
})
