import {
  BLOCKED_FILE_EXTENSIONS,
  BLOCKED_PATH_PARTS,
  SUPPORTED_FILE_EXTENSIONS,
  SUPPORTED_IMAGE_EXTENSIONS,
  SUPPORTED_VIDEO_EXTENSIONS,
  TEST_FILE_PATTERN,
} from "../../utils/mediaConstants";

const firstValue = (...values) => values.find((value) => value !== undefined && value !== null && value !== "");

export class MediaTypeResolver {
  getFileName(item = {}) {
    return String(
      firstValue(
        item.name,
        item.fileName,
        item.filename,
        item.original_file_name,
        item.original_name,
        item.stored_file_name,
        item.file_path,
        item.path,
        item.uri,
        item.local_uri,
        item.localUri
      ) || ""
    );
  }

  getExtension(value) {
    const clean = String(value || "").split("?")[0].split("#")[0].toLowerCase();
    const declarationMatch = clean.match(/\.d\.ts$/);
    if (declarationMatch) return "d.ts";
    const match = clean.match(/\.([^.\/\\]+)$/);
    return match ? match[1] : "";
  }

  getContentType(item = {}) {
    return String(item.content_type || item.mime_type || item.mimeType || item.type || "").toLowerCase();
  }

  isBlockedPath(item = {}) {
    const path = `/${this.getFileName(item).replace(/\\/g, "/").toLowerCase()}`;
    return BLOCKED_PATH_PARTS.some((part) => path.includes(part));
  }

  isBlockedFile(item = {}) {
    const fileName = this.getFileName(item);
    const extension = this.getExtension(fileName);
    return (
      !fileName ||
      this.isBlockedPath(item) ||
      BLOCKED_FILE_EXTENSIONS.has(extension) ||
      TEST_FILE_PATTERN.test(fileName)
    );
  }

  resolve(item = {}) {
    if (!item || this.isBlockedFile(item)) {
      return null;
    }

    const category = String(item.category || item.mediaType || item.kind || "").toLowerCase();
    const contentType = this.getContentType(item);
    const extension = this.getExtension(this.getFileName(item));

    if (
      SUPPORTED_IMAGE_EXTENSIONS.has(extension) ||
      (contentType.startsWith("image/") && extension && SUPPORTED_IMAGE_EXTENSIONS.has(extension)) ||
      (category === "image" || category === "images" || category === "photo")
    ) {
      return SUPPORTED_IMAGE_EXTENSIONS.has(extension) || !extension ? "image" : null;
    }

    if (
      SUPPORTED_VIDEO_EXTENSIONS.has(extension) ||
      (contentType.startsWith("video/") && extension && SUPPORTED_VIDEO_EXTENSIONS.has(extension)) ||
      category === "video" ||
      category === "videos"
    ) {
      return SUPPORTED_VIDEO_EXTENSIONS.has(extension) || !extension ? "video" : null;
    }

    if (SUPPORTED_FILE_EXTENSIONS.has(extension) || category === "file" || category === "files") {
      return SUPPORTED_FILE_EXTENSIONS.has(extension) ? "file" : null;
    }

    return null;
  }

  toGalleryCategory(item = {}) {
    const type = this.resolve(item);
    if (type === "image") return "images";
    if (type === "video") return "videos";
    if (type === "file") return "files";
    return null;
  }
}

export const mediaTypeResolver = new MediaTypeResolver();
