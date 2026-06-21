const serialize = (payload) => {
  if (!payload || typeof payload !== "object") {
    return payload;
  }

  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined && value !== "")
  );
};

export const createBackupLogger = (scope) => ({
  info: (message, payload) => console.log(`[${scope}] ${message}`, serialize(payload) || ""),
  warn: (message, payload) => console.warn(`[${scope}] ${message}`, serialize(payload) || ""),
  error: (message, payload) => console.error(`[${scope}] ${message}`, serialize(payload) || ""),
});
