import { getOrCreateVideoThumbnailUri } from "../../utils/videoThumbnails";

export const fetchVideoThumbnailUri = async (item, explicitVideoUri) => {
  return getOrCreateVideoThumbnailUri(item, explicitVideoUri);
};

export const getRemoteOrCachedVideoThumbnailUri = async (item, explicitVideoUri) =>
  fetchVideoThumbnailUri(item, explicitVideoUri);
