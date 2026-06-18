import { useEffect, useMemo } from "react";
import { Platform } from "react-native";
import { useVideoPlayer } from "expo-video";
import { getVideoSource } from "../../utils/media";

export function useManagedVideoPlayer(source, options = {}) {
  const videoSource = useMemo(() => getVideoSource(source), [source]);

  const player = useVideoPlayer(videoSource, (playerInstance) => {
    if (typeof options.loop === "boolean") {
      playerInstance.loop = options.loop;
    }

    if (typeof options.muted === "boolean") {
      playerInstance.muted = options.muted;
    }

    if (typeof options.playbackRate === "number") {
      playerInstance.playbackRate = options.playbackRate;
    }

    // Production Quick-Start: Aggressive buffering
    if (Platform.OS === 'ios') {
      // Buffer 5 seconds ahead to prevent stalling during initial playback
      playerInstance.preferredForwardBufferDuration = 5;
    }

    playerInstance.staysActiveInBackground = options.staysActiveInBackground ?? false;

    if (typeof options.keepScreenOnWhilePlaying === "boolean") {
      playerInstance.keepScreenOnWhilePlaying = options.keepScreenOnWhilePlaying;
    }

    if (typeof options.timeUpdateEventInterval === "number") {
      playerInstance.timeUpdateEventInterval = options.timeUpdateEventInterval;
    }

    options.onSetup?.(playerInstance);
  });

  useEffect(() => {
    if (!player || !videoSource) {
      return;
    }

    player.replaceAsync(videoSource).catch((error) => {
      console.warn("[VideoPlayerManager] replaceAsync failed:", error?.message || error);
    });
  }, [player, videoSource]);

  useEffect(() => {
    if (!player) {
      return;
    }

    if (typeof options.loop === "boolean") {
      player.loop = options.loop;
    }

    if (typeof options.muted === "boolean") {
      player.muted = options.muted;
    }

    if (typeof options.playbackRate === "number") {
      player.playbackRate = options.playbackRate;
    }

    if (typeof options.keepScreenOnWhilePlaying === "boolean") {
      player.keepScreenOnWhilePlaying = options.keepScreenOnWhilePlaying;
    }
  }, [player, options.loop, options.muted, options.playbackRate, options.keepScreenOnWhilePlaying]);

  useEffect(() => {
    if (!player || options.shouldPlay === undefined) {
      return;
    }

    try {
      if (options.shouldPlay) {
        player.play();
      } else {
        player.pause();
      }
    } catch (error) {
      console.warn("[VideoPlayerManager] Playback control failed:", error?.message || error);
    }
  }, [player, options.shouldPlay]);

  return player;
}

export const resolveVideoSource = (source) => getVideoSource(source);
