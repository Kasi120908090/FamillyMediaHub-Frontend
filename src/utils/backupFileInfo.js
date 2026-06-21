import * as FileSystem from "expo-file-system/legacy";
import { createBackupLogger } from "./backupLogger";

const logger = createBackupLogger("BackupScan");

export const resolveNullableFileSize = async (asset = {}, info = null) => {
  const fromMetadata = asset.fileSize ?? asset.size ?? info?.size ?? info?.fileSize ?? null;

  if (fromMetadata !== null && fromMetadata !== undefined) {
    const numeric = Number(fromMetadata);
    return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
  }

  const uri = info?.localUri || info?.uri || asset.localUri || asset.uri;

  if (!uri) {
    logger.warn("Size unavailable because asset URI is missing", { id: asset.id });
    return null;
  }

  try {
    const file = new FileSystem.File(uri);
    if (typeof file.info === "function") {
      const fileInfo = await file.info();
      const size = fileInfo?.size ?? null;
      return Number(size) > 0 ? Number(size) : null;
    }
  } catch (error) {
    logger.warn("Modern file info unavailable; upload will continue with unknown size", {
      id: asset.id,
      reason: error?.message,
    });
  }

  try {
    const legacyInfo = await FileSystem.getInfoAsync(uri, { size: true });
    const size = legacyInfo?.size ?? null;
    return Number(size) > 0 ? Number(size) : null;
  } catch (error) {
    logger.warn("File size unavailable; backend will determine stream size", {
      id: asset.id,
      reason: error?.message,
    });
    return null;
  }
};

export const formatNullableSize = (size) =>
  size === null || size === undefined ? "unknown" : Number(size);
