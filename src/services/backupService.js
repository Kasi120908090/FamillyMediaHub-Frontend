import * as FileSystem from "expo-file-system/legacy";
import { ENDPOINTS } from "../config/endpoints";
import { apiRequest } from "./api";
import { ChunkUploader, DEFAULT_CHUNK_SIZE } from "./backup/ChunkUploader";
import { BACKUP_QUEUE_STATUS, backupQueueMetaStore, backupQueueStore } from "./backupQueueStore";
import { mediaFilterService } from "./media/MediaFilterService";

const STOPPED_REASON = "auto sync is disabled";

const getUploadId = (response) =>
  response?.upload_id || response?.uploadId || response?.id || null;

const getBytesReceived = (response) =>
  Number(
    response?.bytes_received ||
      response?.bytesReceived ||
      response?.uploaded_bytes ||
      response?.uploadedBytes ||
      0
  );

const shouldContinueSync = async (options = {}) => {
  if (options.signal?.aborted) {
    return false;
  }

  if (typeof options.shouldContinue === "function") {
    return Boolean(await options.shouldContinue());
  }

  return true;
};

const throwIfStopped = async (options = {}) => {
  if (!(await shouldContinueSync(options))) {
    const error = new Error(STOPPED_REASON);
    error.name = "SyncStoppedError";
    throw error;
  }
};

const normalizeBackupItem = (item = {}) => {
  const id = item.id || item.backup_id || item.upload_id || item.file_id || item.uuid;
  const fileName =
    item.file_name || item.filename || item.name || item.original_file_name || item.original_name || "Backup file";
  const contentType = item.content_type || item.mime_type || item.mimeType || "application/octet-stream";
  const status = item.status || item.state || item.upload_status || "UNKNOWN";
  const isComplete = String(status).toUpperCase() === "COMPLETE";
  const backupFilePath = isComplete && id ? ENDPOINTS.backup.file(id) : null;

  return {
    ...item,
    id,
    file_name: fileName,
    file_size: Number(item.file_size || item.size || item.bytes || item.fileSize || 0),
    duration: Number(item.duration || 0),
    content_type: contentType,
    status,
    completed_at:
      item.completed_at || item.uploaded_at || item.created_at || item.timestamp || item.createdAt || "",
    file_path:
      backupFilePath ||
      item.file_path ||
      item.path ||
      item.uri ||
      item.url ||
      item.download_url ||
      item.fileUri ||
      item.stored_file_name,
    uri:
      backupFilePath ||
      item.uri ||
      item.url ||
      item.local_uri ||
      item.file_path ||
      item.path ||
      item.stored_file_name,
    backup_file_path: backupFilePath,
    requires_auth: Boolean(backupFilePath),
    stored_file_name: item.stored_file_name || item.file_name || item.filename,
    kind:
      contentType?.startsWith("video/") || /\.(mp4|mov|mkv|avi)$/i.test(fileName)
        ? "video"
        : contentType?.startsWith("image/") || /\.(jpg|jpeg|png|heic|webp)$/i.test(fileName)
          ? "photo"
          : "file",
    is_processing: String(status).toUpperCase() !== "COMPLETE" && String(status).toUpperCase() !== "SUCCESS",
  };
};

const getBackupItems = (response) => {
  const items = Array.isArray(response) ? response : response?.items || response?.backups || response?.data || [];
  return Array.isArray(items) ? items.map(normalizeBackupItem) : [];
};

const createBackupInitBody = (item, sha256Hash) => ({
  filename: item.file_name,
  file_size: item.file_size ?? null,
  sha256_hash: sha256Hash || undefined,
  device_id: Number(item.device_id || 0),
  mime_type: item.content_type || "application/octet-stream",
  duration: item.duration || 0,
  original_path: item.local_uri || item.file_name,
  child_id: item.child_id || undefined,
});

