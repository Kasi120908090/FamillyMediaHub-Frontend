import React from "react";
import { Modal, StyleSheet, Text, View } from "react-native";

export default function UploadPreviewModal({ visible, count = 0, onRequestClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
      <View style={styles.root}>
        <View style={styles.card}>
          <Text style={styles.title}>{count} items selected</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  card: {
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    padding: 20,
  },
  title: {
    color: "#111827",
    fontWeight: "900",
  },
});
