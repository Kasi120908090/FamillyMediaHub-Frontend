const DEFAULT_TTL_MS = 60 * 1000;

export class GalleryCacheManager {
  constructor({ ttlMs = DEFAULT_TTL_MS } = {}) {
    this.ttlMs = ttlMs;
    this.cache = new Map();
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry || Date.now() - entry.createdAt > this.ttlMs) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key, value) {
    this.cache.set(key, { value, createdAt: Date.now() });
    return value;
  }

  clear() {
    this.cache.clear();
  }
}

export const galleryCacheManager = new GalleryCacheManager();