const initBackupUpload = async (item, sha256Hash, token) => {
  const body = createBackupInitBody(item, sha256Hash);

  if (!body.device_id) {
    throw new Error("Backup requires a linked device. Choose a device before starting backup.");
  }

  return apiRequest(ENDPOINTS.backup.init, {
    method: "POST",
    token,
    body,
  });
};

const sanitizeFileName = (value) =>
  String(value || "backup-file").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "backup-file";

const isBackupReadableCacheUri = (uri) =>
  Boolean(FileSystem.cacheDirectory && String(uri || "").startsWith(`${FileSystem.cacheDirectory}backup-readable-`));

const getLocalFileSize = async (uri) => {
  if (!uri) {
    return 0;
  }

  try {
    const info = await FileSystem.getInfoAsync(uri, { size: true });
    return Number(info?.size || 0) || null;
  } catch (error) {
    return null;
  }
};

const canReadBackupUri = async (uri) => {
  if (!uri) {
    return false;
  }

  try {
    const info = await FileSystem.getInfoAsync(uri, { size: true });
    return info?.exists !== false;
  } catch (error) {
    return false;
  }
};

const createReadableBackupUri = async (item) => {
  if (!FileSystem.cacheDirectory || !item?.local_uri) {
    return null;
  }

  const cacheUri = `${FileSystem.cacheDirectory}backup-readable-${item.id}-${sanitizeFileName(item.file_name)}`;

  try {
    await FileSystem.deleteAsync(cacheUri, { idempotent: true });
    await FileSystem.copyAsync({ from: item.local_uri, to: cacheUri });
    const copiedSize = await getLocalFileSize(cacheUri);

    if (copiedSize > 0) {
      return { uri: cacheUri, size: copiedSize };
    }

    await FileSystem.deleteAsync(cacheUri, { idempotent: true });
  } catch (error) {
    await FileSystem.deleteAsync(cacheUri, { idempotent: true }).catch(() => {});
  }

  return null;
};

const resolveBackupItemFile = async (item) => {
  let fileSize = item.file_size ?? null;
  const localSize = await getLocalFileSize(item.local_uri);
  const readable = (await canReadBackupUri(item.local_uri));

  if (readable) {
    return localSize && fileSize !== localSize ? backupQueueStore.update(item.id, { file_size: localSize }) : item;
  }

  const readableFile = await createReadableBackupUri(item);

  if (readableFile?.uri && readableFile.size > 0) {
    return backupQueueStore.update(item.id, {
      local_uri: readableFile.uri,
      file_size: readableFile.size,
    });
  }

  console.warn("[UploadWorker] File is not directly readable; keeping item queued with unknown size", {
    id: item.id,
    name: item.file_name,
    size: fileSize ?? "unknown",
  });
  return item;
};

const cleanupReadableBackupFile = async (item) => {
  if (isBackupReadableCacheUri(item?.local_uri)) {
    await FileSystem.deleteAsync(item.local_uri, { idempotent: true }).catch(() => {});
  }
};


const computeFileHash = async (item, onProgress, options = {}) => {
  if (item.sha256_hash) {
    return item.sha256_hash;
  }

  const fileSize = Number(item.file_size || 0);

  if (!fileSize) {
    console.warn("[UploadWorker] Skipping pre-upload hash because file size is unknown", {
      id: item.id,
      name: item.file_name,
    });
    return "";
  }

  console.warn("[UploadWorker] Skipping client-side SHA-256 hash to avoid Base64 memory pressure during large uploads", {
    id: item.id,
    name: item.file_name,
    size: fileSize,
  });
  onProgress?.({ phase: "preparing", bytesReceived: 0, totalBytes: fileSize });
  return "";
};

const getQueueItemKind = (item = {}) => {
  const contentType = String(item.content_type || "").toLowerCase();
  const fileName = String(item.file_name || item.local_uri || "").toLowerCase();

  if (contentType.startsWith("video/") || /\.(mp4|mov|mkv|avi|webm)$/.test(fileName)) {
    return "video";
  }

  if (contentType.startsWith("image/") || /\.(jpg|jpeg|png|heic|heif|webp|gif)$/.test(fileName)) {
    return "photo";
  }

  return "file";
};

