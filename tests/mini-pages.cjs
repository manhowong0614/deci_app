// Invoked by pytest. wx.request forwards every business call to the temporary HTTP server.
const assert = require('node:assert/strict')
const path = require('node:path')
const project = path.join(__dirname, '..', 'word-quest-wechat')
const base = process.env.DECI_TEST_BASE
const app = {globalData: {}}
const storage = new Map()
let definition, navigation
const dialogs = []

global.getApp = () => app
global.Page = config => { definition = config }
global.wx = {
  getDeviceInfo: () => ({platform: 'devtools'}),
  getExtConfigSync: () => ({apiBase: base}),
  getStorageSync: key => storage.get(key),
  setStorageSync: (key, value) => storage.set(key, value),
  setNavigationBarTitle() {}, showToast() {},
  switchTab({url}) { navigation = url },
  navigateTo({url}) { navigation = url },
  redirectTo({url}) { navigation = url },
  showModal(options) {
    if (options.showCancel === false) dialogs.push(options.content)
    options.success?.({confirm: true})
  },
  async request(options) {
    try {
      const response = await fetch(options.url, {method: options.method,
        headers: {'Content-Type': 'application/json', ...options.header},
        body: options.data === undefined ? undefined : JSON.stringify(options.data)})
      options.success({statusCode: response.status, data: options.responseType==='arraybuffer' ? await response.arrayBuffer() : await response.json()})
    } catch (error) { options.fail(error) }
  }
}
const api = require(path.join(project, 'lib/api'))
const tap = dataset => ({currentTarget: {dataset}})
async function open(url) {
  const target = new URL(url, 'http://mini.invalid')
  const file = path.join(project, target.pathname + '.js')
  delete require.cache[file]
  require(file)
  const page = {...definition, route:target.pathname.slice(1), data: structuredClone(definition.data),
    setData(patch, done) { Object.assign(this.data, patch); done?.() }}
  page.onLoad(Object.fromEntries(target.searchParams))
  await page.onShow()
  assert.equal(page.data.pageError, '')
  return page
}
module.exports={api,open,tap,dialogs,navigate:()=>navigation}
