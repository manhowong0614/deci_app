const themes = [
  {
    id:'green', name:'英国 · 伦敦', place:'London', countryCode:'gb', swatch:'#78cfa3', deep:'#256548', mid:'#4d8a64',
    day:{bg:'#f7faf3',ink:'#202f2a',muted:'#516459',line:'#dfe9dd',tint:'#def5d9',accent:'#216a4d',warm:'#ffe2a0',cool:'#e7e3ff',paper:'#ffffff'},
    night:{bg:'#172520',ink:'#f3f6ef',muted:'#bfccc2',line:'#394d42',tint:'#2a4939',accent:'#94dfb1',warm:'#58482b',cool:'#39374e',paper:'#22332b'}
  },
  {
    id:'blue', name:'澳大利亚 · 悉尼', place:'Sydney', countryCode:'au', swatch:'#82bafa', deep:'#354c84', mid:'#4e78aa',
    day:{bg:'#f3f6ff',ink:'#273047',muted:'#56637b',line:'#dde4f2',tint:'#dbeaff',accent:'#355eab',warm:'#ffe3b6',cool:'#d9f2ef',paper:'#ffffff'},
    night:{bg:'#192131',ink:'#edf2ff',muted:'#b8c6df',line:'#37455d',tint:'#2e4260',accent:'#a6c8ff',warm:'#544530',cool:'#26484a',paper:'#252e40'}
  },
  {
    id:'orange', name:'美国 · 大峡谷', place:'Grand Canyon', countryCode:'us', swatch:'#ffb36a', deep:'#855233', mid:'#ba7544',
    day:{bg:'#fff8f0',ink:'#3c3029',muted:'#735f51',line:'#f0e3d6',tint:'#ffdfb9',accent:'#954925',warm:'#fbd4d7',cool:'#e1ebd1',paper:'#ffffff'},
    night:{bg:'#2c221d',ink:'#fff4e9',muted:'#d8c3b4',line:'#544339',tint:'#593d2d',accent:'#ffc195',warm:'#55363e',cool:'#354535',paper:'#392d26'}
  },
  {
    id:'pink', name:'新加坡 · 滨海湾', place:'Marina Bay', countryCode:'sg', swatch:'#f8a5be', deep:'#87425e', mid:'#b16688',
    day:{bg:'#fff5f8',ink:'#3b2932',muted:'#755968',line:'#f0dfe6',tint:'#ffdfeb',accent:'#993b64',warm:'#ffe5ac',cool:'#e7dfff',paper:'#ffffff'},
    night:{bg:'#2b202a',ink:'#fff1f7',muted:'#d9bdcd',line:'#53424d',tint:'#543247',accent:'#ffb2ce',warm:'#52482f',cool:'#40374f',paper:'#392b37'}
  }
].map(t=>({...t,scene:'/assets/skins/'+t.countryCode+'.jpg'}))
const tabNames=['home','library','rank','profile']
function paintTabs(page,country){
  if(!wx.setTabBarItem||page.tabCountry===country||!tabNames.some(name=>page.route==='pages/'+name+'/'+name))return
  page.tabCountry=country
  tabNames.forEach((name,index)=>{
    const path='assets/skins/'+country+'/'+name
    wx.setTabBarItem({index,iconPath:path+'-idle.png',selectedIconPath:path+'.png',
      fail(){if(page.tabCountry===country)page.tabCountry=null}})
  })
}
function paint(page,prefs={}) {
  const t=themes.find(x=>x.id===prefs.themeId)||themes[0]
  const night=prefs.light==='night'
  const palette=night?t.night:t.day
  const {bg,accent}=palette
  const paper=palette.paper||'#ffffff'
  const vars={...palette,paper,on:night?bg:'#ffffff',deep:t.deep,mid:t.mid,swatch:t.swatch}
  const colors=Object.keys(vars).map(k=>'--'+k+':'+vars[k]).join(';')
  page.setData({themeId:t.id,skinScene:t.scene,skinPlace:t.place,skinCountry:t.countryCode,skinIcons:'/assets/skins/'+t.countryCode+'/',light:night?'night':'day',palette:colors,canvas:bg,accent,night,motion:prefs.motion||'full',themeName:t.name})
  paintTabs(page,t.countryCode)
  if(wx.setNavigationBarColor)wx.setNavigationBarColor({frontColor:night?'#ffffff':'#000000',backgroundColor:bg})
  if(wx.setBackgroundColor)wx.setBackgroundColor({backgroundColor:bg})
  if(wx.setTabBarStyle)wx.setTabBarStyle({backgroundColor:paper,color:vars.muted,selectedColor:accent,borderStyle:night?'white':'black',fail(){}})
}
function remember(page,prefs){
  const appearance={themeId:prefs.theme,light:prefs.light,motion:prefs.motion}
  wx.setStorageSync('deci.ui.appearance',appearance)
  paint(page,appearance)
}
async function setPreference(page,field,value){
  const change={theme:page.data.themeId,light:page.data.light,motion:page.data.motion}
  change[field==='themeId'?'theme':field]=value
  const prefs=await require('./api').put('/me/preferences',change)
  remember(page,prefs)
}
function register(config){
  const load=config.onLoad,show=config.onShow
  config.onLoad=function(q){paint(this,wx.getStorageSync('deci.ui.appearance')||{});if(load)load.call(this,q||{})}
  config.onShow=function(){this.tabCountry=null;paint(this,wx.getStorageSync('deci.ui.appearance')||{});if(show)return show.call(this)}
  Page(config)
}
module.exports={themes,paint,remember,setPreference,register}
