import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Animated, // Import Animated
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import MediaViewer from "../../components/media/MediaViewer"; // Import MediaViewer
import VideoThumbnail from "../../components/media/VideoThumbnail";
import { ErrorModal, SuccessModal, UploadProgressModal } from "../../components/modals";
import { UploadSuccessModal } from "../../components/upload";
import { softShadow, ui } from "../../components/media/MediaDesign";
import { mediaService } from "../../services/mediaService";
import PermissionManager from "../../services/PermissionManager";
import { useAuth } from "../../hooks/useAuth";
import useUploadPicker from "../../hooks/useUploadPicker";
import { SCREEN_HORIZONTAL_PADDING } from "../../theme/spacing";
import { isParentAdminReady } from "../../utils/auth";
import {
  getUploadFileExtension,
  normalizeUploadCategory,
} from "../../utils/pickerUtils";

const uploadTypes = [
  { id: "images", label: "Image", icon: "image-outline" },
  { id: "videos", label: "Video", icon: "videocam-outline" },
  { id: "files", label: "File", icon: "document-outline" },
];

const getDetectedUploadCategory = (file, fallbackCategory = "files") => {
  const mimeType = String(file?.type || file?.mimeType || "").toLowerCase();
  const extension = getUploadFileExtension(file?.name || file?.fileName || file?.uri);

  if (mimeType.startsWith("video/") || ["mp4", "mov", "m4v", "webm", "mkv", "avi", "3gp"].includes(extension)) {
    return "videos";
  }

  if (mimeType.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "bmp"].includes(extension)) {
    return "images";
  }

  return fallbackCategory || "files";
};
const uploadDestinationByCategory = {
  images: "Images",
  videos: "Videos",
  files: "Files",
};

const uploadActionTextByCategory = {
  images: "Upload Image",
  videos: "Upload Video",
  files: "Upload File",
};

const uploadPickerTitleByCategory = {
  images: "Tap to choose images",
  videos: "Tap to choose videos",
  files: "Tap to choose files",
};

const uploadPickerSubtitleByCategory = {
  images: "Photos from your gallery",
  videos: "Videos from your gallery",
  files: "Documents and other files",
};

const browseTextByCategory = {
  images: "Browse Images",
  videos: "Browse Videos",
  files: "Browse Files",
};

const formatBytes = (bytes = 0) => {
  const value = Number(bytes || 0);

  if (!value) {
    return "";
  }

  if (value < 1024 * 1024) {
    return `${Math.max(1, Math.round(value / 1024))} KB`;
  }

  return `${(value / (1024 * 1024)).toFixed(value > 10 * 1024 * 1024 ? 0 : 1)} MB`;
};

