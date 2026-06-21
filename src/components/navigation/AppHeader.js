import React, { memo } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SCREEN_HORIZONTAL_PADDING } from "../../theme/spacing";
import { useTheme } from "../../context/ThemeContext";
import { softShadow } from "../media/MediaDesign";
import logo from "../../../assets/logo.png";

const AppHeader = ({
  title,
  onOpenMenu,
  rightContent,
  rightIcon,
  onRightPress,
}) => {
  const { theme } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: theme.header,
          paddingTop: insets.top,
        },
      ]}
    >
      <TouchableOpacity style={styles.headerButton} onPress={onOpenMenu} activeOpacity={0.82}>
        <Ionicons name="menu" size={24} color={theme.primary} />
      </TouchableOpacity>

      <View style={styles.titleWrap}>
        <View style={[styles.brandMark, softShadow]}>
          <Image source={logo} style={styles.brandLogo} resizeMode="contain" />
        </View>
        <View style={styles.titleCopy}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      </View>

      {rightContent ? (
        <View style={styles.rightCluster}>
          <TouchableOpacity
            style={[styles.headerButton, styles.bellButton]}
            onPress={() => navigation.navigate("Notifications")}
            activeOpacity={0.82}
          >
            <Ionicons name="notifications-outline" size={23} color={theme.primary} />
            <View style={styles.notificationDot} />
          </TouchableOpacity>
          <View style={styles.rightSlot}>{rightContent}</View>
        </View>
      ) : rightIcon ? (
        <TouchableOpacity
          style={styles.headerButton}
          onPress={onRightPress}
          disabled={!onRightPress}
        >
          <Ionicons name={rightIcon} size={23} color={theme.primary} />
        </TouchableOpacity>
      ) : (
        <View style={styles.headerButton} />
      )}
    </View>
  );
};

export default memo(AppHeader);

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SCREEN_HORIZONTAL_PADDING,
    paddingBottom: 8,
    gap: 8,
  },

  headerButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  titleWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },

  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#4C1DFF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },

  brandLogo: {
    width: 28,
    height: 28,
  },

  titleCopy: {
    flex: 1,
  },

  headerTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#111827",
    textAlign: "left",
  },

  rightSlot: {
    minWidth: 44,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  rightCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  bellButton: {
    position: "relative",
  },
  notificationDot: {
    position: "absolute",
    right: 9,
    top: 9,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FF3D7F",
    borderWidth: 1,
    borderColor: "#FFFFFF",
  },
});
