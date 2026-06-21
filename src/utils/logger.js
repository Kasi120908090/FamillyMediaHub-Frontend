const serializeError = (error) => ({
  name: error?.name,
  message: error?.message || String(error || ""),
  stack: error?.stack,
  code: error?.code,
  status: error?.status,
});

export const logEvent = (event, payload) => {
  if (payload === undefined) {
    console.log(event);
    return;
  }

  console.log(event, payload);
};

export const logError = (event, error, payload) => {
  console.log(event, {
    ...payload,
    error: serializeError(error),
  });
};

export const installGlobalErrorHandlers = () => {
  const globalErrorUtils = global.ErrorUtils;
  const previousHandler = globalErrorUtils?.getGlobalHandler?.();

  if (globalErrorUtils?.setGlobalHandler) {
    globalErrorUtils.setGlobalHandler((error, isFatal) => {
      logError("[UNHANDLED_ERROR]", error, { isFatal });
      previousHandler?.(error, isFatal);
    });
  }

  if (!global.__familyMediaHubUnhandledRejectionInstalled) {
    global.__familyMediaHubUnhandledRejectionInstalled = true;
    const tracking = global.__promiseRejectionTrackingOptions || {};
    global.__promiseRejectionTrackingOptions = {
      ...tracking,
      onUnhandled: (id, error) => {
        logError("[PROMISE_REJECTION]", error, { id });
        tracking.onUnhandled?.(id, error);
      },
    };
  }
};
