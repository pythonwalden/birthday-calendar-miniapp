class BizError extends Error {
  constructor(bizCode, message) {
    super(message)
    this.bizCode = bizCode
  }
}
module.exports = { BizError }
