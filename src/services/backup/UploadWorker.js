import { backupService } from "../backupService";
import { RetryManager } from "./RetryManager";
import { createBackupLogger } from "../../utils/backupLogger";

const logger = createBackupLogger("UploadWorker");

export class UploadWorker {
  constructor({ retryManager = new RetryManager(), service = backupService } = {}) {
    this.retryManager = retryManager;
    this.service = service;
    this.controllers = new Map();
  }

  async upload(item, token, options = {}) {
    if (!this.retryManager.canRun(item)) {
      logger.info("Skipping item until retry window opens", {
        id: item.id,
        nextRetryAt: item.next_retry_at,
      });
      return null;
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    this.controllers.set(item.id, controller);

    try {
      const result = await this.service.syncQueueItem(item, token, {
        ...options,
        signal: options.signal || controller?.signal,
      });
      await this.retryManager.recordSuccess(result);
      return result;
    } catch (error) {
      if (error?.name === "AbortError" || error?.name === "SyncStoppedError") {
        throw error;
      }

      await this.retryManager.recordFailure(item, error);
      throw error;
    } finally {
      this.controllers.delete(item.id);
    }
  }

  cancel(id) {
    this.controllers.get(id)?.abort?.();
    this.controllers.delete(id);
  }

  cancelAll() {
    for (const controller of this.controllers.values()) {
      controller?.abort?.();
    }
    this.controllers.clear();
  }
}
