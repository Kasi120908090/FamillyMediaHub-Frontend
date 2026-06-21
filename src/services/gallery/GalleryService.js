import { mediaFilterService } from "../media/MediaFilterService";
import { mediaTypeResolver } from "../media/MediaTypeResolver";
import { galleryCacheManager } from "./GalleryCacheManager";

const getItemDate = (item) => {
  const date = new Date(item?.created_at || item?.createdAt || 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
};

export class GalleryService {
  constructor({ filter = mediaFilterService, resolver = mediaTypeResolver, cache = galleryCacheManager } = {}) {
    this.filter = filter;
    this.resolver = resolver;
    this.cache = cache;
  }

  getCategory(item) {
    return this.resolver.toGalleryCategory(item);
  }

  buildGallery(items, { type = "all", searchQuery = "", startDate = null, endDate = null, reversed = false } = {}) {
    const cacheKey = JSON.stringify({
      count: items?.length || 0,
      type,
      searchQuery,
      startDate: startDate?.toISOString?.() || "",
      endDate: endDate?.toISOString?.() || "",
      reversed,
    });
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const query = String(searchQuery || "").toLowerCase();
    const filtered = this.filter
      .filterByType(items, type)
      .filter((item) => {
        const date = getItemDate(item);
        const afterStart = startDate ? date >= startDate : true;
        const beforeEnd = endDate ? date <= endDate : true;
        return afterStart && beforeEnd;
      })
      .filter((item) => {
        if (!query) return true;
        const name = String(item?.original_file_name || item?.stored_file_name || item?.file_path || item?.name || "");
        return name.toLowerCase().includes(query);
      })
      .sort((a, b) => (reversed ? getItemDate(a) - getItemDate(b) : getItemDate(b) - getItemDate(a)));

    return this.cache.set(cacheKey, filtered);
  }
}

export const galleryService = new GalleryService();
