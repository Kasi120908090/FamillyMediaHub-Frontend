import React, { memo, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Share,
  Alert,
  StatusBar,
} from 'react-native';
import { FlashList } from "@shopify/flash-list";
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from "@expo/vector-icons";
import VideoPlayer from '../../components/media/VideoPlayer';
import VideoThumbnail from '../../components/media/VideoThumbnail';
import { getMediaSource, getMediaUri, getVideoThumbnailSource } from '../../utils/media';
import { useProfile } from '../../context/ProfileContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const __DEV_LOGS__ = typeof __DEV__ !== "undefined" ? __DEV__ : false;

const getVideoKey = (item, index) =>
  item?.id?.toString() || item?.file_path || item?.uri || item?.localUri || `video-${index}`;

const setIfChanged = (setter, nextValue) => {
  setter((current) => (Object.is(current, nextValue) ? current : nextValue));
};

const formatVideoDate = (value) => {
  const date = value ? new Date(value) : new Date();

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
};

export default function FullScreenVideoScreen({ route, navigation }) {
  const { mediaItems = [], initialIndex = 0 } = route.params || {};
  const { authToken, canManageMedia, moveMediaToRecycleBin } = useProfile();
  const boundedInitialIndex = Math.min(Math.max(initialIndex, 0), Math.max(mediaItems.length - 1, 0));
  
  const [currentIndex, setCurrentIndex] = useState(boundedInitialIndex);
  const [playingId, setPlayingId] = useState(null);
  const listRef = useRef(null);
  const currentIndexRef = useRef(boundedInitialIndex);
  const playingIdRef = useRef(null);

  const currentItem = mediaItems[currentIndex] || null;
  const currentSource = useMemo(
    () => currentItem ? getMediaSource(currentItem, authToken) : null,
    [authToken, currentItem]
  );
  const listState = useMemo(
    () => ({ currentIndex, playingId }),
    [currentIndex, playingId]
  );
  currentIndexRef.current = currentIndex;
  playingIdRef.current = playingId;

  if (__DEV_LOGS__) {
    console.log("currentIndex:", currentIndex);
    console.log("playingId:", playingId);
  }

  const onMomentumScrollEnd = useCallback((e) => {
    if (mediaItems.length <= 0) {
      return;
    }

    const rawIndex = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    const nextIndex = Math.min(Math.max(rawIndex, 0), mediaItems.length - 1);

    setIfChanged(setCurrentIndex, nextIndex);
    setIfChanged(setPlayingId, null);
  }, [mediaItems.length]);

  const onPlayVideo = useCallback((videoKey) => {
    setIfChanged(setPlayingId, videoKey);
  }, []);

  const renderVideoItem = useCallback(({ item, index }) => {
    const videoKey = getVideoKey(item, index);

    return (
      <VideoPagerItem
        item={item}
        videoKey={videoKey}
        authToken={authToken}
        isCurrent={index === currentIndexRef.current}
        isPlaying={playingIdRef.current === videoKey}
        onPlayVideo={onPlayVideo}
      />
    );
  }, [authToken, onPlayVideo]);

  useEffect(() => {
    StatusBar.setBarStyle('dark-content');
  }, []);

  useEffect(() => {
    if (mediaItems.length <= 0) {
      return;
    }

    const nextIndex = Math.min(Math.max(currentIndex, 0), mediaItems.length - 1);
    setIfChanged(setCurrentIndex, nextIndex);
  }, [currentIndex, mediaItems.length]);

  const handleShare = async () => {
    try {
      const shareUri = currentSource?.uri || getMediaUri(currentItem);
      await Share.share({
        url: shareUri,
        message: `Check out this video: ${currentItem.original_file_name}`,
      });
    } catch (e) {
      Alert.alert('Error', 'Could not share video');
    }
  };

  const handleDelete = () => {
    Alert.alert("Delete Video", "Move this video to recycle bin?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => {
          moveMediaToRecycleBin(currentItem);
          navigation.goBack();
      }}
    ]);
  };

  if (!currentItem) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color="#5A23E5" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <SafeAreaView style={styles.topBar}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={24} color="#111827" />
          </TouchableOpacity>
          <View style={styles.titleContainer}>
            <Text style={styles.indexText}>{currentIndex + 1} of {mediaItems.length}</Text>
            <Text style={styles.dateText}>{formatVideoDate(currentItem.created_at)}</Text>
          </View>
          <View style={styles.rightIconsContainer}>
            <TouchableOpacity style={styles.iconBtn}>
              <Ionicons name="heart-outline" size={22} color="#111827" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn}>
              <Ionicons name="ellipsis-vertical" size={22} color="#111827" />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>

      <FlashList
        ref={listRef}
        data={mediaItems}
        horizontal
        pagingEnabled
        snapToInterval={SCREEN_WIDTH}
        decelerationRate="fast"
        disableIntervalMomentum={false}
        initialScrollIndex={initialIndex}
        estimatedItemSize={SCREEN_WIDTH}
        onMomentumScrollEnd={onMomentumScrollEnd}
        showsHorizontalScrollIndicator={false}
        keyExtractor={getVideoKey}
        renderItem={renderVideoItem}
        extraData={listState}
      />

      <View style={styles.actionBar}>
        <ActionItem icon="create-outline" label="Edit" onPress={() => {}} />
        <ActionItem icon="share-outline" label="Share" onPress={handleShare} />
        {canManageMedia && (
          <ActionItem icon="trash-outline" label="Delete" onPress={handleDelete} color="#EF4444" />
        )}
      </View>
    </View>
  );
}

