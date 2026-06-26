import { ENDPOINTS } from "../../config/endpoints";
import { apiRequest } from "../api";
import { Sha256, sha256Bytes } from "../../utils/sha256";
import { prepareMediaForUpload } from "../../utils/mediaPreparation";
import {
  CHUNK_SIZE_NORMAL,
  createFileBlob,
  getUploadSpeed,
  shouldEmitProgress,
  sliceBlob,
} from "../upload/chunkUploadUtils";

const LARGE_VIDEO_LIMIT = 200 * 1024 * 1024;
const VIDEO_CHUNK_SIZE = CHUNK_SIZE_NORMAL;

const isFormDataTarget = (target) => typeof FormData !== "undefined" && target instanceof FormData;

const appendUploadField = (target, key, value) => {
  if (value === undefined || value === null || value === "") {
    return;
  }

  if (isFormDataTarget(target)) {
    target.append(key, String(value));
  } else {
    target[key] = value;
  }
};

const normalizeUploadCategory = (category, fileType = "") => {
  const normalized = String(category || "").toLowerCase();
  if (normalized === "photo" || normalized === "image") return "images";
  if (normalized === "video") return "videos";
  if (normalized === "file" || normalized === "document") return "files";
  if (normalized) return normalized;
  if (String(fileType || "").startsWith("video/")) return "videos";
  if (String(fileType || "").startsWith("image/")) return "images";
  return "files";
};

const isLargeVideoUpload = (payload) =>
  normalizeUploadCategory(payload?.category, payload?.file?.type) === "videos" &&
  String(payload?.file?.type || "").startsWith("video/") &&
  Number(payload?.file?.size || 0) > LARGE_VIDEO_LIMIT;

const appendOptionalUploadFields = (target, payload) => {
  appendUploadField(target, "child_id", payload.child_id);
  appendUploadField(target, "device_id", payload.device_id);
  appendUploadField(target, "subfolder", payload.subfolder);
  appendUploadField(target, "category", normalizeUploadCategory(payload.category, payload.file?.type));
  appendUploadField(target, "duration", payload.file?.duration);
};

const getUploadId = (response) =>
  response?.upload_id || response?.uploadId || response?.id || null;

const getCompletedMedia = (response) =>
  response?.media || response?.item || response?.data || response;

const prepareUploadPayload = async (payload) => {
  if (!payload || !payload.file || !payload.file.uri) {
    throw new Error("Upload payload is missing a valid file.");
  }

  const normalizedFile = payload.file.preparedForUpload
    ? payload.file
    : await prepareMediaForUpload(payload.file, {
        category: payload.category,
        computeSha256: false,
      });

  if (!normalizedFile || !normalizedFile.uri) {
    throw new Error("Unable to normalize file URI for upload.");
  }

  return {
    ...payload,
    file: normalizedFile,
  };
};

