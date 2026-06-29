// TODO:
// Migrate this upload path to the Expo SDK 54 File/Directory API.
// Legacy API is temporarily retained to preserve production stability.
import * as FileSystem from "expo-file-system/legacy";
import {
  createAssetDedupKey,
  SUPPORTED_FILE_EXTENSIONS,
  SUPPORTED_IMAGE_EXTENSIONS,
  SUPPORTED_VIDEO_EXTENSIONS,
} from "./mediaConstants";
import {
  getFileExtensionFromUri,
  getFileSizeAsync,
  normalizeUploadUri,
} from "./fileUtils";
import { base64ToBytes, sha256Bytes } from "./sha256";

const DEFAULT_MAX_HASH_BYTES = 64 * 1024 * 1024;

const MIME_BY_EXTENSION = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  qt: "video/quicktime",
  m4v: "video/x-m4v",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  "3gp": "video/3gpp",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const firstString = (...values) =>
  values.find((value) => typeof value === "string" && value.trim())?.trim() || "";

const coercePositiveFileSize = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
};

export const getPreparedFileExtension = (value = "") => {
  const clean = String(value || "").split("?")[0].split("#")[0];
  const match = clean.match(/\.([^.\/\\]+)$/);
  return match ? match[1].toLowerCase() : "";
};

export const getMimeTypeFromPreparedExtension = (extension, fallback = "application/octet-stream") =>
  MIME_BY_EXTENSION[String(extension || "").toLowerCase()] || fallback;

const getOriginalFileName = (asset = {}, fallbackCategory = "file") => {
  const explicit = firstString(
    asset.originalFileName,
    asset.original_file_name,
    asset.fileName,
    asset.filename,
    asset.name
  );
  if (explicit) return explicit;

  const uriName = firstString(asset.uri, asset.localUri, asset.local_uri).split(/[\\/]/).pop();
  if (uriName && getPreparedFileExtension(uriName)) return uriName;

  const extension = getFileExtensionFromUri(firstString(asset.uri, asset.localUri, asset.local_uri), "bin");
  return `${fallbackCategory}-${Date.now()}.${extension || "bin"}`;
};

const getMediaType = ({ extension, mimeType, category, mediaType, kind }) => {
  const normalizedCategory = String(category || mediaType || kind || "").toLowerCase();
  const normalizedMime = String(mimeType || "").toLowerCase();

  if (
    SUPPORTED_IMAGE_EXTENSIONS.has(extension) ||
    normalizedMime.startsWith("image/") ||
    ["image", "images", "photo", "photos"].includes(normalizedCategory)
  ) {
    return "image";
  }

  if (
    SUPPORTED_VIDEO_EXTENSIONS.has(extension) ||
    normalizedMime.startsWith("video/") ||
    ["video", "videos"].includes(normalizedCategory)
  ) {
    return "video";
  }

  if (SUPPORTED_FILE_EXTENSIONS.has(extension) || ["file", "files", "document"].includes(normalizedCategory)) {
    return "file";
  }

  return null;
};

const fileSystemCompat = FileSystem;

const computeSha256IfSafe = async (uri, fileSize, maxHashBytes) => {
  if (!uri || !fileSize || fileSize > maxHashBytes) {
    return {
      sha256Hash: "",
      skippedReason: fileSize > maxHashBytes ? "file_too_large_for_memory_safe_hash" : "",
    };
  }

  try {
    const fileInfo = await FileSystem.getInfoAsync(uri, { size: true });
    if (!fileInfo?.exists || Number(fileInfo?.size || 0) <= 0 || Number(fileInfo.size) > maxHashBytes) {
      return { sha256Hash: "", skippedReason: "hash_skipped_for_size" };
    }

    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: fileSystemCompat?.EncodingType?.Base64 || "base64",
    });
    return { sha256Hash: sha256Bytes(base64ToBytes(base64)), skippedReason: "" };
  } catch (error) {
    return { sha256Hash: "", skippedReason: error?.message || "hash_unavailable" };
  }
};

export const prepareMediaForUpload = async (asset = {}, options = {}) => {
  const assetUri = firstString(asset.uri, asset.localUri, asset.local_uri);
  if (!assetUri) {
    throw new Error("Upload asset is missing a URI.");
  }

  const category = options.category || asset.category || asset.mediaType || asset.kind || "file";
  const originalFileName = getOriginalFileName(asset, category);
  const normalizedUri = await normalizeUploadUri(assetUri, originalFileName);
  const extension = getPreparedFileExtension(originalFileName) || getFileExtensionFromUri(normalizedUri, "bin");
  const explicitMime = firstString(asset.mimeType, asset.content_type, asset.contentType, asset.type).toLowerCase();
  const mimeType = explicitMime.includes("/")
    ? explicitMime
    : getMimeTypeFromPreparedExtension(extension);
  const fileSize = coercePositiveFileSize(asset.size || asset.fileSize || asset.file_size) ?? (await getFileSizeAsync(normalizedUri));
  const mediaType = getMediaType({
    extension,
    mimeType,
    category,
    mediaType: asset.mediaType,
    kind: asset.kind,
  });
  const shouldHash = options.computeSha256 !== false;
  const hashResult = shouldHash
    ? await computeSha256IfSafe(normalizedUri, fileSize, options.maxHashBytes || DEFAULT_MAX_HASH_BYTES)
    : { sha256Hash: firstString(asset.sha256_hash, asset.sha256Hash), skippedReason: "" };

  const dedupKey = createAssetDedupKey(asset, {
    ...asset,
    filename: originalFileName,
  }, fileSize);

  return {
    ...asset,
    preparedForUpload: true,
    uri: normalizedUri,
    localUri: normalizedUri,
    local_uri: normalizedUri,
    name: originalFileName,
    fileName: originalFileName,
    originalFileName,
    original_file_name: originalFileName,
    type: mimeType,
    mimeType,
    content_type: mimeType,
    size: fileSize,
    fileSize,
    file_size: fileSize || null,
    extension,
    mediaType,
    dedup_key: dedupKey,
    dedupKey,
    kind: mediaType === "image" ? "photo" : mediaType || asset.kind,
    sha256Hash: hashResult.sha256Hash,
    sha256_hash: hashResult.sha256Hash,
    hashSkippedReason: hashResult.skippedReason,
    metadata: {
      ...(asset.metadata || {}),
      original_file_name: originalFileName,
      mime_type: mimeType,
      media_type: mediaType,
      file_size: fileSize,
      sha256_hash: hashResult.sha256Hash || undefined,
    },
  };
};
