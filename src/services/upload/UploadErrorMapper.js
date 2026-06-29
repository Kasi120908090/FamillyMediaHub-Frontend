const normalizeStatus = (status) => {
  const n = Number(status);
  return Number.isFinite(n) ? n : null;
};

function isAbort(error) {
  if (!error) return false;
  return error?.name === "AbortError" || String(error?.message || "").toLowerCase().includes("abort");
}

function getMessage(error) {
  return error?.message || error?.data?.message || error?.data?.detail || "";
}

function getServerHint(error) {
  return error?.data || error?.response || error;
}

export function mapUploadError(error) {
  if (isAbort(error)) {
    return {
      title: "Upload cancelled",
      message: "Your upload was cancelled.",
      recoverable: false,
      retryable: false,
    };
  }

  const msg = String(getMessage(error) || "").trim();
  const lower = msg.toLowerCase();
  const status = normalizeStatus(error?.status);

  if (
    lower.includes("getinfoasync") ||
    lower.includes("expo-file-system") ||
    lower.includes("unable to prepare file") ||
    lower.includes("missing a file uri") ||
    lower.includes("missing a mime type") ||
    lower.includes("missing a file size") ||
    lower.includes("no longer available") ||
    lower.includes("invalid file uri") ||
    lower.includes("inaccessible file") ||
    lower.includes("couldn't access the selected file")
  ) {
    return {
      title: "Unable to Prepare Upload",
      message: "We couldn't access the selected file. Please choose the file again and try uploading.",
      recoverable: true,
      retryable: true,
    };
  }

  // Offline / network issues
  if (
    lower.includes("network request failed") ||
    lower.includes("unable to reach the server") ||
    lower.includes("offline") ||
    lower.includes("timed out") ||
    lower.includes("timeout")
  ) {
    // If it looks like timeout, we allow retry.
    const isTimeout = lower.includes("timeout") || lower.includes("timed out");
    return {
      title: isTimeout ? "Upload timed out" : "Upload Failed",
      message: isTimeout
        ? "The upload connection timed out. Please check your internet connection and try again."
        : "We couldn't start uploading your video because of a temporary network issue.\n\nPlease check your internet connection and try again.",
      recoverable: true,
      retryable: true,
    };
  }

  // Unauthorized / Forbidden
  if (status === 401 || error?.code === "UNAUTHORIZED" || lower.includes("unauthorized")) {
    return {
      title: "Session expired",
      message: "Please sign in again to continue the upload.",
      recoverable: true,
      retryable: false,
    };
  }

  if (status === 403 || lower.includes("forbidden")) {
    return {
      title: "Not allowed",
      message: "You don't have permission to upload to this account or device.",
      recoverable: false,
      retryable: false,
    };
  }

  // Validation / schema
  if (status === 400 || status === 422 || lower.includes("validation")) {
    return {
      title: "Upload validation failed",
      message: msg || "The server rejected the upload request.",
      recoverable: false,
      retryable: false,
    };
  }

  // Checksum mismatch
  if (lower.includes("checksum") && (lower.includes("mismatch") || lower.includes("invalid"))) {
    return {
      title: "Checksum mismatch",
      message: "The file checksum didn't match what the server expected. Please choose the file again and retry.",
      recoverable: false,
      retryable: false,
    };
  }

  // Upload expired
  if (lower.includes("expired")) {
    return {
      title: "Upload expired",
      message: "The upload session expired. We'll start a fresh upload.",
      recoverable: true,
      retryable: true,
    };
  }

  // Server unavailable
  if ([502, 503, 504].includes(status) || lower.includes("unavailable") || lower.includes("server error")) {
    return {
      title: "Server unavailable",
      message: "The server is temporarily unavailable. We'll retry automatically.",
      recoverable: true,
      retryable: true,
    };
  }

  // Fallback categories
  if (msg) {
    return {
      title: "Upload failed",
      message: msg,
      recoverable: true,
      retryable: true,
    };
  }

  const hint = getServerHint(error);
  return {
    title: "Upload failed",
    message: "Unexpected error occurred while uploading.",
    recoverable: true,
    retryable: true,
    details: hint,
  };
}

