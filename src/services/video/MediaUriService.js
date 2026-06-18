import { resolveMediaUri } from "../api";
import { getMediaSource, getMediaUri, getVideoSource } from "../../utils/media";

export const resolveVideoUri = (uri) => resolveMediaUri(uri);

export const getMediaUriForItem = (item) => getMediaUri(item);

export const getVideoSourceForItem = (item, token, uriOverride) =>
  getMediaSource(item, token, uriOverride);

export const getVideoSourceObject = (source) => getVideoSource(source);

export const isRemoteMediaUri = (uri) =>
  typeof uri === "string" && /^(https?:)?\/\//i.test(uri);
