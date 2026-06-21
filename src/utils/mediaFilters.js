import { isAllowedUploadAsset, normalizeUploadCategory } from "./pickerUtils";

export const filterUploadAssets = (assets = [], category) => {
  const normalized = normalizeUploadCategory(category);
  return assets.filter((asset) => isAllowedUploadAsset(asset, normalized));
};
