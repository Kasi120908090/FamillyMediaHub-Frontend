import * as MediaLibrary from "expo-media-library";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ensureMediaLibraryPermissions } from "../../utils/permissionHelper";
import { resolveNullableFileSize } from "../../utils/backupFileInfo";
import { mediaFilterService } from "../media/MediaFilterService";
import { mediaTypeResolver } from "../media/MediaTypeResolver";
import { createBackupLogger } from "../../utils/backupLogger";

const SCANNER_CURSOR_KEY = "@family-media-hub/backup-scanner-cursors";
const DEFAULT_PAGE_SIZE = 50;
const logger = createBackupLogger("BackupScan");

const mediaLibraryType = (type) => {
  if (type === "photo") return MediaLibrary.MediaType?.photo;
  if (type === "video") return MediaLibrary.MediaType?.video;
  return null;
};

const normalizeKind = (type) => (type === "photo" || type === "image" ? "photo" : type);

export class BackupScanner {
  constructor({
    pageSize = DEFAULT_PAGE_SIZE,
    filter = mediaFilterService,
    resolver = mediaTypeResolver,
  } = {}) {
    this.pageSize = Math.max(20, Math.min(50, Number(pageSize || DEFAULT_PAGE_SIZE)));
    this.filter = filter;
    this.resolver = resolver;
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
          const info = await MediaLibrary.getAssetInfoAsync?.(asset).catch(() => asset);
          const uri = info?.localUri || info?.uri || asset.uri;
          const candidate = {
            ...asset,
            ...info,
            uri,
            name: info?.filename || asset.filename || `media-${asset.id}`,
            mediaType: type,
            kind: type,
          };

          if (!this.filter.isSupported(candidate)) {
            continue;
          }

          const size = await resolveNullableFileSize(candidate, info);
          batch.push({
            id: asset.id,
            uri,
            name: candidate.name,
            size,
            fileSize: size,
            mimeType: candidate.mimeType || (type === "video" ? "video/mp4" : "image/jpeg"),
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
