const test = require('node:test')
const assert = require('node:assert/strict')
const layout = require('../app/lib/lobby-layout')
const editor = require('../app/lib/lobby-editor')

test('首页的默认入口成对对称，底栏居中，给对话框和闯关进度留出空间', () => {
  const screens = [
    [320, 504, 26, 20], [320, 568, 20, 0], [360, 640, 24, 0], [375, 667, 20, 0],
    [390, 844, 47, 34], [430, 932, 54, 34], [768, 1024, 24, 20], [1024, 1366, 24, 20]
  ]
  for (const [width, height, top, bottom] of screens) {
    for (const progress of [false, true]) {
      const v = layout.viewport(width, height - top, bottom, 46, progress)
      const entries = layout.place(layout.defaults(v), v)
      const centered = (width, y, height) => ({x: (v.width - width) / 2, y, width, height})
      const controls = [
        centered(v.speechWidth, v.speechTop, v.speechHeight),
        centered(v.mascotSize, v.mascotTop, v.mascotSize),
        centered(width, v.cardTop, v.cardHeight)
      ]
      assert.ok(v.artTop >= v.speechTop + v.speechHeight)
      assert.ok(v.artTop + v.artSize < v.cardTop)
      assert.ok(v.cardHeight >= v.playHeight + 44 + (progress ? 26 : 0))
      const all = entries.concat(controls)
      for (const [i, item] of all.entries()) {
        assert.ok(item.y >= v.navHeight && item.y + item.height <= v.height)
        assert.ok(item.x >= 0 && item.x + item.width <= width)
        assert.ok(all.slice(i + 1).every(other => !layout.overlaps(item, other)))
      }
      for (const entry of entries) {
        assert.ok(entry.width >= 44 && entry.height >= 44)
        if (entry.bottom) assert.equal(v.height - entry.y - entry.height, v.gap)
      }
      assert.deepEqual(entries.filter(e=>!e.bottom).map(e=>e.id), ['garden','dictionary','review','daily','phonics','more'])
      assert.deepEqual(entries.filter(e=>e.bottom).map(e=>e.id), ['shop','tools','profile'])
      for (let i = 0; i < 6; i += 2) {
        const [left, right] = entries.slice(i, i + 2)
        assert.equal(left.y, right.y)
        assert.equal(left.x + right.x + right.width, width)
      }
      const map = entries.find(entry => entry.id === 'tools')
      assert.ok(Math.abs(map.x + map.width / 2 - width / 2) <= 0.5)
    }
  }
})

test('旧布局里的签到、福利、邀请、排行只进入更多，不会触发自由模式', () => {
  const hidden = ['checkin','gift','share','records']
  assert.deepEqual(layout.moreActions.map(e=>e.id), hidden)
  const v = layout.viewport(390, 750)
  const oldOrder = ['garden','dictionary','review','daily','gift','share','checkin','records','shop','tools','profile']
  const stale = Object.fromEntries(hidden.map(id=>[id,{x:.4,y:.7,free:true}]))
  for (const saved of [null,{version:2,positions:stale},{version:3,positions:stale}]) {
    assert.deepEqual(layout.resolve(saved,v,oldOrder), layout.defaults(v))
  }
})

test('首次渲染以实测安全区为准，切换机型后忽略过期测量', t => {
  const oldWx = global.wx
  t.after(() => { global.wx = oldWx })
  global.wx = {
    getStorageSync: () => null,
    getWindowInfo: () => ({windowWidth: 375, windowHeight: 720, statusBarHeight: 20}),
    getMenuButtonBoundingClientRect: () => ({left: 336, top: 58, height: 32})
  }
  const pending = []
  const page = {
    data: {},
    setData(patch) { Object.assign(this.data, patch) },
    createSelectorQuery() {
      return {
        select(selector) { assert.equal(selector, '.lobby-safe'); return this },
        boundingClientRect(fn) { pending.push(fn); return this },
        exec() {}
      }
    }
  }
  editor.init(page)
  assert.equal(page.lobbyViewport.width, 375)
  pending.shift()({width: 430, height: 844})
  assert.equal(page.lobbyViewport.width, 430)
  assert.ok(page.windowMetrics.top >= 51)
  assert.match(page.data.lobbyStyle, /--lobby-reserve:102px/)
  editor.measure(page)
  editor.measure(page, {windowWidth: 320, windowHeight: 568})
  pending.pop()({width: 320, height: 548})
  pending.pop()({width: 430, height: 844})
  assert.deepEqual(page.frame, {width: 320, height: 548})

  global.wx.getWindowInfo = () => { throw Error('unavailable') }
  global.wx.getSystemInfoSync = () => ({
    windowWidth: 430, windowHeight: 932, statusBarHeight: 54, safeArea: {top: 54, bottom: 898}
  })
  editor.measure(page)
  assert.deepEqual(page.frame, {width: 430, height: 844})
})

test('调整窗口后保留手动拖动的相对位置，未移动的图标跟随新布局', () => {
  const small = layout.viewport(320, 548)
  const saved = layout.defaults(small)
  saved.review = layout.encode('review', 24, 133, small)
  const large = layout.viewport(430, 844)
  const positions = layout.resolve(layout.snapshot(saved), large)
  const entries = layout.place(positions, large)
  const review = entries.find(entry => entry.id === 'review')
  const updated = layout.encode('review', review.x, review.y, large)
  for (const axis of ['x', 'y']) {
    assert.ok(Math.abs(updated[axis] - saved.review[axis]) < 1e-6)
    assert.equal(entries[0][axis], large.slots[0][axis])
  }
})

test('旧坐标压住更多或教材卡时避让，保留原始布局数据',()=>{
  const v=layout.viewport(360,600,20,46,true)
  const more=v.slots[layout.defaultIds.indexOf('more')]
  for(const [id,x,y] of [['garden',more.x,more.y],['more',80,v.cardTop]]){
    const saved=layout.defaults(v)
    saved[id]=layout.encode(id,x,y,v)
    const original=structuredClone(saved)
    const actions=layout.place(saved,v)
    const button=actions.find(e=>e.id==='more')
    assert.ok(button.y+button.height<=v.cardTop)
    assert.ok(!actions.some(e=>e!==button&&layout.overlaps(e,button)))
    assert.deepEqual(saved,original)
  }
})

test('平板上保留教材卡旁的自定义位置，同时避免更多被重试按钮盖住',()=>{
  const v=layout.viewport(1024,1220,0,46,true)
  const saved=layout.defaults(v)
  saved.more=layout.encode('more',14,v.cardTop,v)
  const more=layout.place(saved,v).find(e=>e.id==='more')
  assert.equal(more.x,14)
  assert.equal(more.y,v.cardTop)
  saved.more=layout.encode('more',(v.width-more.width)/2,v.speechTop+(v.speechHeight-more.height)/2,v)
  const safe=layout.place(saved,v).find(e=>e.id==='more')
  assert.equal(safe.x,v.slots[layout.defaultIds.indexOf('more')].x)
})
