import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CachedImage from "../media/CachedImage";
import { formatWatchTime } from "../../utils/videoProgress";
import BaseModal from "./BaseModal";

export default function ContinueWatchingModal({
  visible,
  thumbnailSource,
  title = "Video",
  positionSeconds = 0,
  durationSeconds = 0,
  onContinue,
  onStartOver,
  onClose,
}) {
  const percent =
    durationSeconds > 0 ? Math.max(4, Math.min(100, (positionSeconds / durationSeconds) * 100)) : 0;
  const remainingSeconds = Math.max(0, Number(durationSeconds || 0) - Number(positionSeconds || 0));

  return (
    <BaseModal visible={visible} onClose={onClose} dismissOnBackdropPress={false} swipeToDismiss>
      <View style={styles.hero}>
        {thumbnailSource ? <CachedImage source={thumbnailSource} style={styles.thumbnail} resizeMode="cover" /> : null}
        <View style={styles.heroShade} />
        <Ionicons name="play-circle" size={56} color="#FFFFFF" />
      </View>
      <Text style={styles.heading}>Continue Watching</Text>
      <Text style={styles.title} numberOfLines={2}>
        {title}
      </Text>
      <View style={styles.timeRow}>
        <Text style={styles.timeLabel}>Resume from</Text>
        <Text style={styles.timeValue}>
          {formatWatchTime(positionSeconds)}
          {durationSeconds > 0 ? ` / ${formatWatchTime(durationSeconds)}` : ""}
        </Text>
      </View>
      {durationSeconds > 0 ? (
        <>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${percent}%` }]} />
          </View>
          <Text style={styles.remainingText}>{formatWatchTime(remainingSeconds)} remaining</Text>
        </>
      ) : null}
      <TouchableOpacity style={styles.primaryButton} onPress={onContinue} activeOpacity={0.9}>
        <Ionicons name="play" size={18} color="#FFFFFF" />
        <Text style={styles.primaryText}>Continue Watching</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={onStartOver} activeOpacity={0.9}>
        <Ionicons name="refresh" size={18} color="#111827" />
        <Text style={styles.secondaryText}>Start From Beginning</Text>
      </TouchableOpacity>
    </BaseModal>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: 138,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbnail: {
    ...StyleSheet.absoluteFillObject,
  },
  heroShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.38)",
  },
  heading: {
    marginTop: 18,
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  title: {
    marginTop: 8,
    color: "#374151",
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "800",
    textAlign: "center",
  },
  timeRow: {
    marginTop: 14,
    alignItems: "center",
  },
  timeLabel: {
    color: "#6B7280",
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  timeValue: {
    marginTop: 3,
    color: "#111827",
    fontSize: 14,
    fontWeight: "900",
    textAlign: "center",
  },
  progressTrack: {
    height: 7,
    borderRadius: 7,
    overflow: "hidden",
    backgroundColor: "#E5E7EB",
    marginTop: 18,
  },
  progressFill: {
    height: "100%",
    borderRadius: 7,
    backgroundColor: "#6D4CFF",
  },
  remainingText: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  primaryButton: {
    marginTop: 18,
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#6D4CFF",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  primaryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  secondaryButton: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  secondaryText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "800",
  },
});
