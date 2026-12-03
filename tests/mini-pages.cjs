// Invoked by pytest. wx.request forwards every business call to the temporary HTTP server.
const assert = require('node:assert/strict')
const path = require('node:path')
const project = path.join(__dirname, '..', 'app')
const base = process.env.DECI_TEST_BASE
const app = {globalData: {}}
const storage = new Map()
let definition, navigation
const dialogs = []
const tabPages = new Set(require('../app/app.json').tabBar.list.map(item=>'/'+item.pagePath))
function routeTo(url, tab) {
  assert.equal(tabPages.has(url.split('?')[0]), tab, (tab?'switchTab requires a bottom tab: ':'navigateTo/redirectTo cannot open a bottom tab: ')+url)
  navigation = url
}

global.getApp = () => app
global.Page = config => { definition = config }
global.wx = {
  getDeviceInfo: () => ({platform: 'devtools'}),
  getExtConfigSync: () => ({apiBase: base}),
  getStorageSync: key => storage.get(key),
  setStorageSync: (key, value) => storage.set(key, value),
  setNavigationBarTitle() {}, showToast() {},
  switchTab({url}) { routeTo(url,true) },
  navigateTo({url}) { routeTo(url,false) },
  redirectTo({url}) { routeTo(url,false) },
  showModal(options) {
    if (options.showCancel === false && options.confirmText !== '开始练习') dialogs.push(options.content)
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
// Fixture credentials belong to the Node harness, never the shipped mini-program.
api.useDevelopmentToken = async value => {
  const original = {request: wx.request, login: wx.login}
  wx.login = ({success}) => success({code: 'isolated-test-fixture'})
  wx.request = options => options.url.endsWith('/sessions')
    ? options.success({statusCode: 200, data: {access_token: value, expires_at: Date.now()/1000+7200}})
    : original.request(options)
  try { await api.signIn(true) } finally { Object.assign(wx, original) }
}
const tap = dataset => ({currentTarget: {dataset}})
async function open(url) {
  const target = new URL(url, 'http://mini.invalid')
  const file = path.join(project, target.pathname + '.js')
  delete require.cache[file]
  require(file)
  const page = {...definition, route:target.pathname.slice(1), data: structuredClone(definition.data),
    setData(patch, done) { for(const [path,value] of Object.entries(patch)){
      const keys=path.replace(/\[(\d+)\]/g,'.$1').split('.');let node=this.data
      for(const key of keys.slice(0,-1)){if(node[key]===undefined)node[key]={};node=node[key]}
      node[keys.at(-1)]=value
    }done?.() }}
  page.onLoad(Object.fromEntries(target.searchParams))
  await page.onShow()
  assert.equal(page.data.pageError, '')
  return page
}
module.exports={api,open,tap,dialogs,navigate:()=>navigation}
