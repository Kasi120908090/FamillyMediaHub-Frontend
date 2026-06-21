export const SUPPORTED_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif", "gif"]);
export const SUPPORTED_VIDEO_EXTENSIONS = new Set(["mp4", "mov", "m4v", "mkv", "avi", "webm", "3gp"]);
export const SUPPORTED_FILE_EXTENSIONS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "zip"]);

export const BLOCKED_FILE_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "d.ts",
  "mts",
  "svg",
  "json",
  "xml",
  "gradle",
  "lock",
  "properties",
]);

export const BLOCKED_PATH_PARTS = [
  "/android/data/",
  "/android/obb/",
  "/node_modules/",
  "/build/",
  "/dist/",
  "/.expo/",
  "/.cache/",
];

export const TEST_FILE_PATTERN = /(^|[._-])(test|spec)\.[a-z0-9.]+$/i;
