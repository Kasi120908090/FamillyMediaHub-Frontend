export const UploadStates = {
  INITIALIZING: "INITIALIZING",
  UPLOADING: "UPLOADING",
  PAUSED: "PAUSED",
  WAITING_FOR_NETWORK: "WAITING_FOR_NETWORK",
  RETRYING: "RETRYING",
  RESUMING: "RESUMING",
  VERIFYING: "VERIFYING",
  COMPLETING: "COMPLETING",
  COMPLETE: "COMPLETE",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
};

const ALLOWED_TRANSITIONS = {
  [UploadStates.INITIALIZING]: new Set([
    UploadStates.UPLOADING,
    UploadStates.WAITING_FOR_NETWORK,
    UploadStates.PAUSED,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.UPLOADING]: new Set([
    UploadStates.RETRYING,
    UploadStates.WAITING_FOR_NETWORK,
    UploadStates.PAUSED,
    UploadStates.VERIFYING,
    UploadStates.COMPLETING,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.RETRYING]: new Set([
    UploadStates.UPLOADING,
    UploadStates.WAITING_FOR_NETWORK,
    UploadStates.PAUSED,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.WAITING_FOR_NETWORK]: new Set([
    UploadStates.RESUMING,
    UploadStates.PAUSED,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.RESUMING]: new Set([
    UploadStates.VERIFYING,
    UploadStates.UPLOADING,
    UploadStates.WAITING_FOR_NETWORK,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.VERIFYING]: new Set([
    UploadStates.UPLOADING,
    UploadStates.WAITING_FOR_NETWORK,
    UploadStates.COMPLETING,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.COMPLETING]: new Set([
    UploadStates.COMPLETE,
    UploadStates.FAILED,
    UploadStates.CANCELLED,
  ]),
  [UploadStates.PAUSED]: new Set([
    UploadStates.WAITING_FOR_NETWORK,
    UploadStates.RESUMING,
    UploadStates.CANCELLED,
    UploadStates.FAILED,
  ]),
  [UploadStates.COMPLETE]: new Set([]),
  [UploadStates.FAILED]: new Set([]),
  [UploadStates.CANCELLED]: new Set([]),
};

export function createUploadStateMachine(initialState = UploadStates.INITIALIZING) {
  let state = initialState;

  return {
    getState: () => state,
    transition: (nextState) => {
      const allowed = ALLOWED_TRANSITIONS[state];
      if (!allowed) {
        // If the current state isn't in the map, block transitions.
        throw new Error(`[UploadStateMachine] No transitions defined for state: ${state}`);
      }
      if (!allowed.has(nextState)) {
        throw new Error(
          `[UploadStateMachine] Invalid transition ${state} -> ${nextState}`
        );
      }
      state = nextState;
      return state;
    },
  };
}

