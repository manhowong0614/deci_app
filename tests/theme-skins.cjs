const {image}=require('../app/lib/image-assets')
const isOssImage=value=>/^https:\/\/[^/]+\/deci\/images\/[a-f0-9]{64}\.(?:png|jpg|svg|webp)$/.test(value)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {api}=require('./mini-pages.cjs'),appearance=require('../app/lib/appearance')
function page(){const p={data:{},setData(patch){Object.assign(this.data,patch)}};appearance.paint(p,{themeId:'green',light:'day'});return p}
test('the default theme retains readable day/night surfaces and valid art; retired preferences fall back safely',()=>{
 assert.deepEqual(appearance.themes.map(t=>t.name),['橡果探险社'])
 const design=require('../app/lib/design-system')
 assert.equal(appearance.themes[0].day,design.day);assert.equal(appearance.themes[0].night,design.night)
 assert.equal(page().data.canvas,design.day.bg)
 function luminance(hex){const v=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]}
 for(const theme of appearance.themes){
  assert(isOssImage(theme.scene)&&isOssImage(theme.nightScene));assert.notEqual(theme.scene,theme.nightScene)
  for(const src of [theme.shopArt,theme.shelfArt,theme.resultArt])assert(isOssImage(src),src)
  for(const mode of ['day','night']){
   const p=theme[mode],contrast=(Math.max(luminance(p.ink),luminance(p.paper))+.05)/(Math.min(luminance(p.ink),luminance(p.paper))+.05)
   assert(contrast>=7,theme.id+' '+mode+' body contrast')
   assert((Math.max(luminance(p.key),luminance(p.keyInk))+.05)/(Math.min(luminance(p.key),luminance(p.keyInk))+.05)>=4.5,theme.id+' '+mode+' button contrast')
  }
 }
 for(const old of ['blue','pink','moss','orange','not-a-theme']){
  const p=page();appearance.remember(p,{theme:old,light:'night',motion:'quiet'})
  assert.equal(p.data.themeId,'green');assert.equal(p.data.skinScene,image('/assets/themes/green-night.jpg'))
  assert.equal(wx.getStorageSync('deci.ui.appearance').themeId,'green')
 }
})
test('the retained theme saves lighting and motion and rejects removed themes',async()=>{
 const original=api.put
 const p=page(),saves=[]
 api.put=async(_path,prefs)=>{saves.push({...prefs});return prefs}
 try{
  await appearance.setPreference(p,'light','night')
  await appearance.setPreference(p,'motion','quiet')
  await appearance.setPreference(p,'themeId','green')
  assert.equal(p.data.light,'night');assert.equal(p.data.themeName,'橡果探险社')
  await assert.rejects(appearance.setPreference(p,'themeId','unknown'),/有效/)
  assert.deepEqual(saves.map(({theme,light,motion})=>[theme,light,motion]),[['green','night','full'],['green','night','quiet'],['green','night','quiet']])
 }finally{api.put=original}
})
test('failed image preparation or preference save keeps the selected theme and cache',async()=>{
 const original={put:api.put,image:wx.getImageInfo};let writes=0
 const p=page();wx.setStorageSync('deci.ui.appearance',{themeId:'green',light:'day',motion:'full'})
 api.put=async()=>{writes++;throw new Error('offline')}
 try{
  wx.getImageInfo=opts=>opts.fail()
  await assert.rejects(appearance.setPreference(p,'light','night'),/主题图片/)
  assert.equal(writes,0);assert.equal(p.data.themeId,'green')
  wx.getImageInfo=opts=>opts.success({})
  await assert.rejects(appearance.setPreference(p,'light','night'),/offline/)
  assert.equal(writes,1);assert.equal(p.data.themeId,'green')
  assert.equal(wx.getStorageSync('deci.ui.appearance').themeId,'green');assert.equal(p.data.themeSaving,false)
 }finally{api.put=original.put;if(original.image)wx.getImageInfo=original.image;else delete wx.getImageInfo}
})
test('leaving during scene preparation does not start a preference write later',async()=>{
 const original={put:api.put,image:wx.getImageInfo};let release,writes=0
 const p=page();wx.getImageInfo=opts=>{release=()=>opts.success({})};api.put=async()=>{writes++}
 try{
  const save=appearance.setPreference(p,'light','night');p.appearanceVisible=false;release();await save
  assert.equal(writes,0);assert.equal(p.data.themeId,'green')
 }finally{api.put=original.put;if(original.image)wx.getImageInfo=original.image;else delete wx.getImageInfo}
})
test('switching day to night refreshes the painted tab bar immediately',()=>{
 const p=page(),items=[]
 p.route='pages/home/home';p.getTabBar=()=>({syncAppearance:(t,night)=>items.push(appearance.tabPresentation(t,night))})
 appearance.paint(p,{themeId:'green',light:'day'});appearance.paint(p,{themeId:'green',light:'night'})
 assert.deepEqual(items.map(i=>i.tabNight),[false,true])
 assert.notEqual(items[0].tabPalette,items[1].tabPalette)
})

test('each cartoon world persists and restores its palette across pages and the tab bar',async()=>{
 const original=api.put
 api.put=async(_path,prefs)=>prefs
 try{
  const p=page()
  for(const theme of appearance.themes)for(const light of ['day','night']){
   await appearance.setPreference(p,'themeId',theme.id)
   await appearance.setPreference(p,'light',light)
   const next=page();appearance.paint(next,wx.getStorageSync('deci.ui.appearance'))
   assert.equal(next.data.themeId,theme.id);assert.equal(next.data.canvas,theme[light].bg)
   assert(next.data.palette.includes('--sky:'+theme[light].sky))
   assert.equal(next.data.themeMotto,theme.motto)
   assert.equal(next.data.themeArtId,'green') // Shared approved character assets, no fabricated image paths.
   assert.equal(appearance.tabPresentation(theme,light==='night').tabTheme,theme.id)
  }
 }finally{api.put=original}
})