const VideoPagerItem = memo(function VideoPagerItem({
  item,
  videoKey,
  authToken,
  isCurrent,
  isPlaying,
  onPlayVideo,
}) {
  const source = useMemo(() => getMediaSource(item, authToken), [authToken, item]);
  const posterSource = useMemo(() => getVideoThumbnailSource(item, authToken), [authToken, item]);
  const handlePlay = useCallback(() => {
    onPlayVideo(videoKey);
  }, [onPlayVideo, videoKey]);

  return (
    <View style={styles.videoWrapper}>
      <Text style={styles.playerTitle}>VIDEO PLAYER</Text>

      <View style={styles.previewFrame}>
        {isPlaying ? (
          <VideoPlayer
            source={source}
            style={styles.video}
            nativeControls
            contentFit="contain"
            shouldPlay={isCurrent}
            posterSource={posterSource}
            loop={false}
          />
        ) : (
          <VideoThumbnail item={item} style={styles.thumbnailPreview} />
        )}
      </View>

      {!isPlaying && (
        <TouchableOpacity style={styles.playButton} onPress={handlePlay} activeOpacity={0.8}>
          <Ionicons name="play" size={22} color="#111827" />
          <Text style={styles.playButtonText}>Play</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}, (prevProps, nextProps) => (
  prevProps.item === nextProps.item &&
  prevProps.videoKey === nextProps.videoKey &&
  prevProps.authToken === nextProps.authToken &&
  prevProps.isCurrent === nextProps.isCurrent &&
  prevProps.isPlaying === nextProps.isPlaying &&
  prevProps.onPlayVideo === nextProps.onPlayVideo
));

const ActionItem = ({ icon, label, onPress, color = "#4B5563" }) => (
  <TouchableOpacity style={styles.actionItem} onPress={onPress}>
    <Ionicons name={icon} size={22} color={color} />
    <Text style={[styles.actionLabel, { color }]}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    backgroundColor: '#FFFFFF',
    zIndex: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 64,
  },
  titleContainer: {
    alignItems: 'center',
    flex: 1,
  },
  indexText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  dateText: {
    marginTop: 5,
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
  },
  rightIconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  videoWrapper: {
    width: SCREEN_WIDTH,
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  playerTitle: {
    marginBottom: 18,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0,
    color: '#111827',
  },
  previewFrame: {
    width: '100%',
    maxWidth: 360,
    aspectRatio: 16 / 10,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  thumbnailPreview: {
    width: '100%',
    height: '100%',
  },
  video: {
    height: '100%',
    width: '100%',
  },
  playButton: {
    marginTop: 14,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F3F4F6',
  },
  playButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  actionItem: {
    alignItems: 'center',
    gap: 4,
    minWidth: 74,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconBtn: {
    padding: 8,
  }
});
