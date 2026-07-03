import { Platform } from "react-native";

const ENABLED = Boolean(__DEV__);

const sanitizeHeaders = (headers = {}) => ({
  ...headers,
  Authorization: headers.Authorization ? "[present]" : undefined,
});

const sanitizeUri = (uri) => {
  if (!uri) {
    return uri;
  }

  return String(uri).replace(/([?&]access_token=)[^&]+/i, "$1[present]");
};

const sanitizePayload = (payload = {}) => ({
  ...payload,
  uri: payload.uri ? sanitizeUri(payload.uri) : payload.uri,
  headers: payload.headers ? sanitizeHeaders(payload.headers) : undefined,
});

export const diagnosticsEnabled = () => ENABLED;

export const logDiagnostics = (event, payload = {}) => {
  if (!ENABLED) return;

  console.log("[DIAGNOSTICS]", event, {
    platform: Platform.OS,
    osVersion: Platform.Version,
    ...sanitizePayload(payload),
  });
};

export const probeVideoStream = async (source) => {
  if (!ENABLED || !source?.uri || typeof fetch !== "function") return null;

  try {
    const response = await fetch(source.uri, {
      method: "GET",
      headers: {
        ...(source.headers || {}),
        Range: "bytes=0-1",
      },
    });

    const result = {
      uri: sanitizeUri(source.uri),
      status: response.status,
      acceptRanges: response.headers?.get?.("accept-ranges") || null,
      contentRange: response.headers?.get?.("content-range") || null,
      contentLength: response.headers?.get?.("content-length") || null,
      contentType: response.headers?.get?.("content-type") || null,
      hasAuthorization: Boolean(source.headers?.Authorization),
    };

    logDiagnostics("video_stream_probe", result);
    return result;
  } catch (error) {
    logDiagnostics("video_stream_probe_error", {
      uri: sanitizeUri(source.uri),
      hasAuthorization: Boolean(source.headers?.Authorization),
      error: error?.message || String(error),
    });
    return null;
  }
};
