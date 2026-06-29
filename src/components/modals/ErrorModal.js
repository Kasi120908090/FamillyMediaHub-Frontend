import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BaseModal from "./BaseModal";

export default function ErrorModal({
  visible,
  title = "Something went wrong",
  message,
  details,
  primaryLabel = "OK",
  secondaryLabel,
  onPrimary,
  onSecondary,
  onClose,
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <BaseModal visible={visible} onClose={onClose}>
      <View style={styles.center}>
        <View style={styles.iconWrap}>
          <Ionicons name="alert" size={34} color="#FFFFFF" />
        </View>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
      {details ? (
        <>
          <TouchableOpacity style={styles.detailsToggle} onPress={() => setExpanded((value) => !value)}>
            <Text style={styles.detailsToggleText}>{expanded ? "Hide details" : "Show details"}</Text>
            <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color="#6D4CFF" />
          </TouchableOpacity>
          {expanded ? (
            <ScrollView style={styles.detailsBox}>
              <Text style={styles.detailsText}>{String(details)}</Text>
            </ScrollView>
          ) : null}
        </>
      ) : null}
      <TouchableOpacity style={styles.button} onPress={onPrimary || onClose} activeOpacity={0.9}>
        <Text style={styles.buttonText}>{primaryLabel}</Text>
      </TouchableOpacity>
      {secondaryLabel ? (
        <TouchableOpacity style={styles.secondaryButton} onPress={onSecondary || onClose} activeOpacity={0.9}>
          <Text style={styles.secondaryButtonText}>{secondaryLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </BaseModal>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    marginTop: 16,
    fontSize: 21,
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
  detailsToggle: {
    marginTop: 16,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  detailsToggleText: {
    color: "#6D4CFF",
    fontSize: 13,
    fontWeight: "800",
  },
  detailsBox: {
    marginTop: 10,
    maxHeight: 130,
    borderRadius: 12,
    backgroundColor: "#111827",
    padding: 12,
  },
  detailsText: {
    color: "#E5E7EB",
    fontSize: 12,
    lineHeight: 18,
  },
  button: {
    marginTop: 18,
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
  secondaryButton: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#374151",
    fontSize: 15,
    fontWeight: "900",
  },
});
