const { beijingYear } = require('../date')

test('北京时间已进入下一年时返回下一年', () => {
  expect(beijingYear(Date.parse('2026-12-31T16:00:00.000Z'))).toBe(2027)
})

test('北京时间尚未跨年时仍返回当前年', () => {
  expect(beijingYear(Date.parse('2026-12-31T15:59:59.999Z'))).toBe(2026)
})
