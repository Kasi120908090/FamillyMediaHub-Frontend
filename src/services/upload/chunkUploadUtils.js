import * as FileSystem from "expo-file-system/legacy";
import { base64ToBytes } from "../../utils/sha256";

export const ONE_MB = 1024 * 1024;

const bytesToBase64 = (bytes) => {
  if (typeof btoa === "function") {
    let binary = "";

    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index]);
    }

    return btoa(binary);
  }

  throw new Error("Base64 encoding is not available in this runtime.");
};

export const CHUNK_SIZE_SLOW = 1 * ONE_MB;
export const CHUNK_SIZE_NORMAL = 4 * ONE_MB;
export const CHUNK_SIZE_FAST = 8 * ONE_MB;

export const getAdaptiveChunkSize = (speedBps = 0) => {
  const speed = Number(speedBps || 0);

  if (speed > 5 * ONE_MB) {
    return CHUNK_SIZE_FAST;
  }

  if (speed > 500 * 1024) {
    return CHUNK_SIZE_NORMAL;
  }

  return CHUNK_SIZE_SLOW;
};

export const shouldEmitProgress = ({
  bytesReceived,
  lastBytesReceived,
  lastEmittedAt,
  totalBytes,
  minIntervalMs = 500,
  minProgressDelta = 0.005,
}) => {
  const now = Date.now();
  const byteDelta = Math.max(0, Number(bytesReceived || 0) - Number(lastBytesReceived || 0));
  const progressDelta = totalBytes > 0 ? byteDelta / totalBytes : 0;

  return {
    shouldEmit:
      bytesReceived >= totalBytes ||
      now - Number(lastEmittedAt || 0) >= minIntervalMs ||
      progressDelta >= minProgressDelta,
    now,
  };
};

export const getUploadSpeed = ({ bytesReceived, lastBytesReceived, now, lastTickAt }) => {
  const elapsedMs = Math.max(1, Number(now || Date.now()) - Number(lastTickAt || Date.now()));
  const byteDelta = Math.max(0, Number(bytesReceived || 0) - Number(lastBytesReceived || 0));
  return Math.round((byteDelta * 1000) / elapsedMs);
};

const getChunkTempPath = (start, end, mimeType) => {
  const tempDir = `${FileSystem.cacheDirectory || "file://"}upload-chunks/`;
  return `${tempDir}${Date.now()}-${start}-${end}.${mimeType.split("/").pop() || "bin"}`;
};

export const createFileBlob = async (uri, mimeType = "application/octet-stream") => {
  if (typeof Blob === "undefined" || typeof fetch !== "function") {
    throw new Error("Blob uploads are not available in this runtime.");
  }

  if (typeof uri === "string" && uri.startsWith("file://")) {
    const fileInfo = await FileSystem.getInfoAsync(uri, { size: true });
    return {
      uri,
      type: mimeType,
      size: Number(fileInfo.size || 0),
      async arrayBuffer() {
        const base64Chunk = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        return base64ToBytes(base64Chunk).buffer;
      },
    };
  }

  const tempPath = getChunkTempPath(0, 0, mimeType);
  await FileSystem.makeDirectoryAsync(tempPath.substring(0, tempPath.lastIndexOf("/")), { intermediates: true });
  const downloadResult = await FileSystem.downloadAsync(uri, tempPath);
  return {
    uri: downloadResult.uri,
    type: mimeType,
    size: Number(downloadResult?.headers?.["Content-Length"] || downloadResult?.totalBytes || 0),
    async arrayBuffer() {
      const base64 = await FileSystem.readAsStringAsync(downloadResult.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return base64ToBytes(base64).buffer;
    },
  };
};

export const createFileChunk = async (uri, start, end, mimeType = "application/octet-stream") => {
  const rangeStart = Math.max(0, Number(start || 0));
  const rangeEnd = Math.max(rangeStart, Number(end || rangeStart));
  const length = Math.max(1, rangeEnd - rangeStart);

  if (typeof uri === "string" && uri.startsWith("file://")) {
    const base64Chunk = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: rangeStart,
      length,
    });
    const bytes = base64ToBytes(base64Chunk);
    const tempPath = getChunkTempPath(rangeStart, rangeEnd, mimeType);
    await FileSystem.makeDirectoryAsync(tempPath.substring(0, tempPath.lastIndexOf("/")), { intermediates: true });
    await FileSystem.writeAsStringAsync(tempPath, bytesToBase64(bytes), {
      encoding: FileSystem.EncodingType.Base64,
    });

    return {
      uri: tempPath,
      name: `chunk-${rangeStart}-${rangeEnd}`,
      type: mimeType,
      size: bytes.byteLength,
      async arrayBuffer() {
        const writtenBase64 = await FileSystem.readAsStringAsync(tempPath, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const writtenBytes = base64ToBytes(writtenBase64);
        return writtenBytes.buffer.slice(
          writtenBytes.byteOffset,
          writtenBytes.byteOffset + writtenBytes.byteLength
        );
      },
    };
  }

  const tempPath = getChunkTempPath(rangeStart, rangeEnd, mimeType);
  await FileSystem.makeDirectoryAsync(tempPath.substring(0, tempPath.lastIndexOf("/")), { intermediates: true });
  const downloadResult = await FileSystem.downloadAsync(uri, tempPath, {
    headers: {
      Range: `bytes=${rangeStart}-${rangeEnd - 1}`,
    },
  });

  const fileInfo = await FileSystem.getInfoAsync(downloadResult.uri, { size: true });
  return {
    uri: downloadResult.uri,
    name: `chunk-${rangeStart}-${rangeEnd}`,
    type: mimeType,
    size: Number(fileInfo.size || 0),
    async arrayBuffer() {
      const base64Chunk = await FileSystem.readAsStringAsync(downloadResult.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return base64ToBytes(base64Chunk).buffer;
    },
  };
};

export const sliceBlob = (blob, start, end, mimeType = "application/octet-stream") =>
  blob.slice(start, end, mimeType);
