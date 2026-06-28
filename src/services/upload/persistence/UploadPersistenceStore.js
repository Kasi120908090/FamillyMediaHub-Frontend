import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEYS = {
  queue: "fmh.upload.queue.v1",
  activeSession: "fmh.upload.activeSession.v1",
  recoveryContext: "fmh.upload.recoveryContext.v1",
};

const safeJsonParse = (value) => {
  try {
    if (!value) return null;
    return JSON.parse(value);
  } catch {
    return null;
  }
};

export default class UploadPersistenceStore {
  constructor({ storage = AsyncStorage, prefix = "fmh.upload." } = {}) {
    this.storage = storage;
    this.prefix = prefix;
  }

  _key(key) {
    // Allow override without breaking existing keys.
    if (key === "queue") return STORAGE_KEYS.queue;
    if (key === "activeSession") return STORAGE_KEYS.activeSession;
    if (key === "recoveryContext") return STORAGE_KEYS.recoveryContext;
    return `${this.prefix}${key}`;
  }

  async loadQueue() {
    const raw = await this.storage.getItem(this._key("queue"));
    return safeJsonParse(raw) || { items: [], updatedAt: null };
  }

  async saveQueue(queueState) {
    await this.storage.setItem(this._key("queue"), JSON.stringify(queueState || { items: [], updatedAt: Date.now() }));
  }

  async loadActiveSession() {
    const raw = await this.storage.getItem(this._key("activeSession"));
    return safeJsonParse(raw);
  }

  async saveActiveSession(activeSession) {
    await this.storage.setItem(this._key("activeSession"), JSON.stringify(activeSession || null));
  }

  async loadRecoveryContext() {
    const raw = await this.storage.getItem(this._key("recoveryContext"));
    return safeJsonParse(raw);
  }

  async saveRecoveryContext(recoveryContext) {
    await this.storage.setItem(this._key("recoveryContext"), JSON.stringify(recoveryContext || null));
  }

  async clearAll() {
    await Promise.all([
      this.storage.removeItem(this._key("queue")),
      this.storage.removeItem(this._key("activeSession")),
      this.storage.removeItem(this._key("recoveryContext")),
    ]);
  }
}

