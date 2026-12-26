import {
    View,
    TextInput,
    Pressable,
    Text,
    StyleSheet,
    Alert,
    StatusBar,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
} from 'react-native'
import React, { useState } from 'react'
import { SafeAreaView } from 'react-native-safe-area-context'
import LinearGradient from 'react-native-linear-gradient'
import Icon from 'react-native-vector-icons/Feather'
import { API_BASE } from '../config/api'

const COLORS = {
    bgTop: '#F4ECFB',
    bgBottom: '#FBF7FF',
    primary: '#8E1CCF',
    primaryEnd: '#1AA7C9',
    card: '#FFFFFF',
    textDark: '#1A2238',
    textMuted: '#5C6781',
    inputBg: '#F5F3F8',
    inputBorder: '#E8E4EE',
    placeholder: '#9CA3AF',
    danger: '#E53935',
}

function Signup({ navigation }) {
    const [firstName, setFirstName] = useState('')
    const [lastName, setLastName] = useState('')
    const [age, setAge] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [profession, setProfession] = useState('')
    const [agreed, setAgreed] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirm, setShowConfirm] = useState(false)

    const handleSignup = async () => {
        if (
            !firstName.trim() ||
            !lastName.trim() ||
            !age.trim() ||
            !email.trim() ||
            !password ||
            !confirmPassword
        ) {
            Alert.alert('Missing fields', 'Please fill in all the fields.')
            return
        }
        if (password !== confirmPassword) {
            Alert.alert('Password mismatch', 'Passwords do not match.')
            return
        }
        if (!agreed) {
            Alert.alert(
                'Terms required',
                'Please agree to the Terms and Service to continue.',
            )
            return
        }

        try {
            const response = await fetch(`${API_BASE}/auth/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    firstName,
                    lastName,
                    age: parseInt(age, 10),
                    email,
                    password,
                    ...(profession.trim()
                        ? { profession: profession.trim() }
                        : {}),
                }),
            })
            const data = await response.json()
            if (response.ok) {
                Alert.alert('Account created', 'You can now log in.')
                navigation.navigate('LoginScreen')
            } else {
                Alert.alert(
                    'Signup failed',
                    data?.detail || 'Could not create account',
                )
            }
        } catch (error) {
            console.log('SIGNUP ERROR:', error)
            Alert.alert('Network Error', 'Unable to connect to server')
        }
    }

    return (
        <View style={styles.root}>
            <StatusBar
                translucent
                backgroundColor="transparent"
                barStyle="dark-content"
            />

            {/* Soft lavender background gradient */}
            <LinearGradient
                colors={[COLORS.bgTop, COLORS.bgBottom]}
                style={StyleSheet.absoluteFill}
            />

            {/* Subtle accent blobs - mirrored vs login */}
            <View style={styles.blobTopLeft}>
                <LinearGradient
                    colors={['rgba(26,167,201,0.20)', 'rgba(26,167,201,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>
            <View style={styles.blobBottomRight}>
                <LinearGradient
                    colors={['rgba(142,28,207,0.22)', 'rgba(142,28,207,0)']}
                    style={StyleSheet.absoluteFill}
                />
            </View>

            <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={{ flex: 1 }}
                >
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* Top bar with back button */}
                        <View style={styles.topBar}>
                            <Pressable
                                onPress={() => navigation.goBack()}
                                style={styles.backBtn}
                                hitSlop={10}
                            >
                                <Icon
                                    name="arrow-left"
                                    size={20}
                                    color={COLORS.textDark}
                                />
                            </Pressable>
                        </View>

                        {/* Header */}
                        <View style={styles.header}>
                            <Text style={styles.eyebrow}>SIGN UP</Text>
                            <Text style={styles.title}>Create Account</Text>
                            <Text style={styles.subtitle}>
                                Sign up as a caretaker to get started
                            </Text>
                        </View>

                        {/* Form card */}
                        <View style={styles.card}>
                            {/* Row: First name + Last name */}
                            <View style={styles.row}>
                                <View style={[styles.field, styles.flex1]}>
                                    <Text style={styles.label}>First Name</Text>
                                    <View style={styles.inputContainer}>
                                        <Icon
                                            name="user"
                                            size={18}
                                            color={COLORS.placeholder}
                                        />
                                        <TextInput
                                            value={firstName}
                                            onChangeText={setFirstName}
                                            placeholder="John"
                                            placeholderTextColor={
                                                COLORS.placeholder
                                            }
                                            style={styles.input}
                                        />
                                    </View>
                                </View>
                                <View style={[styles.field, styles.flex1]}>
                                    <Text style={styles.label}>Last Name</Text>
                                    <View style={styles.inputContainer}>
                                        <Icon
                                            name="user"
                                            size={18}
                                            color={COLORS.placeholder}
                                        />
                                        <TextInput
                                            value={lastName}
                                            onChangeText={setLastName}
                                            placeholder="Doe"
                                            placeholderTextColor={
                                                COLORS.placeholder
                                            }
                                            style={styles.input}
                                        />
                                    </View>
                                </View>
                            </View>

                            {/* Age */}
                            <View style={styles.field}>
                                <Text style={styles.label}>Age</Text>
                                <View style={styles.inputContainer}>
                                    <Icon
                                        name="calendar"
                                        size={18}
                                        color={COLORS.placeholder}
                                    />
                                    <TextInput
                                        value={age}
                                        onChangeText={(t) =>
                                            setAge(t.replace(/[^0-9]/g, ''))
                                        }
                                        placeholder="Enter your age"
                                        placeholderTextColor={
                                            COLORS.placeholder
                                        }
                                        style={styles.input}
                                        keyboardType="number-pad"
                                        maxLength={3}
                                    />
                                </View>
                            </View>

                            {/* Profession (optional) — used to rank generic library topics */}
                            <View style={styles.field}>
                                <Text style={styles.label}>
                                    Profession{' '}
                                    <Text
                                        style={{
                                            fontSize: 12,
                                            color: COLORS.textMuted,
                                        }}
                                    >
                                        (optional)
                                    </Text>
                                </Text>
                                <View style={styles.inputContainer}>
                                    <Icon
                                        name="briefcase"
                                        size={18}
                                        color={COLORS.placeholder}
                                    />
                                    <TextInput
                                        value={profession}
                                        onChangeText={setProfession}
                                        placeholder="e.g. Nurse, Teacher"
                                        placeholderTextColor={
                                            COLORS.placeholder
                                        }
                                        style={styles.input}
                                    />
                                </View>
                            </View>

                            {/* Email */}
                            <View style={styles.field}>
                                <Text style={styles.label}>Email</Text>
                                <View style={styles.inputContainer}>
                                    <Icon
                                        name="mail"
                                        size={18}
                                        color={COLORS.placeholder}
                                    />
                                    <TextInput
                                        value={email}
                                        onChangeText={setEmail}
                                        placeholder="you@example.com"
                                        placeholderTextColor={
                                            COLORS.placeholder
                                        }
                                        style={styles.input}
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                    />
                                </View>
                            </View>

                            {/* Password */}
                            <View style={styles.field}>
                                <Text style={styles.label}>Password</Text>
                                <View style={styles.inputContainer}>
                                    <Icon
                                        name="lock"
                                        size={18}
                                        color={COLORS.placeholder}
                                    />
                                    <TextInput
                                        value={password}
                                        onChangeText={setPassword}
                                        placeholder="Create a password"
                                        placeholderTextColor={
                                            COLORS.placeholder
                                        }
                                        style={styles.input}
                                        secureTextEntry={!showPassword}
                                    />
                                    <Pressable
                                        onPress={() =>
                                            setShowPassword((v) => !v)
                                        }
                                        hitSlop={8}
                                    >
                                        <Icon
                                            name={showPassword ? 'eye-off' : 'eye'}
                                            size={18}
                                            color={COLORS.placeholder}
                                        />
                                    </Pressable>
                                </View>
                            </View>

                            {/* Confirm Password */}
                            <View style={styles.field}>
                                <Text style={styles.label}>Confirm Password</Text>
                                <View
                                    style={[
                                        styles.inputContainer,
                                        confirmPassword.length > 0 &&
                                        confirmPassword !== password &&
                                        styles.inputContainerError,
                                    ]}
                                >
                                    <Icon
                                        name="lock"
                                        size={18}
                                        color={COLORS.placeholder}
                                    />
                                    <TextInput
                                        value={confirmPassword}
                                        onChangeText={setConfirmPassword}
                                        placeholder="Re-enter your password"
                                        placeholderTextColor={
                                            COLORS.placeholder
                                        }
                                        style={styles.input}
                                        secureTextEntry={!showConfirm}
                                    />
                                    <Pressable
                                        onPress={() =>
                                            setShowConfirm((v) => !v)
                                        }
                                        hitSlop={8}
                                    >
                                        <Icon
                                            name={showConfirm ? 'eye-off' : 'eye'}
                                            size={18}
                                            color={COLORS.placeholder}
                                        />
                                    </Pressable>
                                </View>
                                {confirmPassword.length > 0 &&
                                    confirmPassword !== password && (
                                        <Text style={styles.errorText}>
                                            Passwords do not match
                                        </Text>
                                    )}
                            </View>

                            {/* Terms and Service */}
                            <Pressable
                                onPress={() => setAgreed((v) => !v)}
                                style={styles.termsRow}
                                hitSlop={6}
                            >
                                <View
                                    style={[
                                        styles.checkbox,
                                        agreed && styles.checkboxChecked,
                                    ]}
                                >
                                    {agreed && (
                                        <Icon
                                            name="check"
                                            size={14}
                                            color="#FFFFFF"
                                        />
                                    )}
                                </View>
                                <Text style={styles.termsText}>
                                    I agree to the{' '}
                                    <Text style={styles.termsLink}>
                                        Terms and Service
                                    </Text>
                                </Text>
                            </Pressable>

                            {/* Signup CTA */}
                            <Pressable
                                onPress={handleSignup}
                                android_ripple={{
                                    color: 'rgba(255,255,255,0.18)',
                                }}
                                style={({ pressed }) => [
                                    styles.ctaShadow,
                                    pressed && styles.ctaPressed,
                                ]}
                            >
                                <LinearGradient
                                    colors={[COLORS.primary, COLORS.primaryEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cta}
                                >
                                    <Text style={styles.ctaText}>Sign Up</Text>
                                </LinearGradient>
                            </Pressable>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </View>
    )
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: COLORS.bgTop,
    },
    safe: { flex: 1 },
    scroll: {
        flexGrow: 1,
        paddingBottom: 30,
    },

    // Decorative blobs (positions intentionally mirrored vs login)
    blobTopLeft: {
        position: 'absolute',
        top: -110,
        left: -110,
        width: 300,
        height: 300,
        borderRadius: 150,
        overflow: 'hidden',
    },
    blobBottomRight: {
        position: 'absolute',
        bottom: -130,
        right: -110,
        width: 320,
        height: 320,
        borderRadius: 160,
        overflow: 'hidden',
    },

    // Top bar
    topBar: {
        paddingHorizontal: 16,
        paddingTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(26,34,72,0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Header
    header: {
        paddingHorizontal: 28,
        paddingTop: 14,
        paddingBottom: 18,
    },
    eyebrow: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 12,
        letterSpacing: 3,
        color: COLORS.primary,
        marginBottom: 6,
    },
    title: {
        fontFamily: 'Poppins-Bold',
        fontSize: 28,
        color: COLORS.textDark,
        letterSpacing: 0.3,
    },
    subtitle: {
        fontFamily: 'Poppins-Regular',
        fontSize: 14,
        color: COLORS.textMuted,
        marginTop: 4,
    },

    // Card
    card: {
        marginHorizontal: 16,
        backgroundColor: COLORS.card,
        borderRadius: 28,
        paddingHorizontal: 22,
        paddingTop: 22,
        paddingBottom: 26,
        shadowColor: '#1A2238',
        shadowOpacity: 0.10,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 10,
        gap: 14,
    },

    row: {
        flexDirection: 'row',
        gap: 12,
    },
    flex1: { flex: 1 },

    field: { gap: 8 },
    label: {
        fontFamily: 'Poppins-SemiBold',
        fontSize: 13.5,
        color: COLORS.textDark,
        marginLeft: 4,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.inputBg,
        borderRadius: 14,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: COLORS.inputBorder,
    },
    inputContainerError: {
        borderColor: COLORS.danger,
    },
    input: {
        flex: 1,
        paddingVertical: Platform.OS === 'ios' ? 13 : 10,
        paddingLeft: 10,
        fontFamily: 'Poppins-Regular',
        fontSize: 14.5,
        color: COLORS.textDark,
    },
    errorText: {
        fontFamily: 'Poppins-Regular',
        fontSize: 12,
        color: COLORS.danger,
        marginLeft: 4,
    },

    termsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
        paddingHorizontal: 4,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: COLORS.inputBorder,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    checkboxChecked: {
        backgroundColor: COLORS.primary,
        borderColor: COLORS.primary,
    },
    termsText: {
        fontFamily: 'Poppins-Regular',
        fontSize: 13.5,
        color: COLORS.textMuted,
        flex: 1,
    },
    termsLink: {
        fontFamily: 'Poppins-SemiBold',
        color: COLORS.primary,
    },

    ctaShadow: {
        marginTop: 10,
        borderRadius: 999,
        shadowColor: '#8E1CCF',
        shadowOpacity: 0.3,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 10 },
        elevation: 10,
    },
    ctaPressed: { transform: [{ scale: 0.98 }], shadowOpacity: 0.18 },
    cta: {
        paddingVertical: 16,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaText: {
        color: '#fff',
        fontFamily: 'Poppins-SemiBold',
        fontSize: 16.5,
        letterSpacing: 0.3,
    },
})

export default Signup
