import { BackupQueueManager } from "./BackupQueueManager";

export class MediaQueueManager extends BackupQueueManager {}

export const mediaQueueManager = new MediaQueueManager();
