import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BaseModal from "./BaseModal";

export default function UploadProgressModal({
  visible,
  progress = 0,
  title = "Uploading",
  fileName,
  currentIndex = 0,
  total = 0,
  chunked = false,
  cancelling = false,
  speedBps = 0,
  remainingSeconds = null,
  uploadedBytes = 0,
  totalBytes = 0,
  phase = "",
  currentChunk = 0,
  totalChunks = 0,
  canCancel = true,
  onCancel,
}) {
  const percent = Math.max(0, Math.min(100, Math.round((Number(progress) || 0) * 100)));
  const itemText = total > 1 && currentIndex > 0 ? `Item ${currentIndex} of ${total}` : null;
  const speedText = formatSpeed(speedBps);
  const etaText = formatEta(remainingSeconds);
  const bytesText = formatByteProgress(uploadedBytes, totalBytes);
  const chunkText = totalChunks > 0 ? `Chunk ${Math.min(Number(currentChunk || 0), Number(totalChunks))}/${totalChunks}` : "";
  const phaseText = formatPhase(phase);

  return (
    <BaseModal
      visible={visible}
      onClose={undefined}
      dismissOnBackdropPress={false}
      swipeToDismiss={false}
      position="bottom"
    >
      <View style={styles.header}>
        <View style={styles.iconBox}>
          <Ionicons name={chunked ? "layers-outline" : "cloud-upload-outline"} size={24} color="#6D4CFF" />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {itemText || (chunked ? "Large video upload" : "Keeping your upload steady")}
          </Text>
        </View>
        <Text style={styles.percent}>{percent}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(4, percent)}%` }]} />
      </View>
      {fileName ? (
        <Text style={styles.fileName} numberOfLines={2}>
          {fileName}
        </Text>
      ) : null}
      {(bytesText || chunkText || phaseText) ? (
        <View style={styles.detailRow}>
          {bytesText ? <Text style={styles.detailText}>{bytesText}</Text> : null}
          {chunkText ? <Text style={styles.detailText}>{chunkText}</Text> : null}
          {phaseText ? <Text style={styles.detailText}>{phaseText}</Text> : null}
        </View>
      ) : null}
      {(speedText || etaText) ? (
        <View style={styles.metaRow}>
          {speedText ? (
            <View style={styles.metaPill}>
              <Ionicons name="speedometer-outline" size={14} color="#6D4CFF" />
              <Text style={styles.metaText}>{speedText}</Text>
            </View>
          ) : null}
          {etaText ? (
            <View style={styles.metaPill}>
              <Ionicons name="time-outline" size={14} color="#6D4CFF" />
              <Text style={styles.metaText}>{etaText}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {canCancel ? (
        <TouchableOpacity
          style={[styles.cancelButton, cancelling && styles.cancelButtonDisabled]}
          onPress={onCancel}
          disabled={cancelling}
          activeOpacity={0.9}
        >
          {cancelling ? (
            <ActivityIndicator color="#DC2626" />
          ) : (
            <>
              <Ionicons name="close-circle-outline" size={18} color="#DC2626" />
              <Text style={styles.cancelText}>Cancel Upload</Text>
            </>
          )}
        </TouchableOpacity>
      ) : null}
    </BaseModal>
  );
}

const formatSpeed = (bytesPerSecond) => {
  const value = Number(bytesPerSecond || 0);
  if (value <= 0) return "";
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB/s`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB/s`;
};

const formatEta = (seconds) => {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return "";
  if (value < 60) return `${Math.ceil(value)}s left`;
  return `${Math.ceil(value / 60)}m left`;
};

const formatBytes = (bytes) => {
  const value = Number(bytes || 0);
  if (value <= 0) return "0 B";
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const formatByteProgress = (uploadedBytes, totalBytes) => {
  const uploaded = Number(uploadedBytes || 0);
  const totalValue = Number(totalBytes || 0);
  if (uploaded <= 0 && totalValue <= 0) return "";
  if (totalValue > 0) return `${formatBytes(uploaded)} / ${formatBytes(totalValue)}`;
  return formatBytes(uploaded);
};

const formatPhase = (phase) => {
  const value = String(phase || "").trim();
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");
};

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "900",
  },
  subtitle: {
    marginTop: 2,
    color: "#6B7280",
    fontSize: 12,
    fontWeight: "700",
  },
  percent: {
    color: "#6D4CFF",
    fontSize: 17,
    fontWeight: "900",
  },
  track: {
    height: 10,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#E5E7EB",
    marginTop: 18,
  },
  fill: {
    height: "100%",
    borderRadius: 10,
    backgroundColor: "#6D4CFF",
  },
  fileName: {
    marginTop: 12,
    color: "#374151",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
  },
  detailRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  detailText: {
    color: "#6B7280",
    fontSize: 12,
    fontWeight: "800",
  },
  metaRow: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  metaPill: {
    minHeight: 32,
    borderRadius: 999,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F5F3FF",
  },
  metaText: {
    color: "#4C1D95",
    fontSize: 12,
    fontWeight: "900",
  },
  cancelButton: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  cancelButtonDisabled: {
    opacity: 0.7,
  },
  cancelText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "900",
  },
});
