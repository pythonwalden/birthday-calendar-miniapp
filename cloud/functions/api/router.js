// 开发者工具的增量部署对嵌套文件路径存在打包兼容问题。
// 运行时加载层优先支持展平后的部署目录，同时保留本地源码目录结构。
const handlers = require('./runtime-handlers')

function resolveHandler(action) {
  if (typeof action !== 'string' || !Object.prototype.hasOwnProperty.call(handlers, action)) return null
  const handler = handlers[action]
  return typeof handler === 'function' ? handler : null
}

module.exports = { resolveHandler }