const uploadChunkedVideo = async (payload, token, options = {}) => {
  const fileSize = Number(payload.file.size || 0);

  if (!fileSize) {
    throw new Error("Unable to read video size. Choose the video again and retry.");
  }

  const chunkSize = options.chunkSize || VIDEO_CHUNK_SIZE;
  const totalChunks = Math.ceil(fileSize / chunkSize);
  const initBody = {
    filename: payload.file.name,
    file_size: fileSize,
    total_chunks: totalChunks,
    chunk_size: chunkSize,
    content_type: payload.file.type || "video/mp4",
  };

  appendOptionalUploadFields(initBody, payload);

  const initResponse = await apiRequest(ENDPOINTS.media.initUpload, {
    method: "POST",
    token,
    body: initBody,
    signal: options.signal,
  });

  const uploadId = getUploadId(initResponse);

  if (!uploadId) {
    throw new Error("The server did not return an upload id for this video.");
  }

  options.onUploadStart?.({ uploadId, mode: "chunked", totalChunks });

  const fileBlob = await createFileBlob(payload.file.uri);
  const finalChecksum = new Sha256();
  let uploadedBytes = 0;
  let completedChunks = 0;
  let chunkIndex = 0;
  let lastTickAt = Date.now();
  let lastSpeedBytes = 0;
  let lastEmittedAt = 0;
  let lastEmittedBytes = 0;

  options.onProgress?.({
    mode: "chunked",
    phase: "starting",
    uploadId,
    progress: 0,
    uploadedChunks: 0,
    totalChunks,
    uploadedBytes: 0,
    totalBytes: fileSize,
    uploadSpeedBps: 0,
  });

  while (uploadedBytes < fileSize) {
    if (options.signal?.aborted) {
      const abortError = new Error("Upload cancelled");
      abortError.name = "AbortError";
      throw abortError;
    }

    const position = uploadedBytes;
    const length = Math.min(chunkSize, fileSize - position);
    const end = position + length;
    const chunkBlob = sliceBlob(fileBlob, position, end, payload.file.type || "video/mp4");
    const chunkBytes = new Uint8Array(await chunkBlob.arrayBuffer());
    const checksum = sha256Bytes(chunkBytes);
    finalChecksum.update(chunkBytes);
    const formData = new FormData();

    formData.append("chunk_index", String(chunkIndex));
    formData.append("checksum", checksum);
    formData.append("start", String(position));
    formData.append("end", String(end - 1));
    formData.append("file_size", String(fileSize));
    formData.append("file", chunkBlob, `${payload.file.name}.part${chunkIndex}`);

    await apiRequest(ENDPOINTS.media.uploadChunk(uploadId), {
      method: "PUT",
      token,
      body: formData,
      headers: {
        "Content-Range": `bytes ${position}-${end - 1}/${fileSize}`,
      },
      signal: options.signal,
    });

    uploadedBytes = end;
    completedChunks += 1;
    const now = Date.now();
    const speed = getUploadSpeed({
      bytesReceived: uploadedBytes,
      lastBytesReceived: lastSpeedBytes,
      now,
      lastTickAt,
    });
    const progressGate = shouldEmitProgress({
      bytesReceived: uploadedBytes,
      lastBytesReceived: lastEmittedBytes,
      lastEmittedAt,
      totalBytes: fileSize,
    });

    if (progressGate.shouldEmit) {
      options.onProgress?.({
        mode: "chunked",
        phase: "uploading",
        uploadId,
        progress: uploadedBytes / fileSize,
        uploadedChunks: completedChunks,
        totalChunks,
        uploadedBytes,
        totalBytes: fileSize,
        uploadSpeedBps: speed,
      });
      lastEmittedAt = progressGate.now;
      lastEmittedBytes = uploadedBytes;
    }

    lastTickAt = now;
    lastSpeedBytes = uploadedBytes;
    chunkIndex += 1;
  }

  const completed = await apiRequest(ENDPOINTS.media.completeUpload(uploadId), {
    method: "POST",
    token,
    body: {
      final_checksum: finalChecksum.digest(),
    },
    signal: options.signal,
  });

  options.onProgress?.({
    mode: "chunked",
    uploadId,
    progress: 1,
    uploadedChunks: totalChunks,
    totalChunks,
    uploadedBytes: fileSize,
    totalBytes: fileSize,
  });

  return getCompletedMedia(completed);
};

export const VideoUploadService = {
  shouldUseChunkedUpload: isLargeVideoUpload,

  async uploadMedia(payload, token, options = {}) {
    const normalizedPayload = await prepareUploadPayload(payload);

    if (isLargeVideoUpload(normalizedPayload)) {
      return uploadChunkedVideo(normalizedPayload, token, options);
    }

    const formData = new FormData();

    if (normalizedPayload.upload_id) {
      formData.append("upload_id", String(normalizedPayload.upload_id));
    }

    appendOptionalUploadFields(formData, normalizedPayload);

    if (typeof normalizedPayload.latitude === "number") {
      formData.append("latitude", String(normalizedPayload.latitude));
    }

    if (typeof normalizedPayload.longitude === "number") {
      formData.append("longitude", String(normalizedPayload.longitude));
    }

    if (typeof normalizedPayload.location_accuracy === "number") {
      formData.append("location_accuracy", String(normalizedPayload.location_accuracy));
    }

    if (normalizedPayload.location_source) {
      formData.append("location_source", normalizedPayload.location_source);
    }

    formData.append("file", {
      uri: normalizedPayload.file.uri,
      name: normalizedPayload.file.name,
      type: normalizedPayload.file.type,
    });

    return apiRequest(ENDPOINTS.media.upload, {
      method: "POST",
      token,
      body: formData,
      signal: options.signal,
    });
  },
};
