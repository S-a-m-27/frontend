import React from "react"
import {
    Text,
    View,
    Pressable,
    StyleSheet,
    Image,
    StatusBar,
    Dimensions,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import LinearGradient from "react-native-linear-gradient"

const { height } = Dimensions.get("window")

const COLORS = {
    primary: "#8E1CCF",
    primaryEnd: "#1AA7C9",
    sheet: "#FFFFFF",
    textDark: "#1A2238",
    textMuted: "#5C6781",
    logoBg: "#D6E6F2",
}

function Mainpage({ navigation }) {
    const callsignin = () => {
        navigation.navigate("LoginScreen")
    }

    const openContribute = () => {
        navigation.navigate("ContributeMemory")
    }

    return (
        <View style={styles.root}>
            <StatusBar
                translucent
                backgroundColor="transparent"
                barStyle="light-content"
            />

            {/* Hero gradient background */}
            <LinearGradient
                colors={[COLORS.primary, "#5B5DE0", COLORS.primaryEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
            />

            {/* Decorative soft circles in hero area */}
            <View style={styles.circleLg} />
            <View style={styles.circleSm} />

            {/* Bottom white sheet */}
            <View style={styles.sheet} />

            <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
                <View style={styles.container}>
                    {/* Logo floating between hero and sheet */}
                    <View style={styles.logoSection}>
                        <View style={styles.logoHaloFar} />
                        <View style={styles.logoHaloNear} />
                        <LinearGradient
                            colors={[COLORS.primary, COLORS.primaryEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.logoGradientRing}
                        >
                            <View style={styles.logoMedallion}>
                                <Image
                                    source={require("./assets/logo.png")}
                                    style={styles.logo}
                                    resizeMode="cover"
                                />
                            </View>
                        </LinearGradient>
                    </View>

                    {/* Content sits inside the sheet */}
                    <View style={styles.content}>
                        <View style={styles.titleBlock}>
                            <Text style={styles.title}>
                                AI Memory{" "}
                                <Text style={styles.titleAccent}>Jogger</Text>
                            </Text>
                        </View>

                        <View style={styles.subtitleBlock}>
                            <Text style={styles.subtitle}>
                                AI Memory Assistant
                            </Text>
                            <Text style={styles.tagline}>
                                Your mental wellness companion
                            </Text>
                        </View>

                        <Pressable
                            onPress={callsignin}
                            android_ripple={{
                                color: "rgba(255,255,255,0.18)",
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
                                <Text style={styles.ctaText}>Get Started</Text>
                            </LinearGradient>
                        </Pressable>

                        <Pressable
                            onPress={openContribute}
                            hitSlop={10}
                            style={({ pressed }) => [
                                styles.contributeLink,
                                pressed && { opacity: 0.7 },
                            ]}
                        >
                            <Text style={styles.contributeLinkText}>
                                Help grow the memory library →
                            </Text>
                        </Pressable>
                    </View>
                </View>
            </SafeAreaView>
        </View>
    )
}

const SHEET_HEIGHT = height * 0.55
const LOGO_SIZE = 180

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: COLORS.primary,
    },
    safe: { flex: 1 },
    container: { flex: 1 },

    // Decorative circles
    circleLg: {
        position: "absolute",
        top: -60,
        right: -80,
        width: 260,
        height: 260,
        borderRadius: 130,
        backgroundColor: "rgba(255,255,255,0.10)",
    },
    circleSm: {
        position: "absolute",
        top: 90,
        left: -40,
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: "rgba(255,255,255,0.08)",
    },

    // White sheet
    sheet: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: SHEET_HEIGHT,
        backgroundColor: COLORS.sheet,
        borderTopLeftRadius: 44,
        borderTopRightRadius: 44,
    },

    // Logo (floats over sheet edge)
    logoSection: {
        alignItems: "center",
        justifyContent: "center",
        marginTop: height * 0.42 - LOGO_SIZE / 2,
    },
    logoHaloFar: {
        position: "absolute",
        width: LOGO_SIZE + 64,
        height: LOGO_SIZE + 64,
        borderRadius: (LOGO_SIZE + 64) / 2,
        backgroundColor: "rgba(255,255,255,0.10)",
    },
    logoHaloNear: {
        position: "absolute",
        width: LOGO_SIZE + 32,
        height: LOGO_SIZE + 32,
        borderRadius: (LOGO_SIZE + 32) / 2,
        backgroundColor: "rgba(255,255,255,0.22)",
    },
    logoGradientRing: {
        width: LOGO_SIZE + 10,
        height: LOGO_SIZE + 10,
        borderRadius: (LOGO_SIZE + 10) / 2,
        alignItems: "center",
        justifyContent: "center",
        shadowColor: "#1A2238",
        shadowOpacity: 0.22,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 14 },
        elevation: 12,
    },
    logoMedallion: {
        width: LOGO_SIZE,
        height: LOGO_SIZE,
        borderRadius: LOGO_SIZE / 2,
        backgroundColor: COLORS.logoBg,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderWidth: 4,
        borderColor: "#FFFFFF",
    },
    logo: {
        width: LOGO_SIZE * 0.92,
        height: LOGO_SIZE * 0.92,
    },

    // Content inside sheet
    content: {
        flex: 1,
        paddingHorizontal: 32,
        paddingTop: 20,
        paddingBottom: 28,
        alignItems: "center",
    },
    titleBlock: {
        marginTop: 8,
    },
    title: {
        fontFamily: "Poppins-Bold",
        fontSize: 32,
        textAlign: "center",
        color: COLORS.textDark,
        letterSpacing: 0.3,
    },
    titleAccent: {
        fontFamily: "Poppins-Bold",
        color: COLORS.primary,
    },

    subtitleBlock: {
        marginTop: 14,
        alignItems: "center",
    },
    subtitle: {
        fontFamily: "Poppins-SemiBold",
        fontSize: 18,
        color: COLORS.textDark,
    },
    tagline: {
        fontFamily: "Poppins-Regular",
        fontSize: 15,
        color: COLORS.textMuted,
        marginTop: 4,
        textAlign: "center",
    },

    // CTA
    ctaShadow: {
        marginTop: "auto",
        width: "100%",
        borderRadius: 999,
        shadowColor: "#8E1CCF",
        shadowOpacity: 0.35,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
        elevation: 10,
    },
    ctaPressed: {
        transform: [{ scale: 0.98 }],
        shadowOpacity: 0.2,
    },
    cta: {
        paddingVertical: 18,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
    },
    ctaText: {
        color: "#fff",
        fontFamily: "Poppins-SemiBold",
        fontSize: 18,
        letterSpacing: 0.3,
    },
    contributeLink: {
        marginTop: 14,
        alignSelf: "center",
        paddingVertical: 6,
        paddingHorizontal: 10,
    },
    contributeLinkText: {
        fontFamily: "Poppins-SemiBold",
        fontSize: 14,
        color: COLORS.primary,
        letterSpacing: 0.2,
    },
})

export default Mainpage
