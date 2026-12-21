const { Lunar, LunarMonth, LunarYear, Solar } = require('lunar-javascript')
const { BizError } = require('./errors')

function pad2(n) { return String(n).padStart(2, '0') }

function isLeapSolarYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 }

// lunar-javascript 约定：闰月用负数月份（-4 = 闰四月）；
// LunarYear.fromYear(y).getLeapMonth() 返回该农历年闰几月，0 = 无闰。
function targetLunarMonth(lunar, lunarYear) {
  if (!lunar.isLeap) return lunar.month
  const leapMonth = LunarYear.fromYear(lunarYear).getLeapMonth()
  if (leapMonth !== lunar.month) {
    return lunar.leapPreference === 'leapOnly' ? null : lunar.month
  }
  return -lunar.month // 恰为闰月年：ordinary/leapOnly 都按闰月过
}

function lunarOccurrencesInSolarYear(lunar, solarYear) {
  const out = []
  for (const ly of [solarYear - 1, solarYear]) {
    const m = targetLunarMonth(lunar, ly)
    if (m === null) continue
    const day = Math.min(lunar.day, LunarMonth.fromYm(ly, m).getDayCount()) // 腊月三十缺失年 → 廿九
    const solar = Lunar.fromYmd(ly, m, day).getSolar()
    const ymd = solar.toYmd() // 'YYYY-MM-DD'
    if (ymd.slice(0, 4) === String(solarYear)) out.push(ymd)
  }
  return out
}

function resolveBirthday(birthday, solarYear) {
  if (birthday.type === 'solar') {
    const [, mStr, dStr] = birthday.solarDate.split('-')
    const m = parseInt(mStr, 10)
    let d = parseInt(dStr, 10)
    if (m === 2 && d === 29 && !isLeapSolarYear(solarYear)) d = 28
    return { date: `${solarYear}-${pad2(m)}-${pad2(d)}`, label: `阳历${m}月${d}日`, skipped: false }
  }
  const dates = lunarOccurrencesInSolarYear(birthday.lunar, solarYear)
  if (dates.length === 0) {
    return { date: null, label: '闰月生日，今年不过', skipped: true }
  }
  const { month, day } = birthday.lunar
  return { date: dates[0], label: `农历${month}月${day}日`, skipped: false }
}

function assertLunarExists(year, month, day, isLeap) {
  const leapMonth = LunarYear.fromYear(year).getLeapMonth()
  if (isLeap && leapMonth !== month) throw new BizError(40005, '该农历年没有此闰月，请核对')
  const m = isLeap ? -month : month
  let daysInMonth
  try {
    daysInMonth = LunarMonth.fromYm(year, m).getDayCount()
  } catch (e) {
    throw new BizError(40005, '该农历日期不存在，请核对')
  }
  if (day > daysInMonth) throw new BizError(40005, '该农历日期不存在，请核对')
  try {
    Lunar.fromYmd(year, m, day)
  } catch (e) {
    throw new BizError(40005, '该农历日期不存在，请核对')
  }
}

// 阳历出生日期 → 农历出生信息（交互变更 2026-09-19：统一填阳历，过农历的由服务端换算存储；
// lunar-javascript 闰月月号为负数，这里拆成 month + isLeap，偏好默认 ordinary）
function solarToLunarBirth(ymd) {
  const [y, m, d] = ymd.split('-').map(Number)
  const l = Solar.fromYmd(y, m, d).getLunar()
  const rawMonth = l.getMonth()
  return {
    year: l.getYear(),
    month: Math.abs(rawMonth),
    day: l.getDay(),
    isLeap: rawMonth < 0,
    leapPreference: 'ordinary'
  }
}

// 农历出生信息 → 出生当年的阳历日期（编辑页回填用；闰月按负数月号还原）
function lunarToSolarBirthDate(lunar) {
  const m = lunar.isLeap ? -lunar.month : lunar.month
  return Lunar.fromYmd(lunar.year, m, lunar.day).getSolar().toYmd()
}

function getCalendarDayInfo(date) {
  const [year, month, day] = String(date).split('-').map(Number)
  try {
    const solar = Solar.fromYmd(year, month, day)
    const lunar = solar.getLunar()
    const solarFestival = solar.getFestivals()[0] || ''
    const lunarFestival = lunar.getFestivals()[0] || ''
    const solarTerm = lunar.getJieQi() || ''
    const info = { lunarDay: lunar.getDayInChinese() }
    const majorLunarFestivals = new Set(['春节', '元宵节', '端午节', '中秋节', '重阳节', '除夕'])
    const festival = solarFestival
      || (majorLunarFestivals.has(lunarFestival) ? lunarFestival : '')
      || solarTerm
      || lunarFestival
    if (festival) info.festival = festival
    if (solarTerm) info.solarTerm = solarTerm
    return info
  } catch (_) {
    // 农历库不支持的边界年份仍让日历正常显示，只是不附加农历/节日文本。
    return { lunarDay: '' }
  }
}

function getMonthCalendarDayInfo(year, month) {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const offset = (first.getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const count = Math.ceil((offset + days) / 7) * 7
  const start = new Date(Date.UTC(year, month - 1, 1 - offset))
  const result = {}
  for (let i = 0; i < count; i++) {
    const date = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10)
    result[date] = getCalendarDayInfo(date)
  }
  return result
}

module.exports = {
  lunarOccurrencesInSolarYear, resolveBirthday, assertLunarExists,
  solarToLunarBirth, lunarToSolarBirthDate, getCalendarDayInfo, getMonthCalendarDayInfo,
}
