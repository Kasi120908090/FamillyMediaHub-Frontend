import React, { useCallback, useEffect, useMemo, useRef, useState, useReducer } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  InteractionManager,
  Platform,
  StyleSheet,
  Text,
  RefreshControl,
  Share as RNShare,
  TextInput,
  TouchableOpacity,
  View,
  Modal,
  useWindowDimensions,
  StatusBar,
} from "react-native";

import { FlashList } from "@shopify/flash-list";
// react-native-reanimated is not installed in this project.
// Replace reanimated usage with plain React Native components.
const Animated = { View: View };

// PHASE 7: Performance monitoring
let renderCount = 0;
const performanceMetrics = { lastRenderTime: 0, maxRenderTime: 0, avgRenderTime: 0, renderCount: 0 };

import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import ThemedAvatar from "../../components/common/ThemedAvatar";
import AppHeader from "../../components/navigation/AppHeader";
import CachedImage from "../../components/media/CachedImage";
import ImageViewer from "../../components/media/ImageViewer";
import VideoThumbnail from "../../components/media/VideoThumbnail";
import {
  FadeInView,
  FileChip,
  ImageTile,
  MediaBadge,
  PlayButton,
  SearchFilterBar,
  getFileTone,
  formatDuration,
  getFriendlyTitle,
  getReadableSize,
  sharedStyles,
  softShadow,
  ui,
} from "../../components/media/MediaDesign";
import { useProfile } from "../../context/ProfileContext";
import { useTheme } from "../../context/ThemeContext";
import { borderRadius, layout, spacing, typography } from "../../theme/designSystem";
import { moderateScale } from "../../theme/responsive";
import { getImageThumbnailSource, getMediaSource, getMediaUri, prefetchMedia } from "../../utils/media";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getOrCreateVideoThumbnailUri } from "../../utils/videoThumbnails";
import { galleryService, GalleryThumbnailPipeline } from "../../services/gallery";

const GRID_COLUMNS = 3;
const GRID_GAP = 10;

const getItemFileName = (item) =>
  String(item?.original_file_name || item?.stored_file_name || item?.file_path || item?.path || item?.uri || "");

const getNormalizedCategory = (item) => {
  return galleryService.getCategory(item);
};

const getMediaItemKey = (item, index, scope = "media") => {
  const stablePart =
    item?.id ??
    item?.file_path ??
    item?.previewUri ??
    item?.stored_file_name ??
    item?.original_file_name ??
    "item";

  return `${scope}-${stablePart}-${index}`;
};

const getMediaItemId = (item) =>
  item?.id ??
  item?.file_path ??
  item?.previewUri ??
  item?.stored_file_name ??
  item?.original_file_name;

const getMediaItemIdentity = (item) => {
  const uri = getMediaUri(item);
  const id = getMediaItemId(item);
  const fallback =
    item?.original_file_name ||
    item?.stored_file_name ||
    item?.file_path ||
    item?.uri ||
    item?.local_uri ||
    item?.localUri ||
    "unknown-media-item";

  return String(id || uri || fallback);
};

const getMediaChildId = (item) =>
  item?.child_id ??
  item?.childId ??
  item?.child_profile_id ??
  item?.childProfileId ??
  null;

const getMediaGroupKey = (group, index) => `group-${group.title}-${index}`;

