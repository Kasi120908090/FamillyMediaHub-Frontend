import React, { useEffect, useState, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CachedImage from "./CachedImage";
import { getVideoThumbnailSource } from "../../utils/media";
import { getOrCreateVideoThumbnailUri } from "../../utils/videoThumbnails";
import { formatDuration, MediaBadge } from "./MediaDesign";
import { useAuth } from "../../hooks/useAuth";

function VideoFallback({ style }) {
  return (
    <View style={[styles.media, styles.fallback, style]}>
      <Ionicons name="videocam" size={26} color="#BFDBFE" />
    </View>
  );
}

export default function VideoThumbnail({
  item,
  style,
  thumbnailUri,
  showDuration = false,
  small = false,
}) {
  const { authToken } = useAuth();
  const remoteThumbSource = useMemo(() => {
    if (thumbnailUri) return { uri: thumbnailUri };
    return getVideoThumbnailSource(item, authToken);
  }, [item, thumbnailUri, authToken]);

  const [generatedThumb, setGeneratedThumb] = useState(null);

  useEffect(() => {
    let isMounted = true;

    getOrCreateVideoThumbnailUri(item, null, { token: authToken }).then((uri) => {
      if (isMounted) {
        setGeneratedThumb((current) => (current === uri ? current : uri));
      }
    });

    return () => {
      isMounted = false;
    };
  }, [item, remoteThumbSource?.uri, authToken]);

  const displaySource =
    generatedThumb && generatedThumb !== remoteThumbSource?.uri
      ? { uri: generatedThumb }
      : remoteThumbSource || (generatedThumb ? { uri: generatedThumb } : null);

  return (
    <View style={[styles.container, style]}>
      {displaySource ? (
        <CachedImage source={displaySource} style={styles.media} resizeMode="cover" />
      ) : (
        <VideoFallback />
      )}

      <View style={styles.overlay}>
        <View style={[styles.playBadge, small && styles.playBadgeSmall]}>
          <Ionicons name={small ? "play" : "play-sharp"} size={small ? 12 : 20} color="#fff" />
        </View>
      </View>

      {showDuration && item?.duration > 0 && (
        <MediaBadge icon="time-outline">
          {formatDuration(item.duration)}
        </MediaBadge>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    backgroundColor: "#111827",
  },
  media: {
    width: "100%",
    height: "100%",
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.24)",
  },
  playBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.48)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.38)",
  },
  playBadgeSmall: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
});
