const { addAvatarToQr } = require('../qrcode-avatar')

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

test('有头像时把头像合成到二维码并返回新的 PNG', async () => {
  const result = await addAvatarToQr(ONE_PIXEL_PNG, ONE_PIXEL_PNG)

  expect(Buffer.isBuffer(result)).toBe(true)
  expect(result).not.toEqual(ONE_PIXEL_PNG)
})

test('没有头像时保留原二维码内容', async () => {
  await expect(addAvatarToQr(ONE_PIXEL_PNG, null)).resolves.toBe(ONE_PIXEL_PNG)
})
