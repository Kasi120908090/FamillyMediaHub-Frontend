import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BaseModal from "./BaseModal";

export default function SuccessModal({
  visible,
  title = "Done",
  message,
  primaryLabel = "OK",
  onPrimary,
  onClose,
  autoDismissMs,
}) {
  const pulse = useRef(new Animated.Value(0.86)).current;

  useEffect(() => {
    if (!visible) return undefined;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.spring(pulse, { toValue: 1, useNativeDriver: true }),
        Animated.spring(pulse, { toValue: 0.92, useNativeDriver: true }),
      ]),
      { iterations: 2 }
    );
    animation.start();
    return () => animation.stop();
  }, [pulse, visible]);

  useEffect(() => {
    if (!visible || !autoDismissMs) return undefined;

    const timer = setTimeout(() => {
      onClose?.();
    }, autoDismissMs);

    return () => clearTimeout(timer);
  }, [autoDismissMs, onClose, visible]);

  return (
    <BaseModal visible={visible} onClose={onClose}>
      <View style={styles.center}>
        <Animated.View style={[styles.iconWrap, { transform: [{ scale: pulse }] }]}>
          <Ionicons name="checkmark" size={42} color="#FFFFFF" />
        </Animated.View>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        <TouchableOpacity style={styles.button} onPress={onPrimary || onClose} activeOpacity={0.9}>
          <Text style={styles.buttonText}>{primaryLabel}</Text>
        </TouchableOpacity>
      </View>
    </BaseModal>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
  },
  iconWrap: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    marginTop: 16,
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  message: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  button: {
    marginTop: 20,
    width: "100%",
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
});
