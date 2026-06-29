// TODO:
// Migrate this upload path to the Expo SDK 54 File/Directory API.
// Legacy API is temporarily retained to preserve production stability.
import * as FileSystem from "expo-file-system/legacy";
import { createBackupLogger } from "./backupLogger";

const logger = createBackupLogger("BackupScan");
const sizeCache = new Map();
const warnedSizeFailures = new Set();

const coercePositiveSize = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
};

const getAssetUri = (asset = {}, info = null) =>
  [info?.localUri, info?.uri, asset?.localUri, asset?.uri].find(
    (value) => typeof value === "string" && value.trim()
  ) || null;

const warnOnce = (key, payload) => {
  if (warnedSizeFailures.has(key)) {
    return;
  }

  warnedSizeFailures.add(key);
  logger.warn("File size unavailable; continuing with unknown size", payload);
};

export const resolveNullableFileSize = async (asset = {}, info = null) => {
  const metadataSize = coercePositiveSize(asset.fileSize ?? asset.size ?? info?.size ?? info?.fileSize);
  if (metadataSize !== null) {
    return metadataSize;
  }

  const uri = getAssetUri(asset, info);
  if (!uri) {
    return null;
  }

  const cacheKey = String(uri);
  if (sizeCache.has(cacheKey)) {
    return sizeCache.get(cacheKey);
  }

  try {
    const fileInfo = await FileSystem.getInfoAsync(uri, { size: true });
    const resolvedSize = coercePositiveSize(fileInfo?.size);
    sizeCache.set(cacheKey, resolvedSize);
    return resolvedSize;
  } catch (error) {
    const resolvedSize = null;
    sizeCache.set(cacheKey, resolvedSize);
    warnOnce(cacheKey, {
      id: asset?.id,
      uri,
      reason: error?.message || "unknown",
    });
    return resolvedSize;
  }
};

export const formatNullableSize = (size) =>
  size === null || size === undefined ? "unknown" : Number(size);
