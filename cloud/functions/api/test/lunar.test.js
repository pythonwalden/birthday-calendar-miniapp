const { lunarOccurrencesInSolarYear, resolveBirthday, assertLunarExists, getCalendarDayInfo } = require('../lunar')
const { BizError } = require('../errors')

// 注意：期望值为公开万年历核对结果；若与 lunar-javascript 输出不符，
// 先复核万年历，确属库差异再修 fixture，禁止改断言语义迁就代码。
const L = (year, month, day, isLeap = false, leapPreference = 'ordinary') =>
  ({ year, month, day, isLeap, leapPreference })

// fixture 修正：2026 年中秋节为 9 月 25 日（万年历核对；计划原稿误写 09-30）
test('平年农历生日：1993-08-15 → 2026-09-25（中秋节）', () => {
  expect(lunarOccurrencesInSolarYear(L(1993, 8, 15), 2026)).toEqual(['2026-09-25'])
})

test('跨农历年：腊月十五落在公历年 1 月', () => {
  expect(lunarOccurrencesInSolarYear(L(2024, 12, 15), 2025)).toEqual(['2025-01-14'])
})

test('闰月出生 ordinary：2020 闰四月初二，非闰年按平四月', () => {
  // 2025 年无闰四月 → 按四月初二；2025 年四月初一为 04-28，初二即 04-29（万年历核对）
  expect(lunarOccurrencesInSolarYear(L(2020, 4, 2, true, 'ordinary'), 2025)).toEqual(['2025-04-29'])
})

test('闰月出生 ordinary：2020 年恰有闰四月 → 按闰四月初二', () => {
  expect(lunarOccurrencesInSolarYear(L(2020, 4, 2, true, 'ordinary'), 2020)).toEqual(['2020-05-24'])
})

test('闰月出生 leapOnly：目标年无该闰月 → 空数组', () => {
  expect(lunarOccurrencesInSolarYear(L(2020, 4, 2, true, 'leapOnly'), 2025)).toEqual([])
})

test('腊月三十、目标年只有廿九 → 取廿九（2025 春节 1-29，除夕 1-28）', () => {
  expect(lunarOccurrencesInSolarYear(L(1990, 12, 30), 2025)).toEqual(['2025-01-28'])
})

test('阳历生日：直接替换年份', () => {
  const r = resolveBirthday({ type: 'solar', solarDate: '1993-08-15' }, 2026)
  expect(r).toEqual({ date: '2026-08-15', label: '阳历8月15日', skipped: false })
})

test('阳历 2 月 29 出生、平年 → 2 月 28', () => {
  const r = resolveBirthday({ type: 'solar', solarDate: '2000-02-29' }, 2025)
  expect(r).toEqual({ date: '2025-02-28', label: '阳历2月28日', skipped: false })
})

test('leapOnly 当年不过 → skipped', () => {
  const r = resolveBirthday({ type: 'lunar', lunar: L(2020, 4, 2, true, 'leapOnly') }, 2025)
  expect(r).toEqual({ date: null, label: '闰月生日，今年不过', skipped: true })
})

test('assertLunarExists：腊月三十在腊月小的出生年 → 40005', () => {
  // 农历 2024 年腊月只有 29 天（2025-01-28 除夕）
  expect(() => assertLunarExists(2024, 12, 30, false)).toThrow(BizError)
  expect(() => assertLunarExists(2024, 12, 30, false)).toThrow(expect.objectContaining({ bizCode: 40005 }))
})

test('assertLunarExists：出生年无该闰月 → 40005', () => {
  expect(() => assertLunarExists(2021, 4, 2, true)).toThrow(BizError)
})

test('assertLunarExists：合法日期不抛错', () => {
  expect(() => assertLunarExists(2020, 4, 2, true)).not.toThrow()
})

test('日历日信息包含农历日和中秋节标识', () => {
  expect(getCalendarDayInfo('2026-09-25')).toEqual({ lunarDay: '十五', festival: '中秋节' })
})

test('节气优先于非主要农历节日展示，公历节日也能识别', () => {
  expect(getCalendarDayInfo('2026-03-20')).toMatchObject({ lunarDay: '初二', festival: '春分' })
  expect(getCalendarDayInfo('2026-10-01')).toMatchObject({ lunarDay: '廿一', festival: '国庆节' })
})
