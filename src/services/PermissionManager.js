import { Alert, Linking, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { UPLOAD_CATEGORIES, normalizeUploadCategory } from "../utils/pickerUtils";

const grantedStatuses = new Set(["granted", "limited"]);

const normalizePermission = (result, source) => {
  const status = result?.status;
  const granted = Boolean(result?.granted || grantedStatuses.has(status));
  const canAskAgain = result?.canAskAgain !== false;

  return {
    granted,
    status,
    canAskAgain,
    permanent: !granted && !canAskAgain,
    source,
    raw: result,
  };
};

const openSettings = async () => {
  try {
    await Linking.openSettings();
  } catch {
    Alert.alert("Settings unavailable", "Open device settings and allow permissions for Family Media Hub.");
  }
};

export const PermissionManager = {
  openSettings,

  checkLocationPermission: async () => {
    const result = await Location.getForegroundPermissionsAsync();
    return normalizePermission(result, "location");
  },

  requestLocationPermission: async () => {
    const result = await Location.requestForegroundPermissionsAsync();
    return normalizePermission(result, "location");
  },

  checkMediaPermissions: async () => {
    const result = await ImagePicker.getMediaLibraryPermissionsAsync();
    return normalizePermission(result, "media-library");
  },

  requestMediaPermissions: async () => {
    const result = await ImagePicker.requestMediaLibraryPermissionsAsync();
    return normalizePermission(result, "media-library");
  },

  checkFilePermissions: async () => ({
    granted: true,
    status: "granted",
    canAskAgain: false,
    source: "document-picker",
  }),

  requestFilePermissions: async () => ({
    granted: true,
    status: "granted",
    canAskAgain: false,
    source: "document-picker",
  }),

  checkNotificationPermissions: async () => ({
    granted: true,
    status: Platform.OS === "web" ? "unsupported" : "not-required",
    canAskAgain: false,
    source: "notifications",
  }),

  checkUploadPermissions: async (category) => {
    const normalized = normalizeUploadCategory(category);
    const location = await PermissionManager.checkLocationPermission();
    const media =
      normalized === UPLOAD_CATEGORIES.FILES
        ? await PermissionManager.checkFilePermissions()
        : await PermissionManager.checkMediaPermissions();

    return {
      granted: Boolean(location.granted && media.granted),
      location,
      media,
    };
  },

  requestUploadPermissions: async (category) => {
    const normalized = normalizeUploadCategory(category);
    const location = await PermissionManager.requestLocationPermission();

    if (!location.granted) {
      return {
        granted: false,
        location,
        media: null,
      };
    }

    const media =
      normalized === UPLOAD_CATEGORIES.FILES
        ? await PermissionManager.requestFilePermissions()
        : await PermissionManager.requestMediaPermissions();

    return {
      granted: Boolean(location.granted && media.granted),
      location,
      media,
    };
  },
};

export default PermissionManager;
