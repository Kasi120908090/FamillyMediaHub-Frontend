import { ENDPOINTS } from "../../config/endpoints";
import { apiRequest } from "../api";
import { createBackupLogger } from "../../utils/backupLogger";
import {
  CHUNK_SIZE_NORMAL,
  createFileBlob,
  getAdaptiveChunkSize,
  getUploadSpeed,
  shouldEmitProgress,
  sliceBlob,
} from "../upload/chunkUploadUtils";

const logger = createBackupLogger("ChunkUploader");

export const DEFAULT_CHUNK_SIZE = CHUNK_SIZE_NORMAL;

const getBytesReceived = (response) =>
  Number(response?.bytes_received || response?.bytesReceived || response?.uploaded_bytes || response?.uploadedBytes || 0);

export class ChunkUploader {
  constructor({ chunkSize = DEFAULT_CHUNK_SIZE } = {}) {
    this.chunkSize = chunkSize;
  }

  async uploadKnownSize({ item, uploadId, token, startAt = 0, signal, onProgress }) {
    const fileSize = Number(item.file_size || 0);
    let bytesReceived = Number(startAt || item.bytes_received || 0);
    let chunkSize = this.chunkSize;
    let lastTickAt = Date.now();
    let lastBytes = bytesReceived;
    let lastEmittedAt = 0;
    let lastEmittedBytes = bytesReceived;
    const fileBlob = await createFileBlob(item.local_uri);

    while (bytesReceived < fileSize) {
      if (signal?.aborted) {
        const error = new Error("Upload canceled");
        error.name = "AbortError";
        throw error;
      }

      const length = Math.min(chunkSize, fileSize - bytesReceived);
      const start = bytesReceived;
      const end = start + length - 1;
      const chunkBlob = sliceBlob(fileBlob, start, start + length, item.content_type || "application/octet-stream");

      const response = await apiRequest(ENDPOINTS.backup.upload(uploadId), {
        method: "PUT",
        token,
        rawBody: chunkBlob,
        headers: {
          "Content-Type": item.content_type || "application/octet-stream",
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        },
        signal,
      });

      bytesReceived = getBytesReceived(response) || start + length;
      const now = Date.now();
      const speed = getUploadSpeed({
        bytesReceived,
        lastBytesReceived: lastBytes,
        now,
        lastTickAt,
      });
      const progressGate = shouldEmitProgress({
        bytesReceived,
        lastBytesReceived: lastEmittedBytes,
        lastEmittedAt,
        totalBytes: fileSize,
      });

      lastTickAt = now;
      lastBytes = bytesReceived;
      chunkSize = getAdaptiveChunkSize(speed);

      if (progressGate.shouldEmit) {
        lastEmittedAt = progressGate.now;
        lastEmittedBytes = bytesReceived;
        onProgress?.({
          phase: "uploading",
          bytesReceived,
          totalBytes: fileSize,
          progress: fileSize ? bytesReceived / fileSize : 0,
          uploadSpeedBps: speed,
          chunkSize,
        });
      }
    }

    return { bytesReceived };
  }

  async uploadUnknownSize({ item, uploadId, token, signal, onProgress }) {
    logger.warn("Uploading with unknown size; backend will determine stream length", {
      id: item.id,
      name: item.file_name,
    });

    const formData = new FormData();
    formData.append("file", {
      uri: item.local_uri,
      name: item.file_name,
      type: item.content_type || "application/octet-stream",
    });
    formData.append("file_size_unknown", "true");

    const response = await apiRequest(ENDPOINTS.backup.upload(uploadId), {
      method: "PUT",
      token,
      body: formData,
      signal,
    });

    const bytesReceived = getBytesReceived(response);
    onProgress?.({
      phase: "uploading",
      bytesReceived,
      totalBytes: null,
      progress: null,
      uploadSpeedBps: 0,
    });

    return { bytesReceived };
  }
}
