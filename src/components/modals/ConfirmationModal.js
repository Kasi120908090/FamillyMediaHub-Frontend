import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BaseModal from "./BaseModal";

export default function ConfirmationModal({
  visible,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}) {
  return (
    <BaseModal visible={visible} onClose={onCancel}>
      <View style={styles.iconWrap}>
        <Ionicons name={destructive ? "trash-outline" : "help-circle-outline"} size={32} color={destructive ? "#DC2626" : "#6D4CFF"} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <TouchableOpacity
        style={[styles.confirmButton, destructive && styles.destructiveButton]}
        onPress={onConfirm}
        activeOpacity={0.9}
      >
        <Text style={styles.confirmText}>{confirmLabel}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.cancelButton} onPress={onCancel} activeOpacity={0.9}>
        <Text style={styles.cancelText}>{cancelLabel}</Text>
      </TouchableOpacity>
    </BaseModal>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    alignSelf: "center",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    marginTop: 16,
    color: "#111827",
    fontSize: 21,
    fontWeight: "900",
    textAlign: "center",
  },
  message: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  confirmButton: {
    marginTop: 20,
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  destructiveButton: {
    backgroundColor: "#DC2626",
  },
  confirmText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  cancelButton: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "800",
  },
});
