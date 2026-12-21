export interface TempFileUrlResponse {
  fileList?: Array<{ tempFileURL?: string }>
}

export interface TempFilePathResponse {
  tempFilePath?: string
}

export function extractTempFileUrl(response: TempFileUrlResponse): string {
  const url = response.fileList?.[0]?.tempFileURL
  if (!url) throw new Error('二维码加载失败，请重试')
  return url
}

export function extractTempFilePath(response: TempFilePathResponse): string {
  if (!response.tempFilePath) throw new Error('二维码加载失败，请重试')
  return response.tempFilePath
}
