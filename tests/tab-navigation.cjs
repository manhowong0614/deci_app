const {image}=require('../app/lib/image-assets')
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const app=require('../app/app.json'),appearance=require('../app/lib/appearance')

test('five core tabs use the right routes and the same illustrated icons as the lobby',()=>{
 assert.equal(app.tabBar.custom,true)
 assert.deepEqual(app.tabBar.list.map(tab=>tab.text),['学习','词库','伙伴','奖励','我的'])
 assert.deepEqual(app.tabBar.list.map(tab=>tab.pagePath),['pages/home/home','pages/library/library','pages/station/station','pages/mall/mall','pages/profile/profile'])
 const css=fs.readFileSync(require.resolve('../app/custom-tab-bar/index.wxss'),'utf8')
 const markup=fs.readFileSync(require.resolve('../app/custom-tab-bar/index.wxml'),'utf8')
 assert(markup.includes('/assets/lobby/{{item.icon}}.svg'))
 assert(css.includes('.board-tab-icon'))
 for(const icon of ['forest','books','friends','shop','profile'])assert.match(fs.readFileSync(require.resolve('../app/assets/lobby/'+icon+'.svg'),'utf8'),/<svg/)
 for(const theme of appearance.themes){
  assert(appearance.tabPresentation(theme,false).tabPalette.includes('--tab-active:'+theme.day.tint))
  assert(appearance.tabPresentation(theme,true).tabPalette.includes('--tab-on:'+theme.night.accent))
 }
 for(const item of app.tabBar.list)for(const field of ['iconPath','selectedIconPath'])assert(!item[field])
})

test('the installed bar receives the active page theme and switches only to known tabs',()=>{
 const originalComponent=global.Component,originalSwitch=wx.switchTab
 let config,called
 global.Component=value=>{config=value}
 try{
  require('../app/custom-tab-bar/index')
  const bar={data:{...config.data},...config.methods,setData(patch){Object.assign(this.data,patch)}}
  appearance.paint({route:'pages/library/library',setData(){},getTabBar(){return bar}},{themeId:'pink',light:'night'})
  assert.equal(bar.data.tabTheme,'green');assert.equal(bar.data.tabNight,true);assert.equal(bar.data.selected,'library')
  wx.switchTab=options=>{called=options;options.complete()}
  bar.switchSurface(tap({id:'library'}));assert.equal(called,undefined)
  bar.switchSurface(tap({id:'unknown'}));assert.equal(called,undefined)
  bar.switchSurface(tap({id:'station'}));assert.equal(called.url,'/pages/station/station')
  bar.switchSurface(tap({id:'mall'}));assert.equal(called.url,'/pages/mall/mall')
 }finally{if(originalComponent)global.Component=originalComponent;else delete global.Component;wx.switchTab=originalSwitch}
})


test('station entry points switch tabs while personal records open as a regular page',async()=>{
 const get=api.get
 api.get=async()=>{throw Object.assign(new Error('请先登录'),{code:'LOGIN_REQUIRED'})}
 const home=await open('/pages/home/home'),profile=await open('/pages/profile/profile')
 api.get=async path=>path==='/wallet'?{balance:0,entries:[]}:path==='/shop'?{items:[]}:{}
 try{
  home.setData({me:{}});home.useTool(tap({id:'station'}));assert.equal(navigate(),'/pages/station/station')
  const shop=await open('/pages/shop/shop')
  shop.showCollection(tap({room:'true'}));assert.equal(navigate(),'/pages/station/station')
  shop.showCollection(tap({room:'false'}));assert.equal(navigate(),'/pages/profile/profile')
  const before=navigate();profile.use(tap({id:'station'}));assert.equal(profile.data.authOpen,true);assert.equal(navigate(),before);profile.closeAuth()
  profile.setData({guest:false})
  profile.use(tap({id:'station'}));assert.equal(navigate(),'/pages/station/station')
  profile.use(tap({id:'rank'}));assert.equal(navigate(),'/pages/rank/rank')
  assert.equal(profile.data.common.find(item=>item.id==='rank').name,'学习记录')
  shop.onUnload()
 }finally{api.get=get;home.onUnload();profile.onUnload()}
})

test('shared image lookup produces HTTPS addresses and rejects unknown paths',()=>{
 assert.match(image('/assets/brand/lili-logo.jpg'),/^https:\/\//)
 assert.equal(image('/assets/unknown.png'),'')
})
