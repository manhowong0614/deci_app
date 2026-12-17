const {test} = require('node:test')
const assert = require('node:assert/strict')
const nav = require('../app/lib/student-nav')
const manifest = require('../app/app.json')

const phone = {windowWidth:430,windowHeight:932,statusBarHeight:54,safeArea:{top:54,bottom:898}}
const capsule = {left:336,top:58,height:32,bottom:90}

function device(t, api) {
  const previous = global.wx
  global.wx = api
  t.after(() => { global.wx = previous })
}

test('状态栏未更新、胶囊横坐标缺失时，导航仍能避让灵动岛', () => {
  for (const info of [phone, {...phone,statusBarHeight:20}, {windowWidth:375,statusBarHeight:20}, {}]) {
    for (const menu of [capsule, {top:58,bottom:90}, {...capsule,left:0}]) {
      const bar = nav.geometry(info,menu)
      assert.ok(bar.status >= 54 && bar.height >= capsule.bottom + 4)
      assert.ok(bar.reserve >= 96)
    }
  }
  assert.equal(nav.geometry(phone, {top:0,height:0,left:0}).height,98)
  assert.equal(nav.geometry({}, null).height,98)
})

test('窗口 API 抛错或仅返回部分字段时改用兼容信息', t => {
  device(t, {
    getWindowInfo(){throw Error('unavailable')},
    getSystemInfoSync:()=>phone,
    getMenuButtonBoundingClientRect(){throw Error('unavailable')}
  })
  assert.equal(nav.readGeometry().status,54)
  global.wx.getWindowInfo = () => ({statusBarHeight:20,windowWidth:430})
  const metrics = nav.windowMetrics()
  assert.equal(metrics.nav.status,54)
  assert.equal(metrics.bottom,34)
})

test('不同窗口的返回键、标题与胶囊分区，已经扣除的系统栏不重复占位', () => {
  for (const [width,status] of [[320,20],[360,24],[375,44],[390,47],[412,32],[430,54],[768,24]]) {
    const menu = {left:width-94,top:status+4,height:32}
    const bar = nav.geometry({windowWidth:width,statusBarHeight:status},menu)
    assert.equal(bar.status,status)
    assert.equal(bar.height,status+44)
    assert.ok(width-bar.reserve <= menu.left-8)
    assert.ok(width-2*bar.reserve >= 4*20)
    assert.ok(bar.reserve >= 8+44)
  }
  assert.equal(nav.geometry({...phone,screenTop:54},capsule).status,0)
})

test('主包和游戏页调整窗口后同步更新导航和正文占位', t => {
  device(t, {getWindowInfo:()=>phone,getMenuButtonBoundingClientRect:()=>capsule})
  const games = manifest.subPackages.flatMap(group=>group.pages.map(p=>group.root+'/'+p))
  for (const route of [...manifest.pages,...games]) {
    const page = {route,gameNavTitle:games.includes(route)?'游戏':undefined,
      data:{palette:'--bg:#fff;--student-nav-height:64px'},setData(data){Object.assign(this.data,data)}}
    nav.refresh(page,true)
    assert.equal(page.data.studentNav.height,98,route)
    assert.ok(page.data.studentNav.title,route)
    assert.match(page.data.palette,/--student-nav-height:98px/)
    assert.doesNotMatch(page.data.palette,/64px/)
    assert.match(page.data.palette,/--bg:#fff/)
  }
})
