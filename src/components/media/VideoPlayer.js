import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View, Text, TouchableOpacity, Animated, ActivityIndicator } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { getVideoSource } from "../../utils/media";
import CachedImage from "./CachedImage";

const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;
const __DEV_LOGS__ =
  typeof __DEV__ !== "undefined"
    ? __DEV__
    : typeof process !== "undefined" && process.env?.NODE_ENV !== "production";

const setIfChanged = (setter, nextValue) => {
  setter((current) => (Object.is(current, nextValue) ? current : nextValue));
};

export default function VideoPlayer({
  source,
  style,
  contentFit = "contain",
  nativeControls = true,
  loop = false,
  muted = false,
  shouldPlay = false,
  surfaceType = "surfaceView",
  onFirstFrameRender,
  onPlaybackMetric,
  posterSource,
  ...rest
}) {
  const renderStartRef = useRef(Date.now());
  const [errorMessage, setErrorMessage] = useState("");
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  const posterOpacity = useRef(new Animated.Value(1)).current;
  const retryTimerRef = useRef(null);
  const retryCountRef = useRef(0);
  const shouldPlayRef = useRef(shouldPlay);
  const isPlayingRef = useRef(false);
  const firstFrameRenderedRef = useRef(false);
  const mountedRef = useRef(true);
  const controlledPlayerRef = useRef(null);

  const videoSource = useMemo(() => getVideoSource(source), [source]);
  const videoUri = videoSource?.uri;

  if (__DEV_LOGS__) {
    console.log("VideoPlayer Render", {
      videoUri,
      shouldPlay,
      retryCount,
      hasFirstFrame,
      isRetrying,
    });
  }
  
  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = loop;
    p.muted = muted;
  });

  // Sync reactive props with the player instance
  useEffect(() => {
    if (player) {
      player.loop = loop;
      player.muted = muted;
    }
  }, [player, loop, muted]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      posterOpacity.stopAnimation();
    };
  }, [posterOpacity]);

  useEffect(() => {
    shouldPlayRef.current = shouldPlay;
  }, [shouldPlay]);

  useEffect(() => {
    retryCountRef.current = retryCount;
  }, [retryCount]);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const scheduleRetry = useCallback((targetPlayer) => {
    if (retryTimerRef.current || retryCountRef.current >= MAX_RETRIES) {
      return;
    }

    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;

      if (!mountedRef.current || !shouldPlayRef.current || retryCountRef.current >= MAX_RETRIES) {
        return;
      }

      const nextRetryCount = retryCountRef.current + 1;
      retryCountRef.current = nextRetryCount;
      setIfChanged(setRetryCount, nextRetryCount);

      try {
        targetPlayer.replay();
        isPlayingRef.current = true;
      } catch (error) {
        console.warn("[VideoPlayer] Retry replay error:", error?.message || error);
      }
    }, RETRY_DELAY);
  }, []);

  useEffect(() => {
    if (!player) return;

    const subscription = player.addListener(
      "statusChange",
      ({ status: newStatus }) => {
        if (__DEV_LOGS__) {
          console.log("Status:", newStatus);
          console.log("retryCount:", retryCountRef.current);
        }

        if (newStatus === "error") {
          if (retryCountRef.current < MAX_RETRIES) {
            setIfChanged(setIsRetrying, true);
            setErrorMessage((current) => {
              const next = `Connection dropped. Retrying (${retryCountRef.current + 1}/${MAX_RETRIES})...`;
              return current === next ? current : next;
            });
            scheduleRetry(player);
          } else {
            clearRetryTimer();
            setIfChanged(setIsRetrying, false);
            setIfChanged(setErrorMessage, "Video unavailable. Please check your connection.");
          }
        } else if (newStatus === "readyToPlay") {
          clearRetryTimer();
          retryCountRef.current = 0;
          setIfChanged(setIsRetrying, false);
          setIfChanged(setRetryCount, 0);
          setIfChanged(setErrorMessage, "");
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [clearRetryTimer, player, scheduleRetry]);

  const handleFirstFrame = useCallback(() => {
    if (firstFrameRenderedRef.current) {
      return;
    }

    firstFrameRenderedRef.current = true;
    setIfChanged(setHasFirstFrame, true);
    setIfChanged(setErrorMessage, "");

    Animated.timing(posterOpacity, {
      toValue: 0,
      duration: 350,
      useNativeDriver: true,
    }).start();

    const startupMs = Date.now() - renderStartRef.current;
    onFirstFrameRender?.();
    onPlaybackMetric?.({
      bufferingMs: 0,
      startupMs,
    });
  }, [onFirstFrameRender, onPlaybackMetric, posterOpacity]);

  useEffect(() => {
    renderStartRef.current = Date.now();
    firstFrameRenderedRef.current = false;
    retryCountRef.current = 0;
    isPlayingRef.current = false;
    clearRetryTimer();
    setIfChanged(setHasFirstFrame, false);
    setIfChanged(setRetryCount, 0);
    setIfChanged(setIsRetrying, false);
    setIfChanged(setErrorMessage, "");
    posterOpacity.setValue(1);
  }, [clearRetryTimer, posterOpacity, videoUri]);

  useEffect(() => {
    if (!player) {
      return;
    }

    if (controlledPlayerRef.current !== player) {
      controlledPlayerRef.current = player;
      isPlayingRef.current = false;
    }

    if (shouldPlay === isPlayingRef.current) {
      return;
    }

    try {
      if (shouldPlay) {
        player.play();
      } else {
        player.pause();
      }
      isPlayingRef.current = shouldPlay;
    } catch (error) {
      console.warn("[VideoPlayer] Playback control error:", error?.message || error);
    }
  }, [player, shouldPlay]);

  useEffect(() => {
    return () => {
      try {
        player?.pause?.();
        isPlayingRef.current = false;
      } catch (error) {
        console.warn("[VideoPlayer] Cleanup pause error:", error?.message || error);
      }
    };
  }, [player]);

  if (!videoSource?.uri) {
    return (
      <View style={[styles.fallback, style, { backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }]}>
        <Ionicons name="alert-circle" size={40} color="#FCA5A5" />
        <Text style={styles.errorText}>Video unavailable</Text>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, style]}>
      <VideoView
        player={player}
        style={styles.video}
        nativeControls={nativeControls}
        contentFit={contentFit}
        surfaceType={surfaceType}
        posterSource={posterSource}
        onFirstFrameRender={handleFirstFrame}
        {...rest}
      />

      {posterSource && (
        <Animated.View 
          style={[StyleSheet.absoluteFill, { opacity: posterOpacity }]} 
          pointerEvents="none"
        >
          <CachedImage 
            source={posterSource} 
            style={styles.video} 
            contentFit={contentFit}
            transition={0} 
          />
        </Animated.View>
      )}

      {(!hasFirstFrame || isRetrying) && !errorMessage && (
        <View style={styles.loaderOverlay}>
          <ActivityIndicator size="large" color="#fff" />
          {isRetrying && (
            <Text style={styles.retryStatusText}>Reconnecting...</Text>
          )}
        </View>
      )}

      {errorMessage ? (
        <TouchableOpacity 
          style={styles.errorOverlay} 
          onPress={() => {
            clearRetryTimer();
            retryCountRef.current = 0;
            setIfChanged(setRetryCount, 0);
            setIfChanged(setIsRetrying, true);
            try {
              player.replay();
              isPlayingRef.current = true;
            } catch (error) {
              console.warn("[VideoPlayer] Manual retry error:", error?.message || error);
            }
          }}
          disabled={isRetrying}
        >
          <Ionicons 
            name={isRetrying ? "sync" : "alert-circle"} 
            size={40} 
            color={isRetrying ? "#fff" : "#FCA5A5"} 
          />
          <Text style={styles.errorText}>{errorMessage}</Text>
          {!isRetrying && (
            <View style={styles.retryBadge}>
              <Text style={styles.retryText}>Tap to Retry</Text>
            </View>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: "#111827",
    overflow: "hidden",
  },
  video: {
    width: "100%",
    height: "100%",
    backgroundColor: "#000",
  },
  fallback: {
    width: "100%",
    height: "100%",
    backgroundColor: "#000",
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(0,0,0,0.7)",
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  errorText: {
    color: "#fff",
    fontSize: 14,
    textAlign: "center",
    marginTop: 10,
  },
  retryStatusText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  retryBadge: {
    marginTop: 14,
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  retryText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  controlButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: "center",
    alignItems: "center",
  },
});
