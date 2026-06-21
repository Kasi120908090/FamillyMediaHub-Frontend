import {
  allowedFileExtensions,
  allowedImageExtensions,
  allowedVideoExtensions,
  getUploadFileExtension,
  isAllowedUploadAsset,
  normalizeUploadCategory,
  UPLOAD_CATEGORIES,
} from "./pickerUtils";

export const getAllowedExtensionsForCategory = (category) => {
  const normalized = normalizeUploadCategory(category);

  if (normalized === UPLOAD_CATEGORIES.IMAGES) return allowedImageExtensions;
  if (normalized === UPLOAD_CATEGORIES.VIDEOS) return allowedVideoExtensions;
  return allowedFileExtensions;
};

export const validateUploadAsset = (asset, category) => {
  const normalized = normalizeUploadCategory(category);
  const extension = getUploadFileExtension(asset?.name || asset?.fileName || asset?.uri);

  return {
    valid: isAllowedUploadAsset(asset, normalized),
    category: normalized,
    extension,
    allowedExtensions: getAllowedExtensionsForCategory(normalized),
  };
};