// New AnimatedPreviewCard component
const AnimatedPreviewCard = React.memo(function AnimatedPreviewCard({
  file,
  index,
  category,
  isRemoving,
  onRemove, // This is the original remove handler for the button
  onAnimationEnd, // This is called when exit animation finishes
  onPress, // For opening full-screen viewer
}) {
  const animValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isRemoving) {
      Animated.timing(animValue, {
        toValue: 0,
        duration: 250, // Exit animation duration
        useNativeDriver: true,
      }).start(() => {
        onAnimationEnd(file.uri); // Notify parent to actually remove
      });
    } else {
      // Entry animation
      Animated.spring(animValue, {
        toValue: 1,
        damping: 15,
        stiffness: 100,
        useNativeDriver: true,
      }).start();
    }
  }, [isRemoving, animValue, onAnimationEnd, file.uri]);

  const animatedStyle = {
    opacity: animValue,
    transform: [
      {
        scale: animValue.interpolate({
          inputRange: [0, 1],
          outputRange: [0.8, 1],
        }),
      },
      {
        translateY: animValue.interpolate({
          inputRange: [0, 1],
          outputRange: [20, 0],
        }),
      },
    ],
  };

  const isChunked = mediaService.shouldUseChunkedUpload({ category, file });

  return (
    <Animated.View key={file.uri} style={[styles.previewCard, softShadow, animatedStyle]}>
      <TouchableOpacity
        style={styles.previewMediaWrap}
        onPress={() => onPress(index)} // Open viewer on tap
      >
        {category === "images" ? (
          <Image source={{ uri: file.uri }} style={styles.previewMedia} />
        ) : category === "videos" ? (
          <VideoThumbnail item={file} style={styles.previewMedia} />
        ) : (
          <View style={[styles.previewMedia, styles.fileIconPlaceholder]}>
            <Ionicons name="document-text" size={48} color={ui.purple} />
          </View>
        )}

        <TouchableOpacity // Remove button is still separate
          style={styles.removeBadge}
          onPress={() => onRemove(index)} // Call original remove handler
          activeOpacity={0.7}
        >
          <Ionicons name="close" size={16} color="#fff" />
        </TouchableOpacity>

        {isChunked && (
          <View style={styles.chunkedBadge}>
            <Ionicons name="flash" size={12} color="#fff" />
            <Text style={styles.chunkedBadgeText}>Large</Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.previewInfo}>
        <Text style={styles.previewName} numberOfLines={1}>
          {file.name}
        </Text>
        <View style={styles.previewMetaRow}>
          <Text style={styles.previewSize}>{formatBytes(file.size)}</Text>
          {file.duration ? (
            <Text style={styles.previewDuration}>
              {" â€¢ "}
              {Math.round(file.duration)}s
            </Text>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
});

const createUploadId = () =>
  `upload-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export default function UploadScreen({ navigation, route }) {
  const { category: initialCategory, openPicker } = route?.params || {};
  const {
    currentUser,
    parentDevices,
    profile,
    canManageMedia,
    refreshDevices,
    uploadMedia,
    cancelMediaUpload,
    isSubmitting,
  } = useAuth();
  const { pickUploadFiles } = useUploadPicker();
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [pendingRemovalFiles, setPendingRemovalFiles] = useState(new Set()); // New state for removal animation
  const [category, setCategory] = useState("images");
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [selectedUploadChildId, setSelectedUploadChildId] = useState(null);
  const [isUploadStarting, setIsUploadStarting] = useState(false);
  const [isPickingFile, setIsPickingFile] = useState(false);
  const [isPermissionRequesting, setIsPermissionRequesting] = useState(false);
  const [permissionSheetVisible, setPermissionSheetVisible] = useState(false);
  const [activeUploadId, setActiveUploadId] = useState(null);
  const [activeUploadMode, setActiveUploadMode] = useState("standard");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSpeedBps, setUploadSpeedBps] = useState(0);
  const [uploadRemainingSeconds, setUploadRemainingSeconds] = useState(null);
  const [uploadTransferredBytes, setUploadTransferredBytes] = useState(0);
  const [uploadTotalBytes, setUploadTotalBytes] = useState(0);
  const [uploadPhase, setUploadPhase] = useState("preparing");
  const [activeUploadChunk, setActiveUploadChunk] = useState(0);
  const [activeUploadChunksTotal, setActiveUploadChunksTotal] = useState(0);
  const [isCancellingUpload, setIsCancellingUpload] = useState(false);
  const uploadAbortControllerRef = useRef(null);
  const uploadCancelRequestedRef = useRef(false);
  const permissionRequestRef = useRef(false);
  const pickerOpenRef = useRef(false);
  const uploadInFlightRef = useRef(false);
  const permissionPromptResolverRef = useRef(null);
  const permissionSheetAnim = useRef(new Animated.Value(0)).current;
  const lastProgressRef = useRef(0);
  const lastProgressAtRef = useRef(0);
  const lastProgressBytesRef = useRef(0);
  const activeUploadIdRef = useRef(null);
  const activeUploadModeRef = useRef("standard");
  const [activeUploadFileName, setActiveUploadFileName] = useState("");
  const [activeUploadIndex, setActiveUploadIndex] = useState(0);
  const [activeUploadTotal, setActiveUploadTotal] = useState(0);
  const [previewViewerVisible, setPreviewViewerVisible] = useState(false); // State for preview viewer visibility
  const [previewViewerIndex, setPreviewViewerIndex] = useState(0); // State for preview viewer initial index
  const [uploadFeedback, setUploadFeedback] = useState(null);

  const isParentAccount = isParentAdminReady(currentUser);
  const loggedInChildId =
    currentUser?.child_id ??
    currentUser?.childId ??
    currentUser?.child_profile_id ??
    currentUser?.childProfileId ??
    currentUser?.child?.id ??
    currentUser?.child_profile?.id ??
    currentUser?.childProfile?.id ??
    currentUser?.profile?.id ??
    currentUser?.id ??
    null;
  const isViewOnly = !canManageMedia;
  const selectedFileCount = selectedFiles.length;

  useEffect(() => {
    if (isParentAccount) {
      refreshDevices().catch(() => {});
    }
  }, [isParentAccount, refreshDevices]);

  useEffect(() => {
    const normalizedInitialCategory = initialCategory ? normalizeUploadCategory(initialCategory) : null;
    if (normalizedInitialCategory && normalizedInitialCategory !== category) {
      setCategory(normalizedInitialCategory);
      setSelectedFiles([]);
    }
  }, [category, initialCategory]);

  const childOptions = useMemo(() => {
    if (!isParentAccount) {
      return [{ id: loggedInChildId, label: `${profile.name} (current child account)` }];
    }

    return [];
  }, [isParentAccount, loggedInChildId, profile.name]);

  const uploadInProgress = isUploadStarting || isSubmitting;
  const canShowCancelUpload = uploadInProgress && !isViewOnly;

  useEffect(() => {
    if (!isParentAccount) {
      setSelectedUploadChildId(loggedInChildId);
      return;
    }

    setSelectedUploadChildId(null);
  }, [
    childOptions,
    isParentAccount,
    loggedInChildId,
  ]);

  useEffect(() => {
    Animated.timing(permissionSheetAnim, {
      toValue: permissionSheetVisible ? 1 : 0,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [permissionSheetAnim, permissionSheetVisible]);

  const showLocationPermissionSheet = useCallback(
    () =>
      new Promise((resolve) => {
        permissionPromptResolverRef.current = resolve;
        setPermissionSheetVisible(true);
      }),
    []
  );

  const resolveLocationPermissionSheet = useCallback((accepted) => {
    const resolver = permissionPromptResolverRef.current;
    permissionPromptResolverRef.current = null;
    setPermissionSheetVisible(false);
    resolver?.(accepted);
  }, []);

  const showPermissionDeniedAlert = useCallback((permission, fallbackMessage) => {
    Alert.alert(
      permission?.permanent ? "Permission blocked" : "Permission needed",
      permission?.permanent
        ? "Open Settings and allow permissions for Family Media Hub to continue."
        : fallbackMessage,
      permission?.permanent
        ? [
            { text: "Not Now", style: "cancel" },
            {
              text: "Open Settings",
              onPress: () => {
                PermissionManager.openSettings?.();
                Linking.openSettings?.().catch(() => {});
              },
            },
          ]
        : [{ text: "OK" }]
    );
  }, []);

  const ensureUploadPermissions = useCallback(
    async (activeCategory) => {
      if (permissionRequestRef.current) {
        return false;
      }

      permissionRequestRef.current = true;
      setIsPermissionRequesting(true);

      try {
        const location = await PermissionManager.checkLocationPermission();
        if (!location.granted) {
          const accepted = await showLocationPermissionSheet();
          if (!accepted) {
            return false;
          }

          const requestedLocation = await PermissionManager.requestLocationPermission();
          if (!requestedLocation.granted) {
            showPermissionDeniedAlert(
              requestedLocation,
              "Location permission is required to discover your local media server before upload."
            );
            return false;
          }
        }

        const normalized = normalizeUploadCategory(activeCategory);
        const media =
          normalized === "files"
            ? await PermissionManager.checkFilePermissions()
            : await PermissionManager.checkMediaPermissions();

        if (media.granted) {
          return true;
        }

        const requestedMedia =
          normalized === "files"
            ? await PermissionManager.requestFilePermissions()
            : await PermissionManager.requestMediaPermissions();

        if (!requestedMedia.granted) {
          showPermissionDeniedAlert(
            requestedMedia,
            normalized === "files"
              ? "File access is required to select documents for upload."
              : "Media library access is required to select photos and videos for upload."
          );
          return false;
        }

        return true;
      } finally {
        permissionRequestRef.current = false;
        setIsPermissionRequesting(false);
      }
    },
    [showLocationPermissionSheet, showPermissionDeniedAlert]
  );

  const handlePickFile = async (overrideCategory) => {
    if (isPickingFile || pickerOpenRef.current || isPermissionRequesting || uploadInProgress) {
      return;
    }

    const activeCategory = normalizeUploadCategory(overrideCategory || category);

    if (isViewOnly) {
      Alert.alert("View only", "Switch back to your own account to upload media.");
      return;
    }

    try {
      const permissionsGranted = await ensureUploadPermissions(activeCategory);
      if (!permissionsGranted) {
        return;
      }

      pickerOpenRef.current = true;
      setIsPickingFile(true);

      const files = await pickUploadFiles(activeCategory, { skipPermission: true });
      if (files.length) {
        setCategory(activeCategory);
        setSelectedFiles(files);
      }
    } finally {
      pickerOpenRef.current = false;
      setIsPickingFile(false);
    }
  };

  useEffect(() => {
    if (openPicker && initialCategory) {
      handlePickFile(normalizeUploadCategory(initialCategory));
    }
  }, [openPicker, initialCategory]);

  const handleRemoveFile = useCallback((indexToRemove) => {
    const fileToRemove = selectedFiles[indexToRemove];
    if (fileToRemove) {
      setPendingRemovalFiles((prev) => new Set(prev).add(fileToRemove.uri));
    }
  }, [selectedFiles]);

  const handleAnimationEnd = useCallback((fileUri) => {
    setSelectedFiles((prev) => prev.filter((file) => file.uri !== fileUri));
    setPendingRemovalFiles((prev) => {
      const next = new Set(prev);
      next.delete(fileUri);
      return next;
    });
  }, []);

  const handleOpenPreviewViewer = useCallback((index) => {
    setPreviewViewerIndex(index);
    setPreviewViewerVisible(true);
  }, []);

  const handleClosePreviewViewer = useCallback(() => setPreviewViewerVisible(false), []);

  const closeUploadFeedback = useCallback(() => {
    setUploadFeedback(null);
  }, []);

  const handleSuccessPrimary = useCallback(() => {
    const destinationTab = uploadFeedback?.destinationTab;
    setUploadFeedback(null);

    if (destinationTab) {
      const parentNavigation = navigation.getParent?.() || navigation;
      parentNavigation.navigate("MainTabs", {
        screen: "Gallery",
        params: { mediaTab: destinationTab },
      });
    }
  }, [navigation, uploadFeedback]);

  const getUploadLocationPayload = useCallback(async () => {
    const permission = await PermissionManager.checkLocationPermission();
    if (!permission.granted) {
      return {};
    }

    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        console.log("[Upload] Location unavailable. Device location services are turned off.");
        return {};
      }

      const timeout = new Promise((resolve) => {
        setTimeout(() => resolve(null), 3500);
      });
      const currentLocation = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        timeout,
      ]);

      const latitude = currentLocation?.coords?.latitude;
      const longitude = currentLocation?.coords?.longitude;
      const locationAccuracy = currentLocation?.coords?.accuracy;

      if (typeof latitude === "number" && typeof longitude === "number") {
        return {
          latitude,
          longitude,
          location_accuracy:
            typeof locationAccuracy === "number" ? locationAccuracy : undefined,
          location_source: "device",
        };
      }
    } catch (locationError) {
      console.log(
        `[Upload] Location unavailable. Continuing upload without device GPS. ${locationError?.message || ""}`.trim()
      );
    }

    return {};
  }, []);

  const handleUpload = async () => {
    if (uploadInProgress || uploadInFlightRef.current) {
      return;
    }

    if (isViewOnly) {
      Alert.alert("View only", "Switch back to your own account to upload media.");
      return;
    }

    if (!isParentAccount && !loggedInChildId) {
      Alert.alert("Child required", "This child account could not be identified for upload.");
      return;
    }

    if (!selectedFiles.length) {
      Alert.alert("File required", "Choose a file to upload first.");
      return;
    }

    const permissionsGranted = await ensureUploadPermissions(category);
    if (!permissionsGranted) {
      return;
    }

    const locationPayload = await getUploadLocationPayload();

    const abortController =
      typeof AbortController !== "undefined" ? new AbortController() : null;

    uploadInFlightRef.current = true;
    uploadAbortControllerRef.current = abortController;
    uploadCancelRequestedRef.current = false;
    activeUploadIdRef.current = null;
    activeUploadModeRef.current = "standard";
    setActiveUploadId(null);
    setActiveUploadMode("standard");
    setUploadProgress(0);
    setUploadSpeedBps(0);
    setUploadRemainingSeconds(null);
    setUploadTransferredBytes(0);
    setUploadTotalBytes(0);
    setUploadPhase("preparing");
    setActiveUploadChunk(0);
    setActiveUploadChunksTotal(0);
    lastProgressRef.current = 0;
    lastProgressAtRef.current = Date.now();
    lastProgressBytesRef.current = 0;
    setIsCancellingUpload(false);
    setIsUploadStarting(true);
    setActiveUploadTotal(selectedFiles.length);
    const totalUploadBytes = selectedFiles.reduce(
      (sum, file) => sum + Math.max(0, Number(file.size || file.fileSize || 0)),
      0
    );
    setUploadTotalBytes(totalUploadBytes);

    // Requirement 6: Initial trace for the upload batch
    console.log("[UploadScreen] Starting batch upload for", selectedFiles.length, "items.");

    try {
      if (uploadCancelRequestedRef.current || abortController?.signal?.aborted) {
        const abortError = new Error("Upload cancelled");
        abortError.name = "AbortError";
        throw abortError;
      }

      for (let fileIndex = 0; fileIndex < selectedFiles.length; fileIndex += 1) {
        let file = selectedFiles[fileIndex];
        const uploadId = createUploadId();

        // Requirement 4: Validate selected media object before uploading.
        // Native FormData requires 'uri', 'name', and 'type' to be valid for file parts.
        if (!file.uri) {
          throw new Error(`Item ${fileIndex + 1} is missing a file URI.`);
        }

        const effectiveCategory = getDetectedUploadCategory(file, category);
        const fileExt = getUploadFileExtension(file.name || file.fileName || file.uri) ||
          (effectiveCategory === "videos" ? "mp4" : effectiveCategory === "images" ? "jpg" : "bin");
        const resolvedFile = {
          ...file,
          name: file.name || file.fileName || `upload_${Date.now()}_${fileIndex}.${fileExt}`,
          type: file.type || file.mimeType ||
            (effectiveCategory === "videos"
              ? "video/mp4"
              : effectiveCategory === "images"
                ? "image/jpeg"
                : "application/octet-stream"),
        };

        const willUseChunkedUpload = mediaService.shouldUseChunkedUpload({
          category: effectiveCategory,
          file: resolvedFile,
        });
        const completedBytesBeforeFile = selectedFiles
          .slice(0, fileIndex)
          .reduce((sum, previousFile) => sum + Math.max(0, Number(previousFile.size || previousFile.fileSize || 0)), 0);
        const currentFileSize = Math.max(0, Number(resolvedFile.size || resolvedFile.fileSize || 0));

        activeUploadIdRef.current = uploadId;
        activeUploadModeRef.current = willUseChunkedUpload ? "chunked" : "standard";
        setActiveUploadId(uploadId);
        setActiveUploadMode(willUseChunkedUpload ? "chunked" : "standard");
        setActiveUploadFileName(resolvedFile.name);
        setActiveUploadIndex(fileIndex + 1);
        setUploadPhase("preparing");
        setActiveUploadChunk(0);
        setActiveUploadChunksTotal(0);
        const completedProgress = totalUploadBytes > 0
          ? completedBytesBeforeFile / totalUploadBytes
          : fileIndex / selectedFiles.length;
        lastProgressRef.current = completedProgress;
        lastProgressBytesRef.current = completedBytesBeforeFile;
        lastProgressAtRef.current = Date.now();
        setUploadTransferredBytes(completedBytesBeforeFile);
        setUploadProgress(completedProgress);

        // Requirement 6: Log the media object specifically
        console.log(`[UploadScreen] Dispatching item ${fileIndex + 1}/${selectedFiles.length}:`, file);

        // Requirement 2 & 5: Construct payload matching backend API contract.
        // We include 'media_type' and 'file' field names as per backend requirements.
        const targetChildId = selectedUploadChildId || (isParentAccount ? null : loggedInChildId);

        const payload = {
          upload_id: uploadId,
          // Use the state-managed child ID to ensure explicit selections are respected.
          child_id: targetChildId ? Number(targetChildId) : null,
          device_id: isParentAccount && selectedDeviceId ? selectedDeviceId : null,
          media_type: effectiveCategory,
          category: effectiveCategory,
          file: resolvedFile,           // Hint: Field name must be 'file'
          ...locationPayload,
        };

        // Requirement 6: Clean the payload.
        // Prevents sending "undefined" or "null" strings which break Pydantic integer validation.
        const cleanPayload = Object.fromEntries(
          Object.entries(payload).filter(([_, v]) => v !== undefined && v !== null)
        );
        // The file is already part of cleanPayload. No need to re-attach.

        console.log("[UploadScreen] FormData Fields:", Object.keys(cleanPayload));
        console.log("[UploadScreen] Payload Summary (Redacted):",
          JSON.stringify({ ...cleanPayload, file: `[File: ${file.name}]` }, null, 2)
        );

        await uploadMedia(cleanPayload, {
          signal: abortController?.signal,
          onUploadStart: ({ uploadId: serverUploadId, mode, totalChunks }) => {
            if (serverUploadId) {
              activeUploadIdRef.current = serverUploadId;
              setActiveUploadId(serverUploadId);
            }
            activeUploadModeRef.current = mode || "standard";
            setActiveUploadMode(mode || "standard");
            setActiveUploadChunksTotal(Number(totalChunks || 0));
            setActiveUploadChunk(0);
          },
          onProgress: ({ progress, uploadedBytes, totalBytes, uploadSpeedBps, uploadedChunks, totalChunks, phase }) => {
            const itemProgress = Math.max(0, Math.min(1, Number(progress) || 0));
            const reportedFileTotal = Math.max(0, Number(totalBytes || currentFileSize || 0));
            const itemUploadedBytes = uploadedBytes !== undefined && uploadedBytes !== null
              ? Math.max(0, Number(uploadedBytes) || 0)
              : reportedFileTotal > 0
                ? itemProgress * reportedFileTotal
                : itemProgress * currentFileSize;
            const overallUploadedBytes = totalUploadBytes > 0
              ? Math.min(totalUploadBytes, completedBytesBeforeFile + itemUploadedBytes)
              : 0;
            const overallProgress = totalUploadBytes > 0
              ? overallUploadedBytes / totalUploadBytes
              : (fileIndex + itemProgress) / selectedFiles.length;
            const now = Date.now();
            const elapsedSeconds = Math.max(0.25, (now - lastProgressAtRef.current) / 1000);
            const deltaBytes = Math.max(0, overallUploadedBytes - lastProgressBytesRef.current);
            const computedSpeed = deltaBytes > 0 ? deltaBytes / elapsedSeconds : 0;
            const speed = Number(uploadSpeedBps || 0) > 0 ? Number(uploadSpeedBps) : computedSpeed;
            const remainingBytes = totalUploadBytes > 0 ? Math.max(0, totalUploadBytes - overallUploadedBytes) : 0;
            const progressDelta = Math.max(0, overallProgress - lastProgressRef.current);
            const shouldUpdate =
              overallProgress >= 1 ||
              now - lastProgressAtRef.current >= 500 ||
              progressDelta >= 0.005 ||
              deltaBytes >= 512 * 1024;

            if (
              shouldUpdate
            ) {
              lastProgressRef.current = overallProgress;
              lastProgressAtRef.current = now;
              lastProgressBytesRef.current = overallUploadedBytes;
              setUploadTransferredBytes(overallUploadedBytes);
              setUploadSpeedBps(speed);
              setUploadRemainingSeconds(speed > 0 && remainingBytes > 0 ? remainingBytes / speed : null);
              setUploadProgress(overallProgress);
            }

            if (phase) {
              setUploadPhase(phase);
            }
            if (uploadedChunks !== undefined || totalChunks !== undefined) {
              setActiveUploadChunk(Number(uploadedChunks || 0));
              setActiveUploadChunksTotal((previousTotal) => Number(totalChunks || previousTotal || 0));
            }
          },
        });

        const completedBytesAfterFile = totalUploadBytes > 0
          ? Math.min(totalUploadBytes, completedBytesBeforeFile + currentFileSize)
          : 0;
        const completedOverallProgress = totalUploadBytes > 0
          ? completedBytesAfterFile / totalUploadBytes
          : (fileIndex + 1) / selectedFiles.length;
        lastProgressRef.current = completedOverallProgress;
        lastProgressBytesRef.current = completedBytesAfterFile;
        lastProgressAtRef.current = Date.now();
        setUploadTransferredBytes(completedBytesAfterFile);
        setUploadProgress(completedOverallProgress);
        setUploadPhase("complete");
      }

      const uploadedCount = selectedFiles.length;
      const destinationTab =
        uploadDestinationByCategory[getDetectedUploadCategory(selectedFiles[0], category)] || "Gallery";
      setUploadFeedback({
        type: "success",
        title: "Upload complete",
        message:
          uploadedCount === 1
            ? "Your media was uploaded successfully."
            : `${uploadedCount} items were uploaded successfully.`,
        destinationTab,
        summary: {
          total: uploadedCount,
          images: selectedFiles.filter((file) => getDetectedUploadCategory(file, category) === "images").length,
          videos: selectedFiles.filter((file) => getDetectedUploadCategory(file, category) === "videos").length,
          files: selectedFiles.filter((file) => getDetectedUploadCategory(file, category) === "files").length,
        },
      });
      setSelectedFiles([]);
    } catch (error) {
      if (uploadCancelRequestedRef.current || error?.name === "AbortError") {
        setUploadFeedback({
          type: "cancelled",
          title: "Upload cancelled",
          message: "Your upload was cancelled.",
        });
      } else {
        // Requirement 6 & 7: Log error details and show exact backend validation message.
        const status = error.status;
        const data = error.data;

        console.error(`[UploadScreen] Upload failed. Status: ${status}`);
        console.error(`[UploadScreen] Error message:`, error?.message || error);
        console.error(`[UploadScreen] Error name:`, error?.name);
        console.error(`[UploadScreen] Backend data:`, data ? JSON.stringify(data, null, 2) : data);

        // The api.js already formats validation errors into error.message
        const backendMessage = error.message;

        setUploadFeedback({
          type: "error",
          title: "Upload failed",
          message: backendMessage || error.message,
          details: data ? JSON.stringify(data, null, 2) : error?.stack,
        });
      }
    } finally {
      uploadInFlightRef.current = false;
      uploadAbortControllerRef.current = null;
      uploadCancelRequestedRef.current = false;
      activeUploadIdRef.current = null;
      activeUploadModeRef.current = "standard";
      setActiveUploadId(null);
      setActiveUploadMode("standard");
      // Keep filename visible briefly before clearing to avoid flickering
      setActiveUploadIndex(0);
      setActiveUploadTotal(0);
      setUploadProgress(0);
      setUploadSpeedBps(0);
      setUploadRemainingSeconds(null);
      setUploadTransferredBytes(0);
      setUploadTotalBytes(0);
      setUploadPhase("preparing");
      setActiveUploadChunk(0);
      setActiveUploadChunksTotal(0);
      setIsCancellingUpload(false);
      setIsUploadStarting(false);
      // Clear filename after a short delay to prevent flickering
      setTimeout(() => {
        setActiveUploadFileName("");
      }, 100);
    }
  };

  const handleCancelUpload = async () => {
    const uploadIdToCancel = activeUploadIdRef.current || activeUploadId;
    const uploadModeToCancel = activeUploadModeRef.current || activeUploadMode;

    if (isCancellingUpload || !uploadInProgress) {
      return;
    }

    setIsCancellingUpload(true);
    uploadCancelRequestedRef.current = true;
    uploadAbortControllerRef.current?.abort();

    if (!uploadIdToCancel) {
      return;
    }

    try {
      await cancelMediaUpload(uploadIdToCancel, {
        chunked: uploadModeToCancel === "chunked",
      });
    } catch (error) {
      if (!uploadCancelRequestedRef.current) {
        setUploadFeedback({
          type: "error",
          title: "Cancel failed",
          message: error.message,
        });
      }
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.uploadTopBar}>
          <TouchableOpacity style={styles.closeButton} onPress={() => navigation.goBack()} activeOpacity={0.82}>
            <Ionicons name="close" size={22} color={ui.purple} />
          </TouchableOpacity>
          <View style={styles.uploadTitleWrap}>
            <Text style={styles.heading}>Upload</Text>
            <Text style={styles.subtitle}>
              Add photos, videos, and files to your family hub
            </Text>
          </View>
          <View style={styles.closeButton} />
        </View>
        <Text style={styles.subtitle}>
          Upload images, videos, or files directly to your local backend.
        </Text>

        <Text style={styles.sectionLabel}>Media Type</Text>
        <View style={styles.chipRow}>
          {uploadTypes.map((item) => {
            const active = category === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  setCategory(item.id);
                  setSelectedFiles([]);
                  handlePickFile(item.id);
                }}
              >
                <Ionicons
                  name={item.icon}
                  size={16}
                  color={active ? "#fff" : "#2563EB"}
                />
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {isParentAccount ? (
          <>
            <Text style={styles.sectionLabel}>Choose Device</Text>
            <View style={styles.targetList}>
              <TouchableOpacity
                key="current-device"
                style={[
                  styles.targetCard,
                  selectedDeviceId === null && styles.targetCardActive,
                ]}
                onPress={() => setSelectedDeviceId(null)}
              >
                <Text
                  style={[
                    styles.targetText,
                    selectedDeviceId === null && styles.targetTextActive,
                  ]}
                >
                  Current Device
                </Text>
                <Text
                  style={[
                    styles.targetMeta,
                    selectedDeviceId === null && styles.targetTextActive,
                  ]}
                >
                  Upload directly from this device without linking it to a parent device.
                </Text>
              </TouchableOpacity>

              {parentDevices.length ? (
                parentDevices.map((device) => {
                  const deviceId = device.id;
                  const active = selectedDeviceId === deviceId;
                  const deviceName =
                    device.device_name || device.name || device.model || `Device ${deviceId}`;
                  const deviceMeta =
                    device.device_type || device.platform || device.serial_number || "Linked device";

                  return (
                    <TouchableOpacity
                      key={String(deviceId)}
                      style={[styles.targetCard, active && styles.targetCardActive]}
                      onPress={() => setSelectedDeviceId(deviceId)}
                    >
                      <Text style={[styles.targetText, active && styles.targetTextActive]}>
                        {deviceName}
                      </Text>
                      <Text style={[styles.targetMeta, active && styles.targetTextActive]}>
                        {deviceMeta}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              ) : null}
            </View>

            <Text style={styles.helperText}>
              {selectedDeviceId
                ? "This upload will be saved to the admin account and associated with the selected device."
                : "This upload will be saved to the admin account."}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.sectionLabel}>Upload For</Text>
            <View style={styles.targetList}>
              {childOptions.map((target) => (
                <View key={String(target.id)} style={[styles.targetCard, styles.targetCardActive]}>
                  <Text style={[styles.targetText, styles.targetTextActive]}>{target.label}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {selectedFiles.length > 0 ? (
          <View style={styles.previewWrapper}>
            <View style={styles.previewHeaderRow}>
              <Text style={styles.previewCountLabel}>
                {selectedFileCount} {selectedFileCount === 1 ? "Item" : "Items"} Selected
              </Text>
              <TouchableOpacity
                style={styles.addMoreTextButton}
                onPress={() => handlePickFile(category)}
                disabled={isPickingFile}
              >
                <Text style={styles.addMoreTextButtonLabel}>Add more</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.previewCarousel}
              decelerationRate="fast"
              snapToInterval={280 + 16}
            >
              {selectedFiles.map((file, index) => (
                <AnimatedPreviewCard
                  key={file.uri} // Use file.uri as a stable key
                  file={file}
                  index={index}
                  category={category}
                  isRemoving={pendingRemovalFiles.has(file.uri)}
                  onRemove={handleRemoveFile}
                  onAnimationEnd={handleAnimationEnd}
                  onPress={handleOpenPreviewViewer}
                />
              ))}
            </ScrollView>
          </View>
        ) : (
          <Pressable
            style={({ pressed }) => [
              styles.filePicker,
              softShadow,
              pressed && styles.filePickerPressed,
              isPickingFile && styles.filePickerBusy,
            ]}
            onPress={() => handlePickFile(category)}
            disabled={isPickingFile || isPermissionRequesting}
          >
            <View style={styles.iconBox}>
              {isPickingFile || isPermissionRequesting ? (
                <ActivityIndicator color="#2563EB" />
              ) : (
                <Ionicons name="cloud-upload-outline" size={28} color="#2563EB" />
              )}
            </View>
            <Text style={styles.filePickerTitle}>
              {isPermissionRequesting
                ? "Checking permissions..."
                : isPickingFile
                ? "Opening picker..."
                : uploadPickerTitleByCategory[category]}
            </Text>
            <Text style={styles.filePickerSubtitle}>
              {uploadPickerSubtitleByCategory[category]}
            </Text>
            <View style={styles.divider} />
            <View style={styles.browseButton}>
              <Ionicons name="folder-outline" size={16} color={ui.purple} />
              <Text style={styles.browseText}>{browseTextByCategory[category]}</Text>
            </View>
          </Pressable>
        )}

        <TouchableOpacity
          style={[
            styles.uploadButton,
            (selectedFiles.length === 0 || uploadInProgress || isPermissionRequesting || isViewOnly) &&
              styles.uploadButtonDisabled,
          ]}
          onPress={handleUpload}
          disabled={selectedFiles.length === 0 || uploadInProgress || isPermissionRequesting || isViewOnly}
        >
          {uploadInProgress ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.uploadButtonText}>
              {isViewOnly
                ? "View Only"
                : selectedFiles.length > 0
                ? selectedFileCount > 1
                  ? `Upload ${selectedFileCount} Items`
                  : uploadActionTextByCategory[category] || "Upload Now"
                : "Choose Media First"}
            </Text>
          )}
        </TouchableOpacity>

      </ScrollView>

      <Modal
        visible={permissionSheetVisible}
        transparent
        animationType="none"
        onRequestClose={() => resolveLocationPermissionSheet(false)}
      >
        <View style={styles.permissionOverlay}>
          <Pressable
            style={styles.permissionScrim}
            onPress={() => resolveLocationPermissionSheet(false)}
          />
          <Animated.View
            style={[
              styles.permissionSheet,
              {
                opacity: permissionSheetAnim,
                transform: [
                  {
                    translateY: permissionSheetAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [80, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.permissionHandle} />
            <View style={styles.permissionIconWrap}>
              <Ionicons name="location" size={28} color="#FFFFFF" />
            </View>
            <Text style={styles.permissionTitle}>Location Access Needed</Text>
            <Text style={styles.permissionBody}>
              Family Media Hub uses location permission only to discover devices on your local network and securely upload media.
            </Text>
            <Text style={styles.permissionPromise}>We never track your location.</Text>
            <View style={styles.permissionActions}>
              <TouchableOpacity
                style={styles.permissionSecondaryButton}
                onPress={() => resolveLocationPermissionSheet(false)}
                activeOpacity={0.86}
              >
                <Text style={styles.permissionSecondaryText}>Not Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.permissionPrimaryButton}
                onPress={() => resolveLocationPermissionSheet(true)}
                activeOpacity={0.9}
              >
                <Text style={styles.permissionPrimaryText}>Continue</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      <MediaViewer
        mediaItems={selectedFiles}
        initialIndex={previewViewerIndex}
        visible={previewViewerVisible}
        onClose={handleClosePreviewViewer}
        // onDelete and other props can be passed if you want to allow deletion/sharing from this preview
      />
      <UploadProgressModal
        visible={uploadInProgress}
        progress={uploadProgress}
        title={activeUploadMode === "chunked" ? "Uploading large video" : "Uploading"}
        fileName={activeUploadFileName}
        currentIndex={activeUploadIndex}
        total={activeUploadTotal}
        chunked={activeUploadMode === "chunked"}
        cancelling={isCancellingUpload}
        speedBps={uploadSpeedBps}
        remainingSeconds={uploadRemainingSeconds}
        uploadedBytes={uploadTransferredBytes}
        totalBytes={uploadTotalBytes}
        phase={uploadPhase}
        currentChunk={activeUploadChunk}
        totalChunks={activeUploadChunksTotal}
        canCancel={canShowCancelUpload}
        onCancel={handleCancelUpload}
      />
      <UploadSuccessModal
        visible={uploadFeedback?.type === "success"}
        summary={uploadFeedback?.summary}
        onViewUploads={handleSuccessPrimary}
        onDone={closeUploadFeedback}
      />
      <SuccessModal
        visible={uploadFeedback?.type === "cancelled"}
        title={uploadFeedback?.title}
        message={uploadFeedback?.message}
        primaryLabel="OK"
        onPrimary={closeUploadFeedback}
        onClose={closeUploadFeedback}
      />
      <ErrorModal
        visible={uploadFeedback?.type === "error"}
        title={uploadFeedback?.title}
        message={uploadFeedback?.message}
        details={uploadFeedback?.details}
        onClose={closeUploadFeedback}
      />
    </View>
  );
}

// Alias StyleSheet to 's' to match the usage in the T style object below
const s = StyleSheet;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ui.bg,
  },
  content: {
    paddingHorizontal: SCREEN_HORIZONTAL_PADDING,
    paddingTop: 38,
    paddingBottom: 120,
  },
  uploadTopBar: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadTitleWrap: {
    flex: 1,
    alignItems: "center",
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  heading: {
    fontSize: 15,
    fontWeight: "900",
    color: ui.ink,
  },
  subtitle: {
    marginTop: 7,
    color: ui.muted,
    lineHeight: 16,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
  },
  sectionLabel: {
    marginTop: 24,
    marginBottom: 12,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0,
    color: "#6B7280",
  },
  chipRow: {
    flexDirection: "row",
    gap: 12,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#E0ECFF",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
  },
  chipActive: {
    backgroundColor: "#2563EB",
  },
  chipText: {
    color: "#2563EB",
    fontWeight: "600",
  },
  chipTextActive: {
    color: "#fff",
  },
  targetList: {
    gap: 10,
  },
  targetCard: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  targetCardActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EEF4FF",
  },
  targetText: {
    color: "#111827",
    fontWeight: "500",
  },
  targetMeta: {
    marginTop: 4,
    color: "#6B7280",
    fontSize: 12,
  },
  targetTextActive: {
    color: "#2563EB",
  },
  emptyCard: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
  },
  emptyText: {
    color: "#6B7280",
  },
  helperText: {
    marginTop: 10,
    color: "#6B7280",
    lineHeight: 20,
  },
  previewWrapper: {
    marginTop: 24,
    marginBottom: 8,
  },
  previewHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  previewCountLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: ui.ink,
  },
  addMoreTextButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  addMoreTextButtonLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: ui.purple,
  },
  previewCarousel: {
    paddingBottom: 20,
    paddingHorizontal: 2,
  },
  previewCard: {
    width: 280,
    backgroundColor: "#fff",
    borderRadius: 20,
    marginRight: 16,
    overflow: "hidden",
  },
  previewMediaWrap: {
    height: 180,
    width: "100%",
    backgroundColor: "#F3F4F6",
    position: "relative",
  },
  previewMedia: {
    width: "100%",
    height: "100%",
  },
  fileIconPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  removeBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  chunkedBadge: {
    position: "absolute",
    bottom: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ui.purple,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  chunkedBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  previewInfo: {
    padding: 14,
  },
  previewName: {
    fontSize: 14,
    fontWeight: "700",
    color: ui.ink,
    marginBottom: 4,
  },
  previewMetaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  previewSize: {
    fontSize: 12,
    fontWeight: "600",
    color: ui.muted,
  },
  previewDuration: {
    fontSize: 12,
    fontWeight: "600",
    color: ui.muted,
  },
  filePicker: {
    marginTop: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#BBAEFF",
    minHeight: 250,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  progressCard: {
    marginTop: 18,
    borderRadius: 8,
    padding: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#ECE9F7",
  },
  progressTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  progressTitle: {
    color: ui.ink,
    fontSize: 12,
    fontWeight: "900",
  },
  progressPercent: {
    color: ui.purple,
    fontSize: 12,
    fontWeight: "900",
  },
  progressTrack: {
    height: 8,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#ECE9F7",
  },
  progressFill: {
    height: "100%",
    borderRadius: 6,
    backgroundColor: ui.purple,
  },
  progressHint: {
    marginTop: 8,
    color: ui.muted,
    fontSize: 10,
    fontWeight: "700",
    lineHeight: 14,
    maxWidth: "100%",
  },
  uploadButton: {
    marginTop: 20,
    backgroundColor: ui.purple,
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: "center",
  },
  uploadButtonDisabled: {
    opacity: 0.6,
  },
  uploadButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },
  cancelUploadButton: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    backgroundColor: "#FEF2F2",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  cancelUploadButtonText: {
    color: "#DC2626",
    fontWeight: "700",
    fontSize: 16,
  },
  permissionOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(17, 24, 39, 0.26)",
  },
  permissionScrim: {
    ...StyleSheet.absoluteFillObject,
  },
  permissionSheet: {
    marginHorizontal: 14,
    marginBottom: 14,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 22,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.76)",
    shadowColor: "#111827",
    shadowOpacity: 0.2,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -12 },
    elevation: 18,
  },
  permissionHandle: {
    alignSelf: "center",
    width: 42,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    marginBottom: 18,
  },
  permissionIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ui.purple,
    shadowColor: ui.purple,
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  permissionTitle: {
    marginTop: 16,
    color: ui.ink,
    fontSize: 20,
    fontWeight: "900",
  },
  permissionBody: {
    marginTop: 9,
    color: "#4B5563",
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "600",
  },
  permissionPromise: {
    marginTop: 10,
    color: ui.purple,
    fontSize: 13,
    fontWeight: "900",
  },
  permissionActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
  },
  permissionSecondaryButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F4F6",
  },
  permissionSecondaryText: {
    color: "#4B5563",
    fontSize: 14,
    fontWeight: "900",
  },
  permissionPrimaryButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ui.purple,
  },
  permissionPrimaryText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },
});
