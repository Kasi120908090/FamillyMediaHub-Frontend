import { mediaTypeResolver } from "./MediaTypeResolver";

export class MediaFilterService {
  constructor({ resolver = mediaTypeResolver } = {}) {
    this.resolver = resolver;
  }

  isSupported(item) {
    return Boolean(this.resolver.resolve(item));
  }

  filterSupported(items) {
    if (!Array.isArray(items)) {
      return [];
    }

    return items.filter((item) => this.isSupported(item));
  }

  filterByType(items, type) {
    const supported = this.filterSupported(items);
    if (!type || type === "all") {
      return supported;
    }

    const normalizedType = type === "photo" ? "image" : type === "videos" ? "video" : type === "images" ? "image" : type === "files" ? "file" : type;
    return supported.filter((item) => this.resolver.resolve(item) === normalizedType);
  }
}

export const mediaFilterService = new MediaFilterService();
