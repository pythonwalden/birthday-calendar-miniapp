import { extractTempFilePath, extractTempFileUrl } from './qrcode'

test('临时链接缺失时抛出可展示的二维码加载错误', () => {
  expect(() => extractTempFileUrl({ fileList: [] })).toThrow('二维码加载失败，请重试')
  expect(() => extractTempFileUrl({ fileList: [{ tempFileURL: '' }] })).toThrow('二维码加载失败，请重试')
})

test('临时链接存在时返回链接', () => {
  expect(extractTempFileUrl({ fileList: [{ tempFileURL: 'https://example.com/qr.png' }] }))
    .toBe('https://example.com/qr.png')
})

test('下载到本地后的二维码路径存在时返回本地路径', () => {
  expect(extractTempFilePath({ tempFilePath: '/var/mobile/qr.png' }))
    .toBe('/var/mobile/qr.png')
})

test('本地二维码路径缺失时抛出可展示的加载错误', () => {
  expect(() => extractTempFilePath({ tempFilePath: '' })).toThrow('二维码加载失败，请重试')
})
