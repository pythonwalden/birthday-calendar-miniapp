const BEIJING_OFFSET_MS = 8 * 3600 * 1000

function beijingYear(input = Date.now()) {
  const timestamp = input instanceof Date ? input.getTime() : input
  return new Date(timestamp + BEIJING_OFFSET_MS).getUTCFullYear()
}

module.exports = { beijingYear }
