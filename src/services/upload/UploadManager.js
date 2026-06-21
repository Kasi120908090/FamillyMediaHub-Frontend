export default class UploadManager {
  constructor({ uploadMedia }) {
    this.uploadMedia = uploadMedia;
  }

  async uploadBatch(files, options = {}) {
    const results = [];

    for (const file of files) {
      const result = await this.uploadMedia({ ...options.payload, file }, options.requestOptions);
      results.push(result);
    }

    return results;
  }
}
