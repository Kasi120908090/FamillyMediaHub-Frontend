import React from "react";
import { Image } from "expo-image";
import useCachedMediaUri from "../../hooks/useCachedMediaUri";

export default function CachedImage({ source, placeholder, transition = 200, contentFit = "cover", ...props }) {
  const sourceUri = typeof source === "string" ? source : source?.uri;
  const headers = typeof source === "object" ? source?.headers : undefined;
  const cachedUri = useCachedMediaUri(sourceUri, headers);
  const hasLocalCache = Boolean(cachedUri);
  
  const nextSource =
    source && typeof source === "object"
      ? { ...source, uri: cachedUri || sourceUri }
      : { uri: cachedUri || sourceUri };

  return (
    <Image
      {...props}
      source={nextSource}
      placeholder={placeholder}
      transition={hasLocalCache ? 0 : transition}
      contentFit={props.resizeMode === "contain" ? "contain" : contentFit}
      cachePolicy="memory-disk"
    />
  );
}
