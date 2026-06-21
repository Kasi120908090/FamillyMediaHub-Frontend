import { getOrCreateVideoThumbnailUri } from "../../utils/videoThumbnails";

const thumbnailCache = new Map();

export class ThumbnailService {
  async getVideoThumbnail(item, uri) {
    const key = String(item?.id || uri || item?.file_path || "");
    if (thumbnailCache.has(key)) {
      return thumbnailCache.get(key);
    }

    const thumbnail = await getOrCreateVideoThumbnailUri(item, uri);
    thumbnailCache.set(key, thumbnail);
    return thumbnail;
  }

  clear() {
    thumbnailCache.clear();
  }
}

export const thumbnailService = new ThumbnailService();
