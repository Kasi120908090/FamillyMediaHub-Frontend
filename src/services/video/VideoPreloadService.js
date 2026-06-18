import { preloadVideoUri } from "./VideoCacheService";

export const preloadVideoSource = async (source, options = {}) => {
  const uri = typeof source === "string" ? source : source?.uri;
  return preloadVideoUri(uri, options);
};

export const preloadVideoThumbnail = async (item, explicitVideoUri) => {
  const { default: ThumbnailService } = await import("./ThumbnailService");
  return ThumbnailService.fetchVideoThumbnailUri(item, explicitVideoUri);
};
