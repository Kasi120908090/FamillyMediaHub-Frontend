import * as VideoThumbnails from "expo-video-thumbnails";
import * as FileSystem from "expo-file-system/legacy";
import { getMediaUri, getVideoThumbnailUri } from "./media";
import { prepareCachedVideoUri } from "./videoCache";

const THUMBNAIL_DIR = `${FileSystem.cacheDirectory}video-thumbnails/`;

// Production Cache Tiers
const memoryCache = new Map();
const pendingThumbnails = new Map();
// Note: In a full production build, SQLite would be used to store mapping of 
// videoUri -> localCachePath to survive cache wipes and look up instantly.

const hashString = (value) => {
  const input = String(value || "");
  let hash = 5381;

  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 33) ^ input.charCodeAt(index);
  }

  return (hash >>> 0).toString(36);
};

const getCachedThumbnailPath = (videoUri) =>
  videoUri ? `${THUMBNAIL_DIR}${hashString(videoUri)}.jpg` : null;
const isRemoteUri = (uri) => /^https?:\/\//i.test(String(uri || ""));

const ensureDirectory = async (directoryUri) => {
  const info = await FileSystem.getInfoAsync(directoryUri);

  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(directoryUri, { intermediates: true });
  }
};

const getLocalVideoUriForThumbnail = async (videoUri) => {
  if (!isRemoteUri(videoUri)) {
    return videoUri;
  }

  const cacheMetric = await prepareCachedVideoUri(videoUri);
  return cacheMetric?.uri || videoUri;
};

const createCachedVideoThumbnailUri = async (videoUri) => {
  const cachePath = getCachedThumbnailPath(videoUri);

  if (!videoUri || !cachePath) {
    return null;
  }

  const cachedInfo = await FileSystem.getInfoAsync(cachePath);

  if (cachedInfo.exists) {
    return cachePath;
  }

  await ensureDirectory(THUMBNAIL_DIR);

  const localVideoUri = await getLocalVideoUriForThumbnail(videoUri);
  const thumbnail = await VideoThumbnails.getThumbnailAsync(localVideoUri, {
    time: 1000,
    quality: 0.75,
  });

  if (!thumbnail?.uri) {
    return null;
  }

  await FileSystem.copyAsync({
    from: thumbnail.uri,
    to: cachePath,
  });

  return cachePath;
};

export const getOrCreateVideoThumbnailUri = async (item, explicitVideoUri) => {
  const remoteThumbnailUri = getVideoThumbnailUri(item);
  if (remoteThumbnailUri) {
    return remoteThumbnailUri;
  }

  const videoUri = explicitVideoUri || getMediaUri(item);
  if (!videoUri) return null;

  // Tier 1: Memory Cache
  if (memoryCache.has(videoUri)) return memoryCache.get(videoUri);

  if (!pendingThumbnails.has(videoUri)) {
    pendingThumbnails.set(
      videoUri,
      createCachedVideoThumbnailUri(videoUri)
        .then(uri => {
          if (uri) memoryCache.set(videoUri, uri);
          return uri;
        })
        .catch((error) => {
          console.warn("[VideoThumbnailService] Generation failed", error);
          return null;
        })
        .finally(() => {
          pendingThumbnails.delete(videoUri);
        })
    );
  }

  return pendingThumbnails.get(videoUri);
};

export const prefetchThumbnails = (items) => {
  items.slice(0, 5).forEach(item => getOrCreateVideoThumbnailUri(item));
};
