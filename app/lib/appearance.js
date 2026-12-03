const studentNav=require('./student-nav')
const themes = [
  {
    id:'green', name:'林间奶油', place:'温暖森林 · 轻柔陪伴', countryCode:'gb', swatch:'#E6B756', deep:'#1e4d37', mid:'#65976e',
    day:{bg:'#F6F2E8',ink:'#203A30',muted:'#5e6d5e',line:'#E4DECF',tint:'#E8EEDC',accent:'#28664A',warm:'#F5E7BE',cool:'#DEEBDF',paper:'#FFFCF5'},
    night:{bg:'#182A24',ink:'#F3F4E8',muted:'#BED0BF',line:'#3B5447',tint:'#2B483A',accent:'#A4D8B3',warm:'#4D4127',cool:'#2B4941',paper:'#243B31'}
  },
  {
    id:'blue', name:'晴空海盐', place:'清新海岸 · 一起探索', countryCode:'au', swatch:'#F0BF84', deep:'#215674', mid:'#5791ac',
    day:{bg:'#F0F5F9',ink:'#233C54',muted:'#597182',line:'#D7E4EC',tint:'#E1EFF7',accent:'#276B9B',warm:'#F8E4C9',cool:'#DDEFE7',paper:'#FAFDFF'},
    night:{bg:'#172736',ink:'#EDF3F7',muted:'#B9CCD8',line:'#385466',tint:'#2B485C',accent:'#9DCDEE',warm:'#4F4436',cool:'#2F514C',paper:'#223B4D'}
  },
  {
    id:'pink', name:'莓果星夜', place:'柔和暮光 · 收藏小进步', countryCode:'sg', swatch:'#E5C68C', deep:'#624369', mid:'#a683aa',
    day:{bg:'#F5F1F8',ink:'#413448',muted:'#75677D',line:'#E6DDEB',tint:'#EEE5F3',accent:'#795780',warm:'#F6E6C9',cool:'#F2DFE7',paper:'#FEFBFF'},
    night:{bg:'#261F30',ink:'#F8F0FA',muted:'#CDBDD5',line:'#51435D',tint:'#493951',accent:'#D0B9E0',warm:'#51432F',cool:'#523B4C',paper:'#372D43'}
  }
].map(t=>({...t,scene:'/assets/themes/'+t.id+'-day.jpg',nightScene:'/assets/themes/'+t.id+'-night.jpg'}))
const tabNames=['home','library','station','profile']
function paintTabs(page,country,night){
  const signature=country+(night?'-night':'')
  if(!wx.setTabBarItem||page.tabCountry===signature||!tabNames.some(name=>page.route==='pages/'+name+'/'+name))return
  page.tabCountry=signature
  tabNames.forEach((name,index)=>{
    const path='assets/skins/'+country+'/'+name+(night?'-night':'')
    wx.setTabBarItem({index,iconPath:path+'-idle.png',selectedIconPath:path+'.png',
      fail(){if(page.tabCountry===signature)page.tabCountry=null}})
  })
}
function paint(page,prefs={}) {
  const t=themes.find(x=>x.id===prefs.themeId)||themes[0]
  const night=prefs.light==='night'
  const palette=night?t.night:t.day
  const {bg,accent}=palette
  const paper=palette.paper||'#ffffff'
  const nav=studentNav.state(page)
  const vars={...palette,paper,on:night?bg:'#ffffff',deep:t.deep,mid:t.mid,swatch:t.swatch,...(nav?{'student-nav-height':nav.height+'px'}:{})}
  const colors=Object.keys(vars).map(k=>'--'+k+':'+vars[k]).join(';')
  page.setData({themeId:t.id,skinScene:night?t.nightScene:t.scene,skinPlace:t.place,skinCountry:t.countryCode,skinIcons:'/assets/skins/'+t.countryCode+'/',uiIcons:'/assets/ui/'+t.id+'/',light:night?'night':'day',palette:colors,canvas:bg,accent,night,motion:prefs.motion||'full',themeName:t.name})
  paintTabs(page,t.countryCode,night)
  if(wx.setNavigationBarColor)wx.setNavigationBarColor({frontColor:night?'#ffffff':'#000000',backgroundColor:bg,fail(){}})
  if(wx.setBackgroundColor)wx.setBackgroundColor({backgroundColor:bg})
  if(wx.setTabBarStyle)wx.setTabBarStyle({backgroundColor:paper,color:vars.muted,selectedColor:accent,borderStyle:night?'white':'black',fail(){}})
}
function remember(page,prefs){
  const appearance={themeId:prefs.theme,light:prefs.light,motion:prefs.motion}
  wx.setStorageSync('deci.ui.appearance',appearance)
  paint(page,appearance)
}
async function setPreference(page,field,value){
  if(!['themeId','light','motion'].includes(field))throw new Error('请选择有效的外观设置')
  if(field==='themeId'&&!themes.some(t=>t.id===value)||field==='light'&&!['day','night'].includes(value)||field==='motion'&&!['full','quiet'].includes(value))throw new Error('请选择有效的外观设置')
  const change={theme:page.data.themeId,light:page.data.light,motion:page.data.motion}
  change[field==='themeId'?'theme':field]=value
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
  const load=config.onLoad,show=config.onShow,hide=config.onHide
  config.studentBack=function(){return studentNav.back(this)}
  config.onLoad=function(q){this.studentNavLayout=studentNav.readGeometry();paint(this,wx.getStorageSync('deci.ui.appearance')||{});if(load)load.call(this,q||{});studentNav.refresh(this)}
  config.onShow=function(){this.appearanceVisible=true;this.tabCountry=null;this.studentBackBusy=false;this.studentNavLayout=studentNav.readGeometry();paint(this,wx.getStorageSync('deci.ui.appearance')||{});studentNav.refresh(this);if(show)return show.call(this)}
  config.onHide=function(){this.appearanceVisible=false;if(hide)return hide.call(this)}
  Page(config)
}
module.exports={themes,paint,remember,setPreference,register}