const getItemDate = (item) => {
  const date = new Date(item?.created_at || item?.createdAt || Date.now());
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const getStartOfDay = (date) => {
  const nextDate = new Date(date);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
};

const getEndOfDay = (date) => {
  const nextDate = new Date(date);
  nextDate.setHours(23, 59, 59, 999);
  return nextDate;
};

const isSameDay = (firstDate, secondDate) =>
  firstDate.getFullYear() === secondDate.getFullYear() &&
  firstDate.getMonth() === secondDate.getMonth() &&
  firstDate.getDate() === secondDate.getDate();

const formatGroupTitle = (date) => {
  const today = getStartOfDay(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) {
    return "Today";
  }

  if (isSameDay(date, yesterday)) {
    return "Yesterday";
  }

  return date.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
};

const formatMonthGroupTitle = (date) => {
  return date.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
};

const formatShortDate = (date) =>
  date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

// PHASE 7: Selection state reducer to prevent unnecessary re-renders
const selectionReducer = (state, action) => {
  switch (action.type) {
    case "ENTER_MODE":
      return { isMode: true, ids: new Set([action.id]) };
    case "EXIT_MODE":
      return { isMode: false, ids: new Set() };
    case "TOGGLE": {
      const next = new Set(state.ids);
      if (next.has(action.id)) {
        next.delete(action.id);
        if (next.size === 0) {
          return { isMode: false, ids: new Set() };
        }
      } else {
        next.add(action.id);
      }
      return { isMode: true, ids: next };
    }
    case "SELECT_ALL":
      return { isMode: true, ids: new Set(action.ids) };
    default:
      return state;
  }
};

// PHASE 7: Memoized Gallery Media Tile Component
const GalleryMediaTile = React.memo(
  ({
    mediaItem,
    imageIndex,
    isSelected,
    isSelectionMode,
    mediaTileSize,
    category,
    theme,
    onPress,
    onLongPress,
    isLastItem,
    itemKey,
  }) => {
    const fileName = mediaItem.original_file_name || mediaItem.stored_file_name || "Document";
    const mediaUri = getMediaUri(mediaItem);
    const isFile = category === "files";

    return (
      <TouchableOpacity
        key={itemKey}
        activeOpacity={0.88}
        onPress={onPress}
        onLongPress={onLongPress}
        style={[
          isFile ? styles.fileCard : styles.mediaTile,
          {
            width: mediaTileSize,
            height: mediaTileSize,
            marginRight: isLastItem ? 0 : GRID_GAP,
            backgroundColor: theme.card,
            borderWidth: isSelected ? 3 : 0,
            borderColor: theme.primary,
            transform: [{ scale: isSelected ? 0.94 : 1 }],
          },
        ]}
      >
        {isFile ? (
          <>
            <View style={styles.cardPreview}>
              <View
                style={[
                  styles.iconLarge,
                  { backgroundColor: getFileTone(fileName, mediaItem.content_type).bg },
                ]}
              >
                <Ionicons
                  name={getFileTone(fileName, mediaItem.content_type).icon}
                  size={moderateScale(32)}
                  color={getFileTone(fileName, mediaItem.content_type).color}
                />
              </View>
            </View>
            <View style={styles.cardInfo}>
              <Text style={[styles.fileName, { color: theme.text }]} numberOfLines={1}>
                {getFriendlyTitle(mediaItem, "File")}
              </Text>
              <Text style={[styles.fileMeta, { color: theme.subText }]} numberOfLines={1}>
                {getReadableSize(mediaItem)} • {formatShortDate(getItemDate(mediaItem))}
              </Text>
            </View>
          </>
        ) : (
          <View style={styles.mediaTileContent}>
            {category === "images" && mediaUri ? (
              <CachedImage
                source={getAuthenticatedMediaSource(mediaItem)}
                style={styles.mediaPreview}
              />
            ) : category === "videos" && mediaUri ? (
              <View style={styles.mediaPreview}>
                <VideoThumbnail item={mediaItem} style={styles.mediaPreview} small showDuration />
              </View>
            ) : (
              <View style={[styles.mediaPreview, styles.mediaFallback]}>
                <Ionicons
                  name={category === "images" ? "image-outline" : "videocam-off-outline"}
                  size={moderateScale(24)}
                  color={theme.subText}
                />
              </View>
            )}
            {category === "images" ? <MediaBadge icon="image-outline" /> : null}
            {isSelectionMode && (
              <View style={styles.selectionOverlay}>
                <View
                  style={[
                    styles.checkCircle,
                    isSelected && { backgroundColor: theme.primary, borderColor: theme.primary },
                  ]}
                >
                  {isSelected && <Ionicons name="checkmark" size={12} color="#fff" />}
                </View>
              </View>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  },
  (prevProps, nextProps) => {
    // PHASE 7: Custom memo comparison for performance
    return (
      prevProps.isSelected === nextProps.isSelected &&
      prevProps.isSelectionMode === nextProps.isSelectionMode &&
      prevProps.mediaItem === nextProps.mediaItem &&
      prevProps.mediaTileSize === nextProps.mediaTileSize &&
      prevProps.theme === nextProps.theme
    );
  }
);

GalleryMediaTile.displayName = "GalleryMediaTile";

// PHASE 7: Memoized Highlights FlashList Component
const HighlightsList = React.memo(
  ({ highlightItems, theme, onViewerOpen }) => {
    if (!highlightItems.length) return null;

    const highlightKeyExtractor = useCallback(
      (item, index) => getMediaItemKey(item, index, "highlight"),
      []
    );

    const highlightRender = useCallback(
      ({ item }) => (
        <ImageTile
          uri={getMediaUri(item)}
          source={getAuthenticatedMediaSource(item)}
          style={styles.highlightCard}
          onPress={() => onViewerOpen(item)}
          title={getFriendlyTitle(item, "Garden Play")}
          meta={formatShortDate(getItemDate(item)).replace(",", "")}
        />
      ),
      [onViewerOpen]
    );

    return (
      <>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="sparkles" size={13} color={theme.primary} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Highlights</Text>
          </View>
        </View>
        <FlashList
          data={highlightItems}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={highlightKeyExtractor}
          contentContainerStyle={styles.highlightsContent}
          estimatedItemSize={96}
          renderItem={highlightRender}
        />
      </>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.highlightItems.length === nextProps.highlightItems.length &&
      prevProps.theme === nextProps.theme
    );
  }
);

HighlightsList.displayName = "HighlightsList";

export default function GalleryScreen({ navigation, onOpenMenu }) {
  const {
    viewerProfile,
    mediaItems,
    selectedChildId,
    selectedChild,
    canManageMedia,
    isChildAccount,
    authToken,
    moveMediaToRecycleBin,
    syncState,
    requestGlobalRefresh,
  } = useProfile();
  const insets = useSafeAreaInsets();
  const renderCounter = useRef(0);
  renderCounter.current += 1;
  const filteredItemsRef = useRef([]);

  const onItemsChanged = useCallback(({ viewableItems }) => {
    if (!viewableItems || viewableItems.length === 0) return;

    const lastItem = viewableItems[viewableItems.length - 1];
    const prefetchIndex = (lastItem.index ?? 0) + 1;
    const itemsToPrefetch = filteredItemsRef.current.slice(prefetchIndex, prefetchIndex + 10);

    if (itemsToPrefetch.length === 0) return;
    
    // Prefetch old pipeline (backward compatibility)
    prefetchMedia(itemsToPrefetch, authToken);
    
    // Prefetch using new unified gallery thumbnail pipeline
    // Extract media items from grouped structure if needed
    const mediaItems = itemsToPrefetch.flatMap(item => 
      item.items ? item.items.map(i => i.mediaItem) : item
    ).filter(Boolean);
    
    GalleryThumbnailPipeline.prefetchThumbnails(mediaItems, ["image", "video"], { 
      token: authToken,
      allowRemoteDownload: true 
    }).catch(err => console.debug("[Gallery] Prefetch error:", err));
  }, [authToken]);

  const { theme } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterVisible, setFilterVisible] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState(null);
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [isGridView, setIsGridView] = useState(true);
  const [mediaType, setMediaType] = useState("all");
  const [isDateReversed, setIsDateReversed] = useState(false);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [isMediaLoading, setIsMediaLoading] = useState(false);
  const [mediaLoadError, setMediaLoadError] = useState("");
  const [sceneReady, setSceneReady] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const exitSelectionMode = useCallback(() => {
    setIsSelectionMode(false);
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      return new Set();
    });
  }, []);

  const enterSelectionMode = useCallback(
    (id) => {
      setIsSelectionMode(true);
      setSelectedIds(new Set([id]));
    },
    [] // This function has no dependencies on component state/props
  );

  const toggleSelection = useCallback(
    (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        if (next.size === 0) {
          setIsSelectionMode(false);
          return new Set(); // Ensure identity change if necessary, or return static empty set
        }
      } else {
        next.add(id);
      }
      return next;
    });
    },
    [] // This function only uses the setter from useState, which is stable
  );

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await requestGlobalRefresh({ reason: "manual_refresh" });
    } finally {
      setIsRefreshing(false);
    }
  }, [requestGlobalRefresh]);

  const loadMoreMedia = useCallback(async () => {
    if (isLoadingMore) return;
    // Implementation for paginated backend:
    // setIsLoadingMore(true);
    // await loadChildMedia(..., page + 1);
    // setIsLoadingMore(false);
    
    // Mocking a delay for UI demonstration
    setIsLoadingMore(true);
    setTimeout(() => setIsLoadingMore(false), 1500);
  }, [isLoadingMore]);

  useEffect(() => {
    setSceneReady(false);
    const task = InteractionManager.runAfterInteractions(() => {
      setSceneReady(true);
    });

    return () => task.cancel();
  }, []);

  const scopedMediaItems = useMemo(() => {
    const sourceMediaItems = sceneReady ? (Array.isArray(syncState?.media?.items) ? syncState.media.items : mediaItems) : [];

    if (!isChildAccount || !selectedChildId) {
      return sourceMediaItems;
    }

    return sourceMediaItems.filter((item) => {
      const itemChildId = getMediaChildId(item);
      return itemChildId !== null && String(itemChildId) === String(selectedChildId);
    });
  }, [isChildAccount, mediaItems, sceneReady, selectedChildId, syncState]);

  const filteredMediaItems = useMemo(() => {
    return galleryService.buildGallery(scopedMediaItems, {
      type: mediaType,
      searchQuery,
      startDate: startDate ? getStartOfDay(startDate) : null,
      endDate: endDate ? getEndOfDay(endDate) : null,
      reversed: isDateReversed,
    });
  }, [endDate, mediaType, scopedMediaItems, searchQuery, startDate, isDateReversed]);

  useEffect(() => {
    filteredItemsRef.current = filteredMediaItems;
  }, [filteredMediaItems]);

  const selectAll = useCallback(() => {
    const allIds = filteredMediaItems.map((item) => getMediaItemIdentity(item));
    setSelectedIds((prev) => {
      if (prev.size === allIds.length) return prev;
      return new Set(allIds);
    });
  }, [filteredMediaItems]);

  const handleBatchDelete = useCallback(() => {
    const itemsToDelete = filteredMediaItems.filter((item) =>
      selectedIds.has(getMediaItemIdentity(item))
    );

    Alert.alert(
      "Delete Multiple",
      `Move ${selectedIds.size} items to Recycle Bin?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            for (const item of itemsToDelete) {
              await moveMediaToRecycleBin(item);
            }
            exitSelectionMode();
          },
        },
      ]
    );
  }, [filteredMediaItems, selectedIds, moveMediaToRecycleBin, exitSelectionMode]);

  const handleBatchShare = useCallback(async () => {
    const itemsToShare = filteredMediaItems.filter((item) =>
      selectedIds.has(getMediaItemIdentity(item))
    );
    const uris = itemsToShare.map((item) => getMediaUri(item)).filter(Boolean);

    try {
      await RNShare.share({
        message: `Sharing ${uris.length} files from Family Media Hub`,
        url: Platform.OS === "ios" ? uris[0] : uris.join("\n"),
      });
    } catch (error) {
      Alert.alert("Error", "Could not share items.");
    }
  }, [filteredMediaItems, selectedIds]);

  const groupedMedia = useMemo(() => {
    const groups = {};

    filteredMediaItems.forEach((item) => {
      const itemDate = getItemDate(item);
      const key = formatMonthGroupTitle(itemDate);

      if (!groups[key]) {
        // For monthly grouping, use the first day of that month for stable sorting.
        groups[key] = {
          date: new Date(itemDate.getFullYear(), itemDate.getMonth(), 1),
          items: [],
        };
      }
      groups[key].items.push(item);
    });

    const grouped = Object.entries(groups).map(([key, group]) => {
      const items = [...group.items].sort((firstItem, secondItem) =>
        isDateReversed
          ? getItemDate(firstItem) - getItemDate(secondItem)
          : getItemDate(secondItem) - getItemDate(firstItem)
      );

      return {
        title: key,
        date: group.date,
        items,
      };
    });

    const result = grouped.sort((firstGroup, secondGroup) =>
      isDateReversed
        ? firstGroup.date - secondGroup.date
        : secondGroup.date - firstGroup.date
    );
    return result;
  }, [filteredMediaItems, isDateReversed]);

  const stats = useMemo(() => {
    const images = filteredMediaItems.filter((item) => getNormalizedCategory(item) === "images").length;
    const videos = filteredMediaItems.filter((item) => getNormalizedCategory(item) === "videos").length;
    const files = filteredMediaItems.filter((item) => getNormalizedCategory(item) === "files").length;
    return { images, videos, files };
  }, [filteredMediaItems]);

  const highlightItems = useMemo(
    () =>
      filteredMediaItems
        .filter((item) => getNormalizedCategory(item) === "images")
        .slice(0, 8),
    [filteredMediaItems]
  );

  const imageItems = useMemo(
    () => filteredMediaItems.filter((item) => getNormalizedCategory(item) === "images"),
    [filteredMediaItems]
  );

  const galleryViewerItems = useMemo(
    () =>
      filteredMediaItems.filter((item) => {
        const category = getNormalizedCategory(item);
        return category === "images" || category === "videos";
      }),
    [filteredMediaItems]
  );

  const imageItemIndexMap = useMemo(() => {
    const refMap = new Map();
    const identityMap = new Map();

    imageItems.forEach((item, index) => {
      refMap.set(item, index);
      const key = getMediaItemIdentity(item);
      if (!identityMap.has(key)) {
        identityMap.set(key, index);
      }
    });

    return { refMap, identityMap };
  }, [imageItems]);

  const getAuthenticatedMediaSource = useCallback(
    (item) => {
      const category = getNormalizedCategory(item);
      if (category === "images") {
        return getImageThumbnailSource(item, authToken);
      }

      return getMediaSource(item, authToken);
    },
    [authToken]
  );

  const mediaTileSize = useMemo(
    () =>
      (windowWidth -
        layout.screenPadding * 2 -
        GRID_GAP * (GRID_COLUMNS - 1)) /
      GRID_COLUMNS,
    [windowWidth]
  );

  const galleryListItems = useMemo(() => {
    const items = [];

    groupedMedia.forEach((group) => {
      // The imageItemIndexMap is stable as long as imageItems is stable.
      // We can compute the index inside the loop instead of making the whole memo depend on it.
      items.push({
        type: "header",
        key: `group-header-${group.title}`,
        title: group.title,
        date: group.date,
        count: group.items.length,
      });

      for (let rowIndex = 0; rowIndex < group.items.length; rowIndex += GRID_COLUMNS) {
        const rowItems = group.items
          .slice(rowIndex, rowIndex + GRID_COLUMNS)
          .map((mediaItem) => ({
            mediaItem,
            imageIndex:
              getNormalizedCategory(mediaItem) === "images"
                ? imageItemIndexMap.identityMap.get(getMediaItemIdentity(mediaItem))
                : undefined,
          }));

        items.push({
          type: "mediaRow",
          key: `group-row-${group.title}-${rowIndex}`,
          items: rowItems,
        });
      }
    });

    return items;
  }, [groupedMedia, imageItemIndexMap.identityMap]);

  const openViewer = useCallback(
    (item) => {
      const targetIdentity = getMediaItemIdentity(item);
      const targetUri = getMediaUri(item);
      const index = galleryViewerItems.findIndex((currentItem) => {
        if (currentItem === item) {
          return true;
        }

        if (getMediaItemIdentity(currentItem) === targetIdentity) {
          return true;
        }

        try {
          return targetUri && getMediaUri(currentItem) === targetUri;
        } catch {
          return false;
        }
      });

      setViewerIndex(index >= 0 ? index : 0);
      setViewerVisible(true);
    },
    [galleryViewerItems]
  );

  const handleMediaPress = useCallback((item, selectedIndex) => {
      const category = getNormalizedCategory(item);
      if (category === "images" || category === "videos") {
        openViewer(item);
      } else {
        navigation.setParams({ mediaTab: "Files" });
      }
  }, [navigation, openViewer]);

  const renderGalleryItem = useCallback(
    ({ item }) => {
      if (item.type === "header") {
        return (
          <FadeInView style={styles.group} delay={0}>
            <View style={styles.groupHeader}>
              <View style={styles.groupTitleWrap}>
                <Ionicons name="calendar-outline" size={13} color={theme.primary} />
                <Text style={[styles.groupTitle, { color: theme.text }]}>{item.title}</Text>
              </View>
              <Ionicons name="chevron-down" size={16} color={theme.primary} />
            </View>
          </FadeInView>
        );
      }

      return (
        <View style={[styles.gridRow, { marginBottom: GRID_GAP }]}>
          {item.items.map(({ mediaItem, imageIndex }, index) => {
            const isLastItem = index === item.items.length - 1;
            const category = getNormalizedCategory(mediaItem);
            const isFile = category === "files";
            const fileName = mediaItem.original_file_name || mediaItem.stored_file_name || "Document";
            const itemId = getMediaItemIdentity(mediaItem);
            const mediaUri = getMediaUri(mediaItem);
            const isSelected = selectedIds.has(itemId);

            return (
              <TouchableOpacity
                key={getMediaItemKey(mediaItem, imageIndex ?? index, item.key)}
                activeOpacity={0.88}
                onPress={() => {
                  if (isSelectionMode) {
                    toggleSelection(itemId);
                  } else {
                    handleMediaPress(mediaItem, imageIndex);
                  }
                }}
                onLongPress={() => {
                  if (!isSelectionMode) {
                    enterSelectionMode(itemId, true);
                  }
                }}
                style={[
                  isFile ? styles.fileCard : styles.mediaTile,
                  {
                    width: mediaTileSize,
                    height: mediaTileSize,
                    marginRight: isLastItem ? 0 : GRID_GAP,
                    backgroundColor: theme.card,
                    borderWidth: isSelected ? 3 : 0,
                    borderColor: theme.primary,
                    transform: [{ scale: isSelected ? 0.94 : 1 }]
                  },
                ]}
              >
                {isFile ? (
                  <>
                    <View style={styles.cardPreview}>
                      <View style={[styles.iconLarge, { backgroundColor: getFileTone(fileName, mediaItem.content_type).bg }]}>
                        <Ionicons
                          name={getFileTone(fileName, mediaItem.content_type).icon}
                          size={moderateScale(32)}
                          color={getFileTone(fileName, mediaItem.content_type).color}
                        />
                      </View>
                    </View>
                    <View style={styles.cardInfo}>
                      <Text style={[styles.fileName, { color: theme.text }]} numberOfLines={1}>
                        {getFriendlyTitle(mediaItem, "File")}
                      </Text>
                      <Text style={[styles.fileMeta, { color: theme.subText }]} numberOfLines={1}>
                        {getReadableSize(mediaItem)} • {formatShortDate(getItemDate(mediaItem))}
                      </Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.mediaTileContent}>
                    {category === "images" && mediaUri ? (
                      <CachedImage source={getAuthenticatedMediaSource(mediaItem)} style={styles.mediaPreview} />
                    ) : category === "videos" && mediaUri ? (
                      <View style={styles.mediaPreview}>
                        <VideoThumbnail item={mediaItem} style={styles.mediaPreview} small showDuration />
                      </View>
                    ) : (
                      <View style={[styles.mediaPreview, styles.mediaFallback]}>
                        <Ionicons
                          name={category === "images" ? "image-outline" : "videocam-off-outline"}
                          size={moderateScale(24)}
                          color={theme.subText}
                        />
                      </View>
                    )}
                    {category === "images" ? (
                      <MediaBadge icon="image-outline" />
                    ) : null}
                    {isSelectionMode && (
                      <View style={styles.selectionOverlay}>
                        <View style={[styles.checkCircle, isSelected && { backgroundColor: theme.primary, borderColor: theme.primary }]}>
                          {isSelected && <Ionicons name="checkmark" size={12} color="#fff" />}
                        </View>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      );
    },
    [
      getAuthenticatedMediaSource,
      handleMediaPress,
      mediaTileSize,
      theme,
      isSelectionMode,
      selectedIds,
      toggleSelection,
      enterSelectionMode,
    ]
  );

  const getGalleryListKey = useCallback((item) => item.key, []);

  const hasActiveFilters = Boolean(startDate || endDate || !isGridView || isDateReversed);

  const requestGlobalRefreshRef = useRef(requestGlobalRefresh);
  const loadedChildMediaRef = useRef(null);

  useEffect(() => {
    requestGlobalRefreshRef.current = requestGlobalRefresh;
  }, [requestGlobalRefresh]);

  useFocusEffect(
    useCallback(() => {
      const activeChildId = isChildAccount ? selectedChildId : null;
      if (loadedChildMediaRef.current === activeChildId) {
        return;
      }

      loadedChildMediaRef.current = activeChildId;
      let isActive = true;

      const hydrateMedia = () =>
        InteractionManager.runAfterInteractions(async () => {
          if (!isActive) {
            return;
          }

          setIsMediaLoading(true);
          setMediaLoadError("");

          try {
            await requestGlobalRefreshRef.current({ reason: "screen_focus" });
          } catch (error) {
            if (isActive) {
              setMediaLoadError(error.message || "Unable to load media right now.");
            }
          } finally {
            if (isActive) {
              setIsMediaLoading(false);
            }
          }
        });

      const task = hydrateMedia();

      return () => {
        isActive = false;
        loadedChildMediaRef.current = null;
        task?.cancel?.();
      };
    }, [isChildAccount, selectedChildId])
  );

  const handleDateChange = (_, selectedDate) => {
    if (Platform.OS === "android") {
      setDatePickerTarget(null);
    }

    if (!selectedDate || !datePickerTarget) {
      return;
    }

    if (datePickerTarget === "start") {
      setStartDate(selectedDate);
      if (endDate && selectedDate > endDate) {
        setEndDate(selectedDate);
      }
    } else {
      setEndDate(selectedDate);
      if (startDate && selectedDate < startDate) {
        setStartDate(selectedDate);
      }
    }
  };

  const clearFilters = () => {
    setStartDate(null);
    setEndDate(null);
    setDatePickerTarget(null);
    setIsDateReversed(false);
    setMediaType("all");
  };

  useFocusEffect(
    useCallback(() => {
      const backSubscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (viewerVisible) {
            setViewerVisible(false);
            return true;
          }

          Alert.alert("Exit App", "Are you sure you want to exit Family Media Hub?", [
            { text: "Cancel", style: "cancel", onPress: () => {} },
            { text: "Exit", onPress: () => BackHandler.exitApp() },
          ]);
          return true;
        }
      );

      return () => backSubscription.remove();
    }, [navigation, viewerVisible])
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={theme.dark ? "light-content" : "dark-content"} />
      {isSelectionMode ? (
        <View style={[styles.selectionHeader, { backgroundColor: theme.card, paddingTop: insets.top }]}>
          <TouchableOpacity onPress={exitSelectionMode} style={styles.headerIcon}>
            <Ionicons name="close" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.selectionCountText, { color: theme.text }]}>
            {selectedIds.size} Selected
          </Text>
          <TouchableOpacity onPress={selectAll} style={styles.headerIcon}>
            <Ionicons name="checkmark-done" size={22} color={theme.primary} />
          </TouchableOpacity>
        </View>
      ) : (
        <AppHeader
          title="Family Media Hub"
          onMenuPress={onOpenMenu}
          onProfilePress={() => navigation.navigate("Profile")}
          avatarUri={viewerProfile.image}
          avatarName={viewerProfile.name}
        />
      )}

      <FlashList
        data={galleryListItems}
        keyExtractor={getGalleryListKey}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        estimatedItemSize={180}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            colors={[theme.primary]}
            tintColor={theme.primary}
          />
        }
        removeClippedSubviews
        onViewableItemsChanged={onItemsChanged}
        onEndReached={loadMoreMedia}
        onEndReachedThreshold={0.5}
        ListFooterComponent={isLoadingMore ? <ActivityIndicator style={{ margin: 20 }} color={theme.primary} /> : null}
        ListHeaderComponent={
          <>
            <SearchFilterBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              onClear={() => setSearchQuery("")}
              onFilterPress={() => setFilterVisible(true)}
              active={hasActiveFilters}
            />

            {highlightItems.length ? (
              <>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleRow}>
                    <Ionicons name="sparkles" size={13} color={theme.primary} />
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Highlights</Text>
                  </View>
                  <TouchableOpacity onPress={() => navigation.setParams({ mediaTab: "Images" })}>
                    <Ionicons name="chevron-forward" size={17} color={theme.primary} />
                  </TouchableOpacity>
                </View>

                <FlashList
                  data={highlightItems}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(item, index) => getMediaItemKey(item, index, "highlight")}
                  contentContainerStyle={styles.highlightsContent}
                  estimatedItemSize={96}
                  renderItem={({ item }) => (
                    <ImageTile
                      uri={getMediaUri(item)}
                      source={getAuthenticatedMediaSource(item)}
                      style={styles.highlightCard}
                      onPress={() => openViewer(item)}
                      title={getFriendlyTitle(item, "Garden Play")}
                      meta={formatShortDate(getItemDate(item)).replace(",", "")}
                    />
                  )}
                />
              </>
            ) : null}

            {/* <View style={styles.statsRow}>
              <StatCard label="Images" value={stats.images} color={theme.primary} theme={theme} />
              <StatCard label="Videos" value={stats.videos} color={theme.accent} theme={theme} />
              <StatCard label="Files" value={stats.files} color={theme.secondary} theme={theme} />
            </View> */}

          </>
        }
        renderItem={renderGalleryItem}

        ListEmptyComponent={
          !sceneReady || isMediaLoading ? (
            <View style={[styles.emptyState, { backgroundColor: theme.card }]}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Loading your media</Text>
              <Text style={[styles.emptySubtitle, { color: theme.subText }]}>
                Bringing in your latest family photos, videos, and files.
              </Text>
            </View>
          ) : (
            <View style={[styles.emptyState, { backgroundColor: theme.card }]}>
              <Ionicons
                name={mediaLoadError ? "alert-circle-outline" : "cloud-upload-outline"}
                size={40}
                color={theme.primary}
              />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                {mediaLoadError ? "Unable to load media" : "No uploaded media yet"}
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.subText }]}>
                {mediaLoadError || "Use the Backup tab to upload your first image or video."}
              </Text>
            </View>
          )
        }
      />

      <ImageViewer
        mediaItems={galleryViewerItems}
        initialIndex={viewerIndex}
        sourceType="gallery"
        visible={viewerVisible}
        onClose={() => setViewerVisible(false)}
        onDelete={canManageMedia ? moveMediaToRecycleBin : null}
        getImageUri={getMediaUri}
        getImageSource={getAuthenticatedMediaSource}
        getImageTitle={(item) => item?.original_file_name || item?.stored_file_name || "Image"}
      />

      {isSelectionMode && (
        <View style={[styles.selectionActionBar, softShadow]}>
          <TouchableOpacity style={styles.actionItem} onPress={handleBatchShare}>
            <Ionicons name="share-social-outline" size={22} color="#fff" />
            <Text style={styles.actionText}>Share</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={handleBatchDelete}>
            <Ionicons name="trash-outline" size={22} color="#FCA5A5" />
            <Text style={[styles.actionText, { color: "#FCA5A5" }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}

      <Modal visible={filterVisible} transparent animationType="fade" onRequestClose={() => setFilterVisible(false)}>
        <View style={styles.filterOverlay}>
          <TouchableOpacity style={styles.filterScrim} activeOpacity={1} onPress={() => setFilterVisible(false)} />
          <View style={[styles.filterPanel, { backgroundColor: theme.surface }]}>
            <View style={styles.filterHeader}>
              <Text style={[styles.filterTitle, { color: theme.text }]}>Filters</Text>
              <TouchableOpacity onPress={() => setFilterVisible(false)} style={styles.iconButton}>
                <Ionicons name="close" size={22} color={theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.filterLabel, { color: theme.subText }]}>Date range</Text>
            <View style={styles.dateRangeRow}>
              <TouchableOpacity style={[styles.dateButton, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setDatePickerTarget("start")}>
                <Ionicons name="calendar-outline" size={17} color={theme.primary} />
                <Text style={[styles.dateButtonText, { color: theme.text }]} numberOfLines={1}>
                  {startDate ? formatShortDate(startDate) : "Start date"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.dateButton, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setDatePickerTarget("end")}>
                <Ionicons name="calendar" size={17} color={theme.primary} />
                <Text style={[styles.dateButtonText, { color: theme.text }]} numberOfLines={1}>
                  {endDate ? formatShortDate(endDate) : "End date"}
                </Text>
              </TouchableOpacity>
            </View>

            {datePickerTarget ? (
              <DateTimePicker
                value={datePickerTarget === "start" ? startDate || new Date() : endDate || startDate || new Date()}
                mode="date"
                display="default"
                onChange={handleDateChange}
              />
            ) : null}

        <Text style={[styles.filterLabel, { color: theme.subText }]}>Media Type</Text>
        <View style={[styles.segmentedControl, { backgroundColor: theme.card }]}>
          {["all", "images", "videos", "files"].map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.segmentButton, mediaType === type && { backgroundColor: theme.primary }]}
              onPress={() => setMediaType(type)}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: mediaType === type ? theme.buttonText : theme.subText, textTransform: "capitalize" },
                ]}
              >
                {type}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.filterLabel, { color: theme.subText }]}>Sort Order</Text>
        <View style={[styles.segmentedControl, { backgroundColor: theme.card }]}>
          <TouchableOpacity
            style={[styles.segmentButton, !isDateReversed && { backgroundColor: theme.primary }]}
            onPress={() => setIsDateReversed(false)}
          >
            <Ionicons name="arrow-down" size={16} color={!isDateReversed ? theme.buttonText : theme.subText} />
            <Text style={[styles.segmentText, { color: !isDateReversed ? theme.buttonText : theme.subText }]}>
              Newest
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentButton, isDateReversed && { backgroundColor: theme.primary }]}
            onPress={() => setIsDateReversed(true)}
          >
            <Ionicons name="arrow-up" size={16} color={isDateReversed ? theme.buttonText : theme.subText} />
            <Text style={[styles.segmentText, { color: isDateReversed ? theme.buttonText : theme.subText }]}>
              Oldest
            </Text>
          </TouchableOpacity>
        </View>

            <Text style={[styles.filterLabel, { color: theme.subText }]}>View</Text>
            <View style={[styles.segmentedControl, { backgroundColor: theme.card }]}>
              <TouchableOpacity style={[styles.segmentButton, !isGridView && { backgroundColor: theme.primary }]} onPress={() => setIsGridView(false)}>
                <Ionicons name="list" size={18} color={!isGridView ? theme.buttonText : theme.subText} />
                <Text style={[styles.segmentText, { color: !isGridView ? theme.buttonText : theme.subText }]}>List</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.segmentButton, isGridView && { backgroundColor: theme.primary }]} onPress={() => setIsGridView(true)}>
                <Ionicons name="grid" size={18} color={isGridView ? theme.buttonText : theme.subText} />
                <Text style={[styles.segmentText, { color: isGridView ? theme.buttonText : theme.subText }]}>Grid</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.filterActions}>
              <TouchableOpacity style={[styles.clearButton, { borderColor: theme.border }]} onPress={clearFilters}>
            <Text style={[styles.clearButtonText, { color: theme.text }]}>Clear all</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.applyButton, { backgroundColor: theme.primary }]} onPress={() => setFilterVisible(false)}>
                <Text style={[styles.applyButtonText, { color: theme.buttonText }]}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const StatCard = ({ label, value, color, theme }) => (
  <View style={[styles.statCard, { backgroundColor: theme.card }]}>
    <Text style={[styles.statValue, { color }]}>{value}</Text>
    <Text style={[styles.statLabel, { color: theme.subText }]}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ui.bg,
  },
  scrollContent: {
    paddingBottom: 132,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginHorizontal: layout.screenPadding,
    marginTop: spacing.lg,
  },
  highlightsContent: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: spacing.xs,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: layout.screenPadding,
    marginBottom: spacing.lg,
  },
  searchBox: {
    flex: 1,
    minHeight: moderateScale(46),
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
  },
  searchInput: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  filterButton: {
    width: moderateScale(46),
    height: moderateScale(46),
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  highlightCard: {
    width: moderateScale(72),
    height: moderateScale(72),
    marginRight: spacing.sm,
    borderRadius: borderRadius.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  statValue: {
    fontSize: typography.heading,
    fontWeight: "700",
  },
  statLabel: {
    marginTop: spacing.xs,
    color: "#6B7280",
  },
  sectionHeader: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    marginHorizontal: layout.screenPadding,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: typography.label,
    fontWeight: "800",
    color: "#111827",
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  link: {
    color: "#2563EB",
    fontWeight: "600",
  },
  group: {
    marginBottom: spacing.md,
  },
  groupHeader: {
    marginHorizontal: layout.screenPadding,
    marginBottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  groupTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  groupTitle: {
    color: ui.ink,
    fontSize: typography.label,
    fontWeight: "800",
  },
  groupDate: {
    fontSize: typography.caption,
    fontWeight: "700",
  },
  gridRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    paddingHorizontal: layout.screenPadding,
  },
  mediaTile: {
    borderRadius: borderRadius.sm,
    overflow: "hidden",
    backgroundColor: "#E9E7F5",
  },
  fileCard: {
    borderRadius: moderateScale(12),
    overflow: "hidden",
    ...softShadow,
  },
  cardPreview: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    justifyContent: "center",
    alignItems: "center",
  },
  cardInfo: {
    padding: moderateScale(6),
  },
  fileName: {
    fontSize: moderateScale(10),
    fontWeight: "700",
  },
  fileMeta: {
    marginTop: 2,
    fontSize: moderateScale(8),
    fontWeight: "500",
  },
  iconLarge: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  mediaList: {
    paddingHorizontal: layout.screenPadding,
  },
  mediaListItem: {
    minHeight: moderateScale(82),
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
  },
  mediaListPreview: {
    width: moderateScale(62),
    height: moderateScale(62),
    borderRadius: borderRadius.md,
    overflow: "hidden",
    backgroundColor: "#E5E7EB",
  },
  mediaListText: {
    flex: 1,
    marginLeft: spacing.md,
  },
  mediaListTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  mediaListMeta: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  mediaPreview: {
    width: "100%",
    height: "100%",
  },
  mediaFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DBEAFE",
  },
  emptyState: {
    backgroundColor: "#fff",
    marginHorizontal: layout.screenPadding,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  emptyTitle: {
    marginTop: spacing.sm,
    fontWeight: "700",
    fontSize: typography.title,
    color: "#111827",
  },
  emptySubtitle: {
    marginTop: spacing.sm,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: typography.body * 1.25,
  },
  mediaTileContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "stretch",
  },
  filterOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  filterScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
  },
  filterPanel: {
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    shadowColor: "#111827",
    shadowOpacity: 0.14,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: -8 },
    elevation: 18,
  },
  filterHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  filterTitle: {
    fontSize: typography.title,
    fontWeight: "800",
  },
  iconButton: {
    width: moderateScale(36),
    height: moderateScale(36),
    alignItems: "center",
    justifyContent: "center",
  },
  filterLabel: {
    marginBottom: spacing.xs,
    fontSize: typography.caption,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  dateRangeRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  dateButton: {
    flex: 1,
    minHeight: moderateScale(46),
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  dateButtonText: {
    flex: 1,
    fontSize: typography.label,
    fontWeight: "700",
  },
  segmentedControl: {
    flexDirection: "row",
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
    marginBottom: spacing.lg,
  },
  segmentButton: {
    flex: 1,
    minHeight: moderateScale(42),
    borderRadius: borderRadius.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  segmentText: {
    fontSize: typography.label,
    fontWeight: "800",
  },
  filterActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  clearButton: {
    flex: 1,
    minHeight: moderateScale(46),
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  clearButtonText: {
    fontWeight: "800",
  },
  applyButton: {
    flex: 1,
    minHeight: moderateScale(46),
    borderRadius: borderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  applyButtonText: {
    fontWeight: "800",
  },
  selectionHeader: {
    minHeight: moderateScale(56),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
  },
  selectionCountText: {
    fontSize: typography.label,
    fontWeight: "900",
  },
  headerIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  selectionOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.15)",
    padding: 6,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "rgba(0,0,0,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  selectionActionBar: {
    position: "absolute",
    bottom: 30,
    left: spacing.lg,
    right: spacing.lg,
    height: moderateScale(64),
    borderRadius: moderateScale(32),
    backgroundColor: "#111827",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: spacing.lg,
    zIndex: 100,
  },
  actionItem: {
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 20,
  },
  actionText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
  },
});
