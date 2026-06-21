import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CachedImage from "./CachedImage";
import VideoPlayer from "./VideoPlayer";
import ZoomableMedia from "./ZoomableMedia";
import useCachedVideoUri from "../../utils/videoCache";
import { getVideoStreamSource } from "../../utils/media";
import {
  clearVideoProgress,
  getVideoProgressVideoKey,
  loadVideoProgress,
  saveVideoProgress,
  shouldOfferResume,
} from "../../utils/videoProgress";
import { ContinueWatchingModal } from "../modals";

const PROGRESS_SAVE_INTERVAL_MS = 5000;

const setIfChanged = (setter, nextValue) => {
  setter((current) => (Object.is(current, nextValue) ? current : nextValue));
};

export default function VideoFullScreenViewer({
  visible,
  sourceUri,
  thumbnailUri,
  mediaItem = null,
  authToken = "",
  progressOwner = null,
  canDelete = false,
  onClose,
  onDelete,
  onFirstFrame,
}) {
  const openedAtRef = useRef(0);
  const firstFrameLoggedRef = useRef(false);
  const sourceUriRef = useRef(sourceUri);
  const playbackUriRef = useRef(null);
  const cacheMetricRef = useRef(null);
  const onFirstFrameRef = useRef(onFirstFrame);
  const lastSavedAtRef = useRef(0);
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [showCover, setShowCover] = useState(false);
  const [savedProgress, setSavedProgress] = useState(null);
  const [resumeChoice, setResumeChoice] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const progressItem = mediaItem || sourceUri;
  const currentMediaId = getVideoProgressVideoKey(progressItem);
  const thumbnailSource = useMemo(() => {
    if (!thumbnailUri) {
      return null;
    }

    if (typeof thumbnailUri === "object") {
      return thumbnailUri;
    }

    return { uri: thumbnailUri };
  }, [thumbnailUri]);
  const streamSource = useMemo(() => {
    if (mediaItem) {
      return getVideoStreamSource(mediaItem, authToken);
    }
    return sourceUri ? { uri: sourceUri } : null;
  }, [authToken, mediaItem, sourceUri]);
  const { uri: playbackUri, loading: cacheLoading, metric: cacheMetric } = useCachedVideoUri(
    visible ? streamSource?.uri : null,
    { cacheRemote: false }
  );
  const playbackSource = useMemo(() => {
    if (!streamSource) return null;
    return {
      ...streamSource,
      uri: playbackUri || streamSource.uri,
    };
  }, [playbackUri, streamSource]);

  useEffect(() => {
    sourceUriRef.current = sourceUri;
    playbackUriRef.current = playbackUri;
    cacheMetricRef.current = cacheMetric;
    onFirstFrameRef.current = onFirstFrame;
  }, [cacheMetric, onFirstFrame, playbackUri, sourceUri]);

  useEffect(() => {
    if (!visible || !streamSource?.uri) {
      openedAtRef.current = 0;
      firstFrameLoggedRef.current = false;
      lastSavedAtRef.current = 0;
      setIfChanged(setHasFirstFrame, false);
      setIfChanged(setShowCover, false);
      setSavedProgress(null);
      setResumeChoice(null);
      setProgressLoading(false);
      return undefined;
    }

    openedAtRef.current = Date.now();
    firstFrameLoggedRef.current = false;
    lastSavedAtRef.current = 0;
    setIfChanged(setHasFirstFrame, false);
    setIfChanged(setShowCover, true);
    setSavedProgress(null);
    setResumeChoice(null);
    setProgressLoading(true);

    let cancelled = false;
    loadVideoProgress(progressOwner, progressItem, { token: authToken }).then((progress) => {
      if (cancelled) return;
      console.log("[VideoFullScreenViewer] Video resume progress loaded", {
        hasProgress: Boolean(progress),
        positionSeconds: progress?.positionSeconds,
        durationSeconds: progress?.durationSeconds,
      });
      setSavedProgress(progress);
      setResumeChoice(progress ? null : "beginning");
      setProgressLoading(false);
    });

    const coverTimer = setTimeout(() => {
      setIfChanged(setShowCover, false);
    }, 1200);

    return () => {
      cancelled = true;
      clearTimeout(coverTimer);
    };
  }, [authToken, progressItem, progressOwner, streamSource?.uri, visible]);

  const handleFirstFrame = useCallback(() => {
    setIfChanged(setHasFirstFrame, true);
    setIfChanged(setShowCover, false);

    if (!firstFrameLoggedRef.current) {
      firstFrameLoggedRef.current = true;
      const timeToFirstFrameMs = openedAtRef.current ? Date.now() - openedAtRef.current : 0;
      const currentCacheMetric = cacheMetricRef.current;
      console.log("[VideoPerf]", {
        sourceUri: sourceUriRef.current,
        playbackUri: playbackUriRef.current,
        timeToFirstFrameMs,
        cacheHit: currentCacheMetric?.cacheHit,
        downloadMs: currentCacheMetric?.downloadMs || 0,
        cacheHitRate: currentCacheMetric?.cacheHitRate,
      });
      onFirstFrameRef.current?.({
        timeToFirstFrameMs,
        cacheMetric: currentCacheMetric,
      });
    }
  }, []);

  const handlePlaybackMetric = useCallback((metric) => {
    const currentCacheMetric = cacheMetricRef.current;
    console.log("[VideoFullScreenViewer] Playback metric received:", {
      sourceUri: sourceUriRef.current,
      playbackUri: playbackUriRef.current,
      cacheHit: currentCacheMetric?.cacheHit,
      downloadMs: currentCacheMetric?.downloadMs || 0,
      cacheHitRate: currentCacheMetric?.cacheHitRate,
      bufferingMs: metric.bufferingMs,
      startupMs: metric.startupMs,
    });
  }, []);

  const handleProgress = useCallback(
    ({ currentTime, duration }) => {
      if (!visible || !progressItem || !resumeChoice) return;

      const now = Date.now();
      if (now - lastSavedAtRef.current < PROGRESS_SAVE_INTERVAL_MS) return;

      lastSavedAtRef.current = now;
      saveVideoProgress(
        progressOwner,
        progressItem,
        {
          positionSeconds: currentTime,
          durationSeconds: duration,
        },
        { token: authToken }
      );
    },
    [authToken, progressItem, progressOwner, resumeChoice, visible]
  );

  const handlePlaybackEnd = useCallback((progress = {}) => {
    if (progressItem) {
      const currentTime = Number(progress.currentTime || 0);
      const duration = Number(progress.duration || 0);
      if (!duration || duration - currentTime > 2) return;
      clearVideoProgress(progressOwner, progressItem, { token: authToken });
    }
  }, [authToken, progressItem, progressOwner]);

  const handleContinueWatching = useCallback(() => {
    setResumeChoice("continue");
  }, []);

  const handlePlayFromBeginning = useCallback(() => {
    if (progressItem) {
      clearVideoProgress(progressOwner, progressItem, { token: authToken });
    }
    setSavedProgress(null);
    setResumeChoice("beginning");
  }, [authToken, progressItem, progressOwner]);

  const showResumePrompt =
    Boolean(currentMediaId) &&
    Boolean(savedProgress && !resumeChoice && !progressLoading) &&
    shouldOfferResume(savedProgress, currentMediaId);
  const shouldPlay = visible && Boolean(playbackSource) && !cacheLoading && !progressLoading && Boolean(resumeChoice);
  const initialPositionSeconds =
    resumeChoice === "continue" && shouldOfferResume(savedProgress, currentMediaId)
      ? savedProgress?.lastPosition ?? savedProgress?.positionSeconds ?? 0
      : 0;

  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
    >
      <StatusBar hidden={visible} barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={styles.container}>
        <TouchableOpacity style={styles.closeButton} onPress={onClose} activeOpacity={0.85}>
          <Ionicons name="close-circle" size={40} color="#fff" />
        </TouchableOpacity>

        {canDelete ? (
          <TouchableOpacity style={styles.deleteButton} onPress={onDelete} activeOpacity={0.85}>
            <Ionicons name="trash" size={26} color="#FCA5A5" />
          </TouchableOpacity>
        ) : null}

        {playbackSource ? (
          <>
            <ZoomableMedia style={styles.fullScreenVideo}>
              <VideoPlayer
                key={`${playbackSource.uri}-${resumeChoice || "waiting"}`}
                source={playbackSource}
                style={styles.fullScreenVideo}
                contentFit="contain"
                nativeControls
                fullscreen
                shouldPlay={shouldPlay}
                initialPositionSeconds={initialPositionSeconds}
                surfaceType="textureView"
                posterSource={thumbnailSource}
                onFirstFrameRender={handleFirstFrame}
                onPlaybackMetric={handlePlaybackMetric}
                onPlaybackProgress={handleProgress}
                onPlaybackEnd={handlePlaybackEnd}
              />
            </ZoomableMedia>

            {((cacheLoading || progressLoading || showCover) && !hasFirstFrame && !showResumePrompt) ? (
              <View style={styles.videoLoadingCover} pointerEvents="none">
                {thumbnailSource ? (
                  <CachedImage source={thumbnailSource} style={styles.fullScreenVideo} resizeMode="contain" />
                ) : null}
                <ActivityIndicator size="large" color="#fff" style={styles.videoLoadingIndicator} />
                {cacheLoading || progressLoading ? <Text style={styles.loadingText}>Preparing video...</Text> : null}
              </View>
            ) : null}

            <ContinueWatchingModal
              visible={showResumePrompt}
              thumbnailSource={thumbnailSource}
              title={mediaItem?.original_file_name || mediaItem?.stored_file_name || mediaItem?.title || "Video"}
              positionSeconds={savedProgress?.positionSeconds}
              durationSeconds={savedProgress?.durationSeconds}
              onContinue={handleContinueWatching}
              onStartOver={handlePlayFromBeginning}
              onClose={handlePlayFromBeginning}
            />
          </>
        ) : (
          <View style={[styles.fullScreenVideo, { justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={styles.noVideoText}>{sourceUri ? `Loading video...` : `No video available`}</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  fullScreenVideo: {
    width: "100%",
    height: "100%",
  },
  videoLoadingCover: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  videoLoadingIndicator: {
    position: "absolute",
  },
  loadingText: {
    position: "absolute",
    top: "55%",
    color: "#fff",
    fontSize: 13,
  },
  noVideoText: {
    color: "#fff",
    fontSize: 16,
    textAlign: "center",
  },
  closeButton: {
    position: "absolute",
    top: 40,
    right: 20,
    zIndex: 2,
    backgroundColor: "#000000",
    borderRadius: 22,
    padding: 2,
  },
  deleteButton: {
    position: "absolute",
    top: 42,
    left: 20,
    zIndex: 2,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
});
