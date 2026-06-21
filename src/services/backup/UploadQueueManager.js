import { BackupQueueManager } from "./BackupQueueManager";

export class UploadQueueManager extends BackupQueueManager {}

export const uploadQueueManager = new UploadQueueManager();
