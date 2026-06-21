import * as VideoThumbnails from "expo-video-thumbnails";
import * as FileSystem from "expo-file-system/legacy";
import { getMediaUri, getVideoThumbnailUri, isBackupMedia } from "./media";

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
const getCachedVideoPath = (videoUri) =>
  videoUri ? `${THUMBNAIL_DIR}${hashString(videoUri)}-source.mp4` : null;
const isRemoteUri = (uri) => /^https?:\/\//i.test(String(uri || ""));

const ensureDirectory = async (directoryUri) => {
  const info = await FileSystem.getInfoAsync(directoryUri);

  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(directoryUri, { intermediates: true });
  }
};

const getLocalVideoUriForThumbnail = async (videoUri, options = {}) => {
  if (!isRemoteUri(videoUri)) {
    return videoUri;
  }

  if (!options.allowRemoteDownload) {
    return null;
  }

  const cachePath = getCachedVideoPath(videoUri);
  if (!cachePath) {
    return null;
  }

  const cachedInfo = await FileSystem.getInfoAsync(cachePath, { size: true });
  if (cachedInfo.exists && Number(cachedInfo.size || 0) > 0) {
    return cachePath;
  }

  await ensureDirectory(THUMBNAIL_DIR);
  await FileSystem.downloadAsync(videoUri, cachePath, {
    headers: options.headers || {},
  });

  const downloadedInfo = await FileSystem.getInfoAsync(cachePath, { size: true });
  if (!downloadedInfo.exists || Number(downloadedInfo.size || 0) <= 0) {
    await FileSystem.deleteAsync(cachePath, { idempotent: true }).catch(() => {});
    return null;
  }

  return cachePath;
};

const createCachedVideoThumbnailUri = async (videoUri, options = {}) => {
  const cachePath = getCachedThumbnailPath(videoUri);

  if (!videoUri || !cachePath) {
    return null;
  }

  const cachedInfo = await FileSystem.getInfoAsync(cachePath);

  if (cachedInfo.exists) {
    return cachePath;
  }

  await ensureDirectory(THUMBNAIL_DIR);

  const localVideoUri = await getLocalVideoUriForThumbnail(videoUri, options);

  if (!localVideoUri) {
    return null;
  }

  try {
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
  } finally {
    if (isRemoteUri(videoUri) && localVideoUri !== videoUri) {
      await FileSystem.deleteAsync(localVideoUri, { idempotent: true }).catch(() => {});
    }
  }
};

export const getOrCreateVideoThumbnailUri = async (item, explicitVideoUri, options = {}) => {
  const videoUri = explicitVideoUri || getMediaUri(item);
  const headers = options.token ? { Authorization: `Bearer ${options.token}` } : options.headers;
  const allowRemoteDownload = Boolean(
    options.allowRemoteDownload ||
      isBackupMedia(item) ||
      headers?.Authorization
  );

  if (videoUri && !isRemoteUri(videoUri)) {
    const generatedUri = await createCachedVideoThumbnailUri(videoUri);
    if (generatedUri) {
      return generatedUri;
    }
  }

  const remoteThumbnailUri = getVideoThumbnailUri(item);
  if (remoteThumbnailUri) {
    return remoteThumbnailUri;
  }

  if (!videoUri) return null;

  // Tier 1: Memory Cache
  if (memoryCache.has(videoUri)) return memoryCache.get(videoUri);

  if (!pendingThumbnails.has(videoUri)) {
    pendingThumbnails.set(
      videoUri,
      createCachedVideoThumbnailUri(videoUri, { allowRemoteDownload, headers })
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
