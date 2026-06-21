import React, { memo } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const UploadOptionCard = memo(function UploadOptionCard({
  icon,
  title,
  description,
  color,
  textColor = "#111827",
  descriptionColor = "#64748B",
  disabled = false,
  loading = false,
  progress,
  delayIndex = 0,
  onPress,
}) {
  const translateY = progress
    ? progress.interpolate({
        inputRange: [0, 1],
        outputRange: [18 + delayIndex * 8, 0],
      })
    : 0;

  return (
    <Animated.View style={{ opacity: progress || 1, transform: [{ translateY }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={disabled || loading}
        onPress={onPress}
        style={({ pressed, hovered }) => [
          styles.card,
          hovered && styles.cardHovered,
          pressed && styles.cardPressed,
          disabled && styles.cardDisabled,
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: `${color}18` }]}>
          {loading ? <ActivityIndicator color={color} /> : <Ionicons name={icon} size={23} color={color} />}
        </View>
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: textColor }]}>{title}</Text>
          <Text style={[styles.description, { color: descriptionColor }]} numberOfLines={2}>{description}</Text>
        </View>
        <Ionicons name="chevron-forward" size={19} color="#94A3B8" />
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    minHeight: 74,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cardHovered: {
    backgroundColor: "rgba(148,163,184,0.12)",
  },
  cardPressed: {
    backgroundColor: "rgba(148,163,184,0.16)",
    transform: [{ scale: 0.985 }],
  },
  cardDisabled: {
    opacity: 0.55,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: "900",
  },
  description: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
  },
});

export default UploadOptionCard;
