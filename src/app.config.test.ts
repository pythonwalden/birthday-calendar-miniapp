test('calendar is the first route and the old index route stays available for existing QR codes', () => {
  Object.assign(globalThis, { defineAppConfig: (config: unknown) => config })
  let config: { pages: string[]; permission?: Record<string, { desc: string }> } | undefined
  jest.isolateModules(() => {
    config = jest.requireActual('./app.config').default
  })

  expect(config?.pages[0]).toBe('pages/calendar/index')
  expect(config?.pages).toContain('pages/index/index')
  expect(config?.permission?.['scope.writePhotosAlbum'].desc).toContain('保存好友二维码')
})
