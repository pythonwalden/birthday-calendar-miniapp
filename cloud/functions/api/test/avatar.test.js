const { resolveAvatar } = require('../avatar')

test('普通头像地址原样返回', async () => {
  await expect(resolveAvatar(undefined, 'https://wx.test/avatar.png')).resolves.toBe('https://wx.test/avatar.png')
})

test('云文件头像转换为临时访问地址', async () => {
  const cloud = {
    getTempFileURL: async ({ fileList }) => ({
      fileList: [{ fileID: fileList[0], tempFileURL: 'https://temp.test/avatar.png', status: 0 }],
    }),
  }
  await expect(resolveAvatar(cloud, 'cloud://birthday/avatar.png')).resolves.toBe('https://temp.test/avatar.png')
})

test('云文件头像转换失败时不返回不可用地址', async () => {
  const cloud = { getTempFileURL: async () => { throw new Error('storage busy') } }
  await expect(resolveAvatar(cloud, 'cloud://birthday/avatar.png')).resolves.toBe('')
})
