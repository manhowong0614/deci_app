const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {api}=require('./mini-pages.cjs'),appearance=require('../app/lib/appearance')
function page(){const p={data:{},setData(patch){Object.assign(this.data,patch)}};appearance.paint(p,{themeId:'green',light:'day'});return p}
test('three concept themes each have separate day/night scenes and readable semantic surfaces',()=>{
 assert.deepEqual(appearance.themes.map(t=>t.name),['林间奶油','晴空海盐','莓果星夜'])
 function luminance(hex){const v=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]}
 for(const theme of appearance.themes){
  assert(!fs.readFileSync('app'+theme.scene).equals(fs.readFileSync('app'+theme.nightScene)))
  for(const mode of ['day','night']){
   const p=theme[mode],contrast=(Math.max(luminance(p.ink),luminance(p.paper))+.05)/(Math.min(luminance(p.ink),luminance(p.paper))+.05)
   assert(contrast>=7,theme.id+' '+mode+' body contrast')
  }
 }
 const p=page();appearance.paint(p,{themeId:'orange',light:'night'})
 assert.equal(p.data.themeId,'green');assert(p.data.skinScene.endsWith('green-night.jpg'))
})
test('failed image preparation or preference save keeps the selected theme and cache',async()=>{
 const original={put:api.put,image:wx.getImageInfo};let writes=0
 const p=page();wx.setStorageSync('deci.ui.appearance',{themeId:'green',light:'day',motion:'full'})
 api.put=async()=>{writes++;throw new Error('offline')}
 try{
  wx.getImageInfo=opts=>opts.fail()
  await assert.rejects(appearance.setPreference(p,'themeId','blue'),/主题图片/)
  assert.equal(writes,0);assert.equal(p.data.themeId,'green')
  wx.getImageInfo=opts=>opts.success({})
  await assert.rejects(appearance.setPreference(p,'themeId','blue'),/offline/)
  assert.equal(writes,1);assert.equal(p.data.themeId,'green')
  assert.equal(wx.getStorageSync('deci.ui.appearance').themeId,'green');assert.equal(p.data.themeSaving,false)
 }finally{api.put=original.put;if(original.image)wx.getImageInfo=original.image;else delete wx.getImageInfo}
})
test('leaving during scene preparation does not start a preference write later',async()=>{
 const original={put:api.put,image:wx.getImageInfo};let release,writes=0
 const p=page();wx.getImageInfo=opts=>{release=()=>opts.success({})};api.put=async()=>{writes++}
 try{
  const save=appearance.setPreference(p,'themeId','pink');p.appearanceVisible=false;release();await save
  assert.equal(writes,0);assert.equal(p.data.themeId,'green')
 }finally{api.put=original.put;if(original.image)wx.getImageInfo=original.image;else delete wx.getImageInfo}
})
test('switching day to night refreshes native tab icons immediately',()=>{
 const original=wx.setTabBarItem,items=[]
 wx.setTabBarItem=item=>items.push(item)
 try{
  const p=page();p.route='pages/home/home';appearance.paint(p,{themeId:'blue',light:'day'});appearance.paint(p,{themeId:'blue',light:'night'})
  assert.equal(items.length,8);assert(items[4].selectedIconPath.endsWith('home-night.png'))
 }finally{if(original)wx.setTabBarItem=original;else delete wx.setTabBarItem}
})
