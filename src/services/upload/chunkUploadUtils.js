export const ONE_MB = 1024 * 1024;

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

export const createFileBlob = async (uri) => {
  if (typeof fetch !== "function" || typeof Blob === "undefined") {
    throw new Error("Blob uploads are not available in this runtime.");
  }

  const response = await fetch(uri);
  return response.blob();
};

export const sliceBlob = (blob, start, end, mimeType = "application/octet-stream") =>
  blob.slice(start, end, mimeType);
