const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const app=require('../app/app.json'),appearance=require('../app/lib/appearance')
const {create}=require('../app/lib/game-session')

test('four core tabs use the right routes and all theme icons exist',()=>{
 assert.deepEqual(app.tabBar.list.map(tab=>tab.text),['学习','词库','驿站','我的'])
 assert.deepEqual(app.tabBar.list.map(tab=>tab.pagePath),['pages/home/home','pages/library/library','pages/station/station','pages/profile/profile'])
 const set=wx.setTabBarItem
 try{
  for(const theme of appearance.themes){
   const items=[];wx.setTabBarItem=item=>items.push(item)
   const page={route:'pages/station/station',setData(){}}
   appearance.paint(page,{themeId:theme.id,light:'night'})
   assert.equal(items.length,4)
   assert(items[2].selectedIconPath.endsWith('/station-night.png'))
   for(const item of items)for(const field of ['iconPath','selectedIconPath'])assert(fs.existsSync('app/'+item[field]))
  }
 }finally{if(set)wx.setTabBarItem=set;else delete wx.setTabBarItem}
})

test('station entry points switch tabs while personal records open as a regular page',async()=>{
 const get=api.get
 api.get=async()=>{throw Object.assign(new Error('请先登录'),{code:'LOGIN_REQUIRED'})}
 const home=await open('/pages/home/home'),profile=await open('/pages/profile/profile')
 api.get=async path=>path==='/wallet'?{balance:0,entries:[]}:path==='/shop'?{items:[]}:{}
 try{
  home.station();assert.equal(navigate(),'/pages/station/station')
  create().station();assert.equal(navigate(),'/pages/station/station')
  const shop=await open('/pages/shop/shop')
  shop.showCollection(tap({room:'true'}));assert.equal(navigate(),'/pages/station/station')
  shop.showCollection(tap({room:'false'}));assert.equal(navigate(),'/pages/profile/profile')
  profile.use(tap({id:'station'}));assert.equal(navigate(),'/pages/signin/signin')
  profile.setData({guest:false})
  profile.use(tap({id:'station'}));assert.equal(navigate(),'/pages/station/station')
  profile.use(tap({id:'rank'}));assert.equal(navigate(),'/pages/rank/rank')
  assert.equal(profile.data.more.find(item=>item.id==='rank').name,'挑战战绩')
  shop.onUnload()
 }finally{api.get=get;home.onUnload();profile.onUnload()}
})
