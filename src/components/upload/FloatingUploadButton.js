import React, { memo, useCallback, useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const triggerImpact = () => {
  try {
    const optionalRequire = eval("require");
    const Haptics = optionalRequire("expo-haptics");
    Haptics?.impactAsync?.(Haptics.ImpactFeedbackStyle?.Medium);
  } catch {}
};

const FloatingUploadButton = memo(function FloatingUploadButton({
  bottom = 96,
  disabled = false,
  color = "#6D4CFF",
  onPress,
}) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(pulse, {
      toValue: disabled ? 0.96 : 1,
      damping: 16,
      stiffness: 180,
      useNativeDriver: true,
    }).start();
  }, [disabled, pulse]);

  const handlePress = useCallback(() => {
    triggerImpact();
    onPress?.();
  }, [onPress]);

  return (
    <View style={[styles.wrapper, { bottom }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Upload content"
        hitSlop={12}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: color, opacity: disabled ? 0.55 : 1 },
          pressed && styles.buttonPressed,
        ]}
      >
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </Animated.View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    right: 22,
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 50,
  },
  button: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  buttonPressed: {
    transform: [{ scale: 0.94 }],
  },
});

export default FloatingUploadButton;
