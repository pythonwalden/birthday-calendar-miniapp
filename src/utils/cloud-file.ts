export interface CloudDownloadResult {
  tempFilePath?: string
}

export interface CloudDownloadApi {
  downloadFile(options: {
    fileID: string
    success: (result: CloudDownloadResult) => void
    fail: (error: unknown) => void
  }): void
}

export function downloadCloudFile(api: CloudDownloadApi | undefined, fileID: string): Promise<CloudDownloadResult> {
  if (!api || typeof api.downloadFile !== 'function') {
    return Promise.reject(new Error('当前版本不支持云文件下载'))
  }
  return new Promise((resolve, reject) => {
    api.downloadFile({ fileID, success: resolve, fail: reject })
  })
}