const filterQueueItemsByMediaTypes = (items, mediaTypes) => {
  if (!Array.isArray(mediaTypes) || mediaTypes.length < 1) {
    return items;
  }

  const allowedTypes = new Set(mediaTypes);
  return items.filter((item) => allowedTypes.has(getQueueItemKind(item)));
};

const uploadUnknownSizeFile = async ({ uploadId, item, token, signal, onProgress }) => {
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
  });

  return bytesReceived;
};

const runWithConcurrency = async (items, limit, worker) => {
  const results = [];
  let cursor = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const currentIndex = cursor;
      cursor += 1;
      results[currentIndex] = await worker(items[currentIndex]);
    }
  });

  await Promise.all(runners);
  return results.filter(Boolean);
};

export const backupService = {
  checkHealth: async (token, options = {}) => {
    const response = await apiRequest(ENDPOINTS.backup.health, { token, ...options });
    await backupQueueMetaStore.merge({
      last_health_ok_at: new Date().toISOString(),
      last_health_error: "",
    });
    return response;
  },

  listBackups: async (token) => getBackupItems(await apiRequest(ENDPOINTS.backup.list, { token })),

  getFileStatus: async (sha256Hash, token, deviceId) =>
    apiRequest(ENDPOINTS.backup.fileStatus(sha256Hash, deviceId), { token }),

  enqueueAssets: async (assets, defaults = {}) => {
    await backupQueueStore.init();
    await backupQueueStore.clearInvalidZeroByte();
    const queuedItems = [];

    for (const asset of mediaFilterService.filterSupported(assets)) {
      const item = backupQueueStore.createItem(asset, defaults);
      queuedItems.push(await backupQueueStore.upsert(item));
    }

    await backupQueueMetaStore.merge({
      last_enqueue_at: new Date().toISOString(),
      last_enqueue_count: queuedItems.length,
    });

    return queuedItems;
  },

  syncQueueItem: async (item, token, options = {}) => {
    await throwIfStopped(options);
    await backupService.checkHealth(token);
    await throwIfStopped(options);

    let current = item;
    const emitProgress = (progress) => options.onProgress?.({ item: current, ...progress });

    try {
      current = await resolveBackupItemFile(current);

      current = await backupQueueStore.update(current.id, {
        status: BACKUP_QUEUE_STATUS.UPLOADING,
        error: "",
      });

      await throwIfStopped(options);

      const sha256Hash = await computeFileHash(current, emitProgress, options);
      current = await backupQueueStore.update(current.id, { sha256_hash: sha256Hash });

      await throwIfStopped(options);

      if (sha256Hash) {
        try {
          const existing = await backupService.getFileStatus(sha256Hash, token, current.device_id);
          const existingComplete =
            existing?.status === "COMPLETE" ||
            existing?.complete === true ||
            existing?.exists === true;

          if (existingComplete) {
            return backupQueueStore.update(current.id, {
              status: BACKUP_QUEUE_STATUS.COMPLETE,
              bytes_received: current.file_size,
              completed_at: new Date().toISOString(),
            });
          }
        } catch (error) {
          // A miss here just means the backend does not already have the file.
        }
      }

      await throwIfStopped(options);

      let uploadId = current.upload_id;
      let bytesReceived = Number(current.bytes_received || 0);

      if (!uploadId) {
        const initResponse = await initBackupUpload(current, sha256Hash, token);

        uploadId = getUploadId(initResponse);
        bytesReceived = getBytesReceived(initResponse);

        if (!uploadId) {
          throw new Error("The backup server did not return an upload id.");
        }

        current = await backupQueueStore.update(current.id, {
          upload_id: uploadId,
          bytes_received: bytesReceived,
        });
      } else {
        const statusResponse = await apiRequest(ENDPOINTS.backup.status(uploadId), { token });
        bytesReceived = getBytesReceived(statusResponse);
        current = await backupQueueStore.update(current.id, { bytes_received: bytesReceived });
      }

      const fileSize = Number(current.file_size || 0);

      if (!fileSize) {
        bytesReceived = await uploadUnknownSizeFile({
          uploadId,
          item: current,
          token,
          signal: options.signal,
          onProgress: emitProgress,
        });
        current = await backupQueueStore.update(current.id, { bytes_received: bytesReceived });
      }

      if (fileSize > 0 && bytesReceived < fileSize) {
        const uploader = new ChunkUploader({ chunkSize: DEFAULT_CHUNK_SIZE });
        const uploadResult = await uploader.uploadKnownSize({
          item: current,
          uploadId,
          token,
          startAt: bytesReceived,
          signal: options.signal,
          onProgress: emitProgress,
        });
        bytesReceived = uploadResult.bytesReceived;
        current = await backupQueueStore.update(current.id, { bytes_received: bytesReceived });
      }

      await throwIfStopped(options);

      const completeResponse = await apiRequest(ENDPOINTS.backup.complete(uploadId), {
        method: "POST",
        token,
      });
      const completeStatus = completeResponse?.status || completeResponse?.state || "COMPLETE";

      if (String(completeStatus).toUpperCase() !== "COMPLETE") {
        throw new Error("The backup server did not confirm completion.");
      }

      const completedItem = await backupQueueStore.update(current.id, {
        status: BACKUP_QUEUE_STATUS.COMPLETE,
        bytes_received: fileSize || bytesReceived,
        error: "",
        completed_at: new Date().toISOString(),
      });
      await cleanupReadableBackupFile(current);
      return completedItem;
    } catch (error) {
      if (error?.name === "AbortError" || error?.name === "SyncStoppedError" || error?.message === STOPPED_REASON) {
        await backupQueueStore.update(current.id, {
          status: BACKUP_QUEUE_STATUS.PENDING,
          error: "",
        });
        throw error;
      }

      await backupQueueStore.update(current.id, {
        status: BACKUP_QUEUE_STATUS.FAILED,
        error: error.message,
        attempts: Number(current.attempts || 0) + 1,
        next_retry_at: new Date(Date.now() + Math.min(5 * 60 * 1000, 2000 * 2 ** Number(current.attempts || 0))).toISOString(),
      });
      throw error;
    }
  },

  resumeQueue: async (token, options = {}) => {
    await backupQueueStore.init();
    const activeItems = filterQueueItemsByMediaTypes(
      Array.isArray(options.items) && options.items.length
        ? options.items
        : await backupQueueStore.getActive(),
      options.mediaTypes
    );
    const completed = [];

    let hasFailures = false;

    const concurrency = Math.max(1, Math.min(5, Number(options.concurrency || 3)));

    await runWithConcurrency(activeItems, concurrency, async (item) => {
      if (!(await shouldContinueSync(options))) {
        return null;
      }

      try {
        const latest = await backupQueueStore.getById(item.id);
        if (!latest || latest.status === BACKUP_QUEUE_STATUS.COMPLETE) {
          return null;
        }

        const result = await backupService.syncQueueItem(latest, token, options);
        completed.push(result);
        return result;
      } catch (error) {
        if (error?.name === "SyncStoppedError" || error?.message === STOPPED_REASON) {
          return null;
        }

        console.error(`[UploadWorker] Failed to sync item ${item.id}:`, error?.message);
        hasFailures = true;
        return null;
      }
    });

    await backupQueueMetaStore.merge({
      last_resume_at: new Date().toISOString(),
      last_resume_count: completed.length,
      last_resume_stopped: !(await shouldContinueSync(options)),
      last_resume_had_failures: hasFailures,
    });

    return completed;
  },

  getQueueSnapshot: async () => {
    await backupQueueStore.init();
    await backupQueueStore.clearInvalidZeroByte();
    const [items, meta] = await Promise.all([
      backupQueueStore.getAll(),
      backupQueueMetaStore.get(),
    ]);

    return {
      items,
      meta,
      storageType: backupQueueStore.storageType,
    };
  },
};
