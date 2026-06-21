import { mediaService } from "../services/mediaService";
import { mediaFilterService } from "../services/media/MediaFilterService";

const normalizeMediaResponse = (response) =>
  Array.isArray(response) ? response : response?.items || response?.media || response?.data || [];

export class MediaRepository {
  constructor({ service = mediaService, filter = mediaFilterService } = {}) {
    this.service = service;
    this.filter = filter;
  }

  async listForParent(token, category) {
    return this.filter.filterByType(normalizeMediaResponse(await this.service.listMediaForParent(token, category)), category);
  }

  async listForChild(childId, token, category) {
    return this.filter.filterByType(normalizeMediaResponse(await this.service.listMediaForChild(childId, token, category)), category);
  }

  async listForDevice(deviceId, token, filters) {
    return this.filter.filterSupported(normalizeMediaResponse(await this.service.listMediaForDevice(deviceId, token, filters)));
  }
}

export const mediaRepository = new MediaRepository();
