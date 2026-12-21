class FakeDb {
  constructor() { this.store = {} }
  // Emulate database transaction isolation for tests: mutations become visible only
  // after the callback succeeds; thrown errors leave the original store untouched.
  async runTransaction(callback) {
    const transaction = new FakeDb()
    transaction.store = JSON.parse(JSON.stringify(this.store))
    const result = await callback(transaction)
    this.store = transaction.store
    return result
  }
  // 模拟 wx-server-sdk 的 db.command，目前仅支持 in（好友系统按 openid 列表过滤用）
  command = {
    in: (arr) => ({ $in: Array.isArray(arr) ? arr : [] })
  }
  // 追加语义：多次 seed 同一集合为合并而非覆盖
  //（Ruling：Task 4/5 测试均以追加语义多次 seed，计划原实现会覆盖丢数据）
  seed(name, docs) {
    const coll = this.store[name] || (this.store[name] = [])
    docs.forEach(d => { coll.push({ _id: d._id || `${name}_id_${coll.length + 1}`, ...d }) })
  }
  collection(name) {
    const coll = this.store[name] || (this.store[name] = [])
    let topLim = 100
    return {
      // 链式接口：where(q).get() → { data }（Ruling: 计划原实现 where 为 async，
      // 返回 Promise 导致 .get() 链断裂，与 Produces 文档不符）
      // limit 模拟：wx-server-sdk 云函数端 get() 默认仅返回 100 条（review 修复前提）
      where(q) {
        const matched = coll.filter(doc => Object.entries(q).every(([k, v]) => {
          // 支持 db.command.in：value 形如 { $in: [...] }
          if (v && typeof v === 'object' && '$in' in v) return v.$in.indexOf(doc[k]) !== -1
          return doc[k] === v
        }))
        let lim = 100
        return {
          orderBy(field, direction) {
            const sign = direction === 'desc' ? -1 : 1
            matched.sort((a, b) => sign * (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0))
            return this
          },
          limit(n) { lim = n; return this },
          async get() { return { data: matched.slice(0, lim) } }
        }
      },
      // 无 where 全量查询（好友系统新增）：collection.limit(n).get()，默认同样 100 条上限
      limit(n) { topLim = n; return this },
      async get() { return { data: coll.slice(0, topLim) } },
      async add({ data }) {
        const doc = { _id: `${name}_id_${coll.length + 1}_${Date.now()}`, ...data }
        coll.push(doc)
        return { _id: doc._id }
      },
      doc(id) {
        return {
          async get() {
            const document = coll.find(x => x._id === id)
            return { data: document ? { ...document } : undefined }
          },
          async set({ data }) {
            const index = coll.findIndex(x => x._id === id)
            const document = { _id: id, ...data }
            if (index === -1) coll.push(document)
            else coll[index] = document
            return {}
          },
          async update({ data }) {
            const d = coll.find(x => x._id === id)
            if (!d) throw new Error('doc not found: ' + id)
            Object.assign(d, data)
            return {}
          },
          async remove() {
            const i = coll.findIndex(x => x._id === id)
            if (i >= 0) coll.splice(i, 1)
            return {}
          }
        }
      }
    }
  }
}
module.exports = { FakeDb }
