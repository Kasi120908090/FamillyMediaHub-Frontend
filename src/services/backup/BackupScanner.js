import * as MediaLibrary from "expo-media-library";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ensureMediaLibraryPermissions } from "../../utils/permissionHelper";
import { mediaFilterService } from "../media/MediaFilterService";
import { createBackupLogger } from "../../utils/backupLogger";

const SCANNER_CURSOR_KEY = "@family-media-hub/backup-scanner-cursors";
const DEFAULT_PAGE_SIZE = 250;
const logger = createBackupLogger("BackupScan");
const MIME_BY_EXTENSION = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  mov: "video/quicktime",
  qt: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  "3gp": "video/3gpp",
};

const mediaLibraryType = (type) => {
  if (type === "photo") return MediaLibrary.MediaType?.photo;
  if (type === "video") return MediaLibrary.MediaType?.video;
  return null;
};

const normalizeKind = (type) => (type === "photo" || type === "image" ? "photo" : type);
const inferMimeType = (name = "", type) => {
  const extension = String(name).split("?")[0].split(".").pop()?.toLowerCase();
  return MIME_BY_EXTENSION[extension] || (type === "video" ? "video/mp4" : "image/jpeg");
};

export class BackupScanner {
  constructor({
    pageSize = DEFAULT_PAGE_SIZE,
    filter = mediaFilterService,
  } = {}) {
    this.pageSize = Math.max(50, Math.min(500, Number(pageSize || DEFAULT_PAGE_SIZE)));
    this.filter = filter;
    this.cancelled = false;
  }

  cancel() {
    this.cancelled = true;
  }

  async getCursors() {
    const raw = await AsyncStorage.getItem(SCANNER_CURSOR_KEY);
    return raw ? JSON.parse(raw) : {};
  }

  async saveCursors(cursors) {
    await AsyncStorage.setItem(SCANNER_CURSOR_KEY, JSON.stringify(cursors || {}));
  }

  async scan({ mediaTypes = ["photo", "video"], limit = 10000, since = null, onBatch } = {}) {
    this.cancelled = false;
    const permission = await ensureMediaLibraryPermissions();
    if (!permission.granted && permission.accessPrivileges !== "limited") {
      logger.warn("Media permission unavailable", { status: permission.status });
      return { assets: [], discoveredCount: 0, skippedReason: "media permission unavailable" };
    }

    const cursors = await this.getCursors();
    const selectedTypes = mediaTypes.map(normalizeKind).filter((type) => type === "photo" || type === "video");
    const assets = [];
    let discoveredCount = 0;

    for (const type of selectedTypes) {
      let after = cursors[type] || null;
      let hasNextPage = true;

      while (!this.cancelled && hasNextPage && assets.length < limit) {
        const response = await MediaLibrary.getAssetsAsync({
          first: Math.min(this.pageSize, limit - assets.length),
          after,
          mediaType: [mediaLibraryType(type)],
          sortBy: MediaLibrary.SortBy?.modificationTime ? [MediaLibrary.SortBy.modificationTime] : undefined,
        });

        const pageAssets = Array.isArray(response?.assets) ? response.assets : [];
        const batch = [];

        for (const asset of pageAssets) {
          if (this.cancelled) break;
          if (since && asset.modificationTime && asset.modificationTime < new Date(since).getTime()) {
            hasNextPage = false;
            break;
          }

          discoveredCount += 1;
          const uri = asset.uri;
          const name = asset.filename || `media-${asset.id}`;
          const candidate = {
            ...asset,
            uri,
            name,
            mediaType: type,
            kind: type,
          };

          if (!this.filter.isSupported(candidate)) {
            continue;
          }

          batch.push({
            id: asset.id,
            uri,
            name,
            size: null,
            fileSize: null,
            mimeType: asset.mimeType || inferMimeType(name, type),
            duration: asset.duration || 0,
            mediaType: type,
            kind: type,
          });
        }

        if (batch.length) {
          assets.push(...batch);
          onBatch?.(batch, { type, discoveredCount, totalAccepted: assets.length });
        }

        after = response?.endCursor || null;
        hasNextPage = Boolean(response?.hasNextPage && after);
        cursors[type] = after;
        await this.saveCursors(cursors);
      }
    }

    logger.info(this.cancelled ? "Scan cancelled" : "Scan completed", {
      accepted: assets.length,
      discovered: discoveredCount,
    });

    return { assets, discoveredCount, cancelled: this.cancelled };
  }
}
