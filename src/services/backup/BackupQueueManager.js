import { BACKUP_QUEUE_STATUS, backupQueueStore } from "../backupQueueStore";
import { createBackupLogger } from "../../utils/backupLogger";
import { mediaFilterService } from "../media/MediaFilterService";

const logger = createBackupLogger("BackupQueue");

export class BackupQueueManager {
  constructor({ store = backupQueueStore } = {}) {
    this.store = store;
  }

  async init() {
    await this.store.init();
  }

  async enqueue(assets, defaults = {}) {
    await this.init();
    const queued = [];

    for (const asset of mediaFilterService.filterSupported(assets)) {
      const item = this.store.createItem(asset, defaults);
      queued.push(await this.store.upsert(item));
    }

    logger.info("Assets queued", { count: queued.length });
    return queued;
  }

  async getRunnable({ mediaTypes = [] } = {}) {
    await this.init();
    const allowed = new Set(mediaTypes);
    return (await this.store.getActive()).filter((item) => {
      if (item.status === BACKUP_QUEUE_STATUS.PAUSED || item.status === BACKUP_QUEUE_STATUS.CANCELED) {
        return false;
      }

      if (!allowed.size) {
        return true;
      }

      const kind = item.kind || (String(item.content_type || "").startsWith("video/") ? "video" : String(item.content_type || "").startsWith("image/") ? "photo" : "file");
      return allowed.has(kind);
    });
  }

  pause(id) {
    logger.info("Paused queue item", { id });
    return this.store.update(id, { status: BACKUP_QUEUE_STATUS.PAUSED });
  }

  resume(id) {
    logger.info("Resumed queue item", { id });
    return this.store.update(id, { status: BACKUP_QUEUE_STATUS.PENDING, error: "" });
  }

  cancel(id) {
    logger.info("Canceled queue item", { id });
    return this.store.update(id, { status: BACKUP_QUEUE_STATUS.CANCELED });
  }
}
