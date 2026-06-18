import { prepareCachedVideoUri, getVideoCacheStats } from "../../utils/videoCache";

export const preloadVideoUri = async (uri, options = {}) => {
  if (!uri) {
    return {
      uri: null,
      loading: false,
      cacheHit: false,
      error: null,
    };
  }

  const metric = await prepareCachedVideoUri(uri, options);
  return {
    uri: metric.uri,
    loading: false,
    metric,
  };
};

export { prepareCachedVideoUri, getVideoCacheStats };
