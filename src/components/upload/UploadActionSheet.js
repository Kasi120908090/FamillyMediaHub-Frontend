import React, { memo, useEffect, useMemo, useRef } from "react";
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { UPLOAD_CATEGORIES } from "../../utils/pickerUtils";
import UploadOptionCard from "./UploadOptionCard";

const triggerSelection = () => {
  try {
    const optionalRequire = eval("require");
    const Haptics = optionalRequire("expo-haptics");
    Haptics?.selectionAsync?.();
  } catch {}
};

const uploadOptions = [
  {
    category: UPLOAD_CATEGORIES.IMAGES,
    icon: "image-outline",
    title: "Photos",
    description: "Upload images from your gallery",
  },
  {
    category: UPLOAD_CATEGORIES.VIDEOS,
    icon: "videocam-outline",
    title: "Videos",
    description: "Upload videos from your gallery",
  },
  {
    category: UPLOAD_CATEGORIES.FILES,
    icon: "folder-outline",
    title: "Files",
    description: "Upload documents and files",
  },
];

const UploadActionSheet = memo(function UploadActionSheet({
  visible,
  disabled = false,
  onClose,
  onSelect,
}) {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const primary = theme.primary || "#6D4CFF";
  const isDark = Boolean(theme.isDark);

  useEffect(() => {
    Animated.spring(progress, {
      toValue: visible ? 1 : 0,
      damping: 19,
      stiffness: 210,
      mass: 0.82,
      useNativeDriver: true,
    }).start();

    if (visible) dragY.setValue(0);
  }, [dragY, progress, visible]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => dragY.setValue(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 90 || gesture.vy > 1.05) {
            onClose?.();
            return;
          }

          Animated.spring(dragY, {
            toValue: 0,
            damping: 18,
            stiffness: 180,
            useNativeDriver: true,
          }).start();
        },
      }),
    [dragY, onClose]
  );

  const handleSelect = (category) => {
    triggerSelection();
    onSelect?.(category);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      presentationStyle="overFullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              backgroundColor: isDark ? "rgba(17,24,39,0.96)" : "rgba(255,255,255,0.97)",
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [120, 0],
                  }),
                },
                { translateY: dragY },
              ],
            },
          ]}
        >
          <View style={styles.handle} />
          <Text style={[styles.title, { color: isDark ? "#F9FAFB" : "#111827" }]}>Upload Content</Text>
          <Text style={[styles.subtitle, { color: isDark ? "#CBD5E1" : "#64748B" }]}>
            Choose what you want to add to your family hub.
          </Text>
          <View style={styles.optionList}>
            {uploadOptions.map((option, index) => (
              <UploadOptionCard
                key={option.category}
                {...option}
                color={primary}
                textColor={isDark ? "#F9FAFB" : "#111827"}
                descriptionColor={isDark ? "#CBD5E1" : "#64748B"}
                disabled={disabled}
                progress={progress}
                delayIndex={index}
                onPress={() => handleSelect(option.category)}
              />
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  sheet: {
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.42)",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 20,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 5,
    borderRadius: 5,
    backgroundColor: "#CBD5E1",
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 10,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "600",
  },
  optionList: {
    gap: 2,
  },
});

export default UploadActionSheet;
