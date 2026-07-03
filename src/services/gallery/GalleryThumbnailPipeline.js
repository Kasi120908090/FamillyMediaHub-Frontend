import { Image } from "expo-image";
import { getImageThumbnailSource } from "../../utils/media";
import { getOrCreateVideoThumbnailUri } from "../../utils/videoThumbnails";

const isVideoItem = (item) => {
  const category = String(item?.category || item?.type || "").toLowerCase();
  const contentType = String(item?.content_type || item?.file_type || "").toLowerCase();
  const name = String(item?.original_file_name || item?.stored_file_name || item?.file_path || "").toLowerCase();

  return (
    category === "video" ||
    category === "videos" ||
    contentType.startsWith("video/") ||
    /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i.test(name)
  );
};

export const GalleryThumbnailPipeline = {
  async prefetchThumbnails(items, categories = [], options = {}) {
    if (!Array.isArray(items) || items.length === 0) {
      return Promise.resolve([]);
    }

    const token = options?.token;
    const allowRemoteDownload = Boolean(options?.allowRemoteDownload);
    const prefetchItems = items.slice(0, 30);

    const jobs = prefetchItems.flatMap((item) => {
      const results = [];

      if (categories.includes("image")) {
        const imageSource = getImageThumbnailSource(item, token);
        if (imageSource?.uri) {
          results.push(
            Image.prefetch(imageSource.uri).catch(() => null)
          );
        }
      }

      if (categories.includes("video") && isVideoItem(item)) {
        results.push(
          getOrCreateVideoThumbnailUri(item, null, {
            token,
            allowRemoteDownload,
          }).catch(() => null)
        );
      }

      return results;
    });

    return Promise.allSettled(jobs);
  },
};
