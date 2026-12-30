const {image}=require('./image-assets')
const studentNav=require('./student-nav')
const design=require('./design-system')
const {collections,shopSkins}=require('./theme-palettes')
const themes=collections.map(({id,name,motto,symbol,day,night})=>({
    id,name,motto,symbol,place:'得词 · 闯词关',countryCode:'gb',swatch:day.key,
    deep:design.day.hero,mid:design.day.heroMid,shape:design.shape,control:design.control,lift:design.lift,
    day,night
  })).map(t=>({...t,
  scene:image('/assets/themes/green-day.jpg'),nightScene:image('/assets/themes/green-night.jpg'),
  shopArt:image('/assets/themes/green-shop.jpg'),shelfArt:image('/assets/themes/green-shelf.jpg'),
  counterArt:image('/assets/themes/green-counter.jpg'),resultArt:image('/gameplay/assets/themes/green-result-stage.jpg')
}))
const tabNames=['home','library','station']
function tabPresentation(theme,night){
  const p=night?theme.night:theme.day
  const tabPalette=Object.entries({paper:p.paper,line:p.line,ink:p.muted,active:p.tint,on:p.accent,mark:p.sun,shape:p['radius-control'],font:p['font-ui'],edge:p.edge})
    .map(([name,value])=>'--tab-'+name+':'+value).join(';')
  return {tabTheme:theme.id,tabNight:night,tabPalette,tabSky:!night&&!theme.shopTheme}
}
function paintTabs(page,theme,night){
  if(!tabNames.some(name=>page.route==='pages/'+name+'/'+name))return false
  const custom=page.getTabBar?.()
  if(custom?.syncAppearance){custom.syncAppearance(theme,night,page.route);require('./page-overlay').sync(page);return true}
  return false
}
function activeTheme(prefs={}) {
  const base=themes.find(t=>t.id===(prefs.themeId||prefs.theme))||themes[0]
  const shopTheme=prefs.shopTheme==='nightfall'&&!(prefs.shopThemeUntil>Date.now()/1000)?'':prefs.shopTheme
  const skin=Object.prototype.hasOwnProperty.call(shopSkins,shopTheme)?shopSkins[shopTheme]:null
  return skin?{...base,shopTheme,name:skin.name,swatch:skin.day.key,day:{...base.day,...skin.day},night:{...base.night,...skin.night}}:base
}
function paint(page,prefs={}) {
  const t=activeTheme(prefs)
  const night=prefs.light==='night'
  const palette=night?t.night:t.day
  const {bg,accent}=palette
  const paper=palette.paper||'#ffffff'
  const nav=studentNav.state(page)
  const vars={...palette,...require('./student-typography').typography(page.route),paper,on:palette.keyInk,deep:palette.hero,mid:palette.heroMid,swatch:t.swatch,'surface-shadow':palette.shadow,
    'card-shape':t.shape,'control-shape':t.control,'control-lift':t.lift}
  const colors=Object.keys(vars).map(k=>'--'+k+':'+vars[k]).join(';')+(nav?';'+studentNav.heightStyle(nav):'')
  const motion=prefs.motion||'full'
  if(page.data.palette!==colors||page.data.motion!==motion||page.data.themeId!==t.id||
     page.data.night!==night||page.data.shopTheme!==(t.shopTheme||'')){
    page.setData({themeId:t.id,shopTheme:t.shopTheme||'',themeMotto:t.motto,themeSymbol:t.symbol,themeArtId:'green',skinScene:night?t.nightScene:t.scene,skinPlace:t.place,skinCountry:t.countryCode,uiIcons:'/assets/ui/green/',themeShopArt:t.shopArt,themeShelfArt:t.shelfArt,themeCounterArt:t.counterArt,themeResultArt:t.resultArt,light:night?'night':'day',palette:colors,canvas:bg,accent,night,motion,themeName:t.name})
  }
  const customTab=paintTabs(page,t,night)
  if(wx.setNavigationBarColor)wx.setNavigationBarColor({frontColor:night?'#ffffff':'#000000',backgroundColor:bg,fail(){}})
  if(wx.setBackgroundColor)wx.setBackgroundColor({backgroundColor:bg})
  if(!customTab&&wx.setTabBarStyle)wx.setTabBarStyle({backgroundColor:paper,color:vars.muted,selectedColor:accent,borderStyle:night?'white':'black',fail(){}})
}
function remember(page,prefs,me){
  const previous=wx.getStorageSync('deci.ui.appearance')||{}
  const appearance={themeId:(themes.find(t=>t.id===(prefs.theme||prefs.themeId))||themes[0]).id,light:prefs.light,motion:prefs.motion,
    shopTheme:me?me.shop_looks?.theme||'':previous.shopTheme||'',
    shopThemeUntil:me?me.member_until||0:previous.shopThemeUntil||0}
  wx.setStorageSync('deci.ui.appearance',appearance)
  paint(page,appearance)
}
async function setPreference(page,field,value){
  if(page.data.themeSaving)return
  if(!['themeId','light','motion'].includes(field))throw new Error('请选择有效的外观设置')
  if(field==='themeId'&&!themes.some(t=>t.id===value)||field==='light'&&!['day','night'].includes(value)||field==='motion'&&!['full','quiet'].includes(value))throw new Error('请选择有效的外观设置')
  const change={theme:page.data.themeId,light:page.data.light,motion:page.data.motion}
  change[field==='themeId'?'theme':field]=value
  // Guests can switch display mode locally without starting a login flow.
  if(field==='light'&&page.data.me===null)return remember(page,change)
  page.setData({themeSaving:true})
  try{
    const target=themes.find(t=>t.id===change.theme)||themes[0]
    const src=change.light==='night'?target.nightScene:target.scene
    if(wx.getImageInfo)await new Promise((resolve,reject)=>wx.getImageInfo({src,success:resolve,fail:()=>reject(new Error('主题图片暂未准备好，请重试'))}))
    if(page.disposed||page.appearanceVisible===false)return
    const prefs=await require('./api').put('/me/preferences',change)
    if(!page.disposed)remember(page,prefs)
  }finally{if(!page.disposed)page.setData({themeSaving:false})}
}
function register(config){
  require('./auth-sheet').attach(config)
  const load=config.onLoad,show=config.onShow,hide=config.onHide,ready=config.onReady,resize=config.onResize
  config.studentBack=function(){return studentNav.back(this)}
  if(!config.openHomeProfile)config.openHomeProfile=function(){
    if(this.data.guestPreview||this.data.guest){this.openSignin();return}
    wx.navigateTo({url:'/pages/profile/profile'})
  }
  config.onLoad=function(q){this.studentNavLayout=studentNav.readGeometry();paint(this,wx.getStorageSync('deci.ui.appearance')||{});if(load)load.call(this,q||{});studentNav.refresh(this)}
  config.onShow=function(){this.appearanceVisible=true;this.tabCountry=null;studentNav.shown(this);this.studentNavLayout=studentNav.readGeometry();paint(this,wx.getStorageSync('deci.ui.appearance')||{});studentNav.refresh(this);if(this.route==='pages/home/home'&&getApp()?.globalData?.authRequested){delete getApp().globalData.authRequested;this.openSignin()}if(show)return show.call(this)}
  config.onHide=function(){this.appearanceVisible=false;if(hide)return hide.call(this)}
  config.onReady=function(){studentNav.refresh(this,true);return ready?.call(this)}
  config.onResize=function(event){
    studentNav.refresh(this,true,event?.size)
    return resize?.call(this,event)
  }
  Page(config)
}
module.exports={themes,activeTheme,paint,remember,setPreference,register,tabPresentation}
