const home='/pages/home/home'
const profile='/pages/profile/profile'
const library='/pages/library/library'
const pages={
  'pages/home/home':['栗栗闯词关',home],
  'pages/library/library':['词库',home],
  'pages/profile/profile':['我的',home],
  'pages/station/station':['动物驿站',home],
  'pages/settings/settings':['设置',profile],
  'pages/account/account':['账户与服务',profile],
  'pages/signin/signin':['微信登录',home],
  'pages/rank/rank':['挑战战绩',profile],
  'pages/friends/friends':['好友对战',profile],
  'pages/dictionary/dictionary':['词典',library],
  'pages/notebook/notebook':['发现手册',profile],
  'pages/clinic/clinic':['错词处方','/pages/shop/shop'],
  'pages/route/route':['闯关地图',home],
  'pages/training/training':['教材闯关',home],
  'pages/shop/shop':['金币小铺',home],
  'pages/daily/daily':['每日挑战赛',home],
  'pages/lottery/lottery':['每日抽奖',home],
  'pages/play/play':['单词挑战',home],
  'pages/session/session':['动物挑战',home],
  'gameplay/session/session':['动物挑战',home]
}
const bottomTabs=new Set([home,profile,library,'/pages/station/station'])

function geometry(info={},menu){
  const status=Number.isFinite(info.statusBarHeight)&&info.statusBarHeight>=0&&info.statusBarHeight<=80?info.statusBarHeight:20
  const width=Number.isFinite(info.windowWidth)&&info.windowWidth>0?info.windowWidth:375
  const menuFits=menu&&Number.isFinite(menu.left)&&menu.left>width/2&&menu.left<width&&Number.isFinite(menu.top)&&menu.top>=status&&menu.top-status<=20&&Number.isFinite(menu.height)&&menu.height>=20&&menu.height<=44
  const body=menuFits?Math.max(44,menu.height+2*(menu.top-status)):44
  const reserve=menuFits?Math.ceil(width-menu.left+8):Math.min(104,Math.floor(width*.29))
  return {status,body,reserve,height:status+body}
}
function readGeometry(){
  let info,menu
  try{info=wx.getWindowInfo?.()||wx.getSystemInfoSync?.()}catch{}
  try{menu=wx.getMenuButtonBoundingClientRect?.()}catch{}
  return geometry(info,menu)
}
function currentTitle(page,defaultTitle){
  const d=page.data||{},q=page.query||{}
  switch(page.route){
    case 'pages/settings/settings':return q.view==='appearance'?'外观与动效':q.view==='material'?'当前教材':defaultTitle
    case 'pages/training/training':return q.view==='reviews'?'错词补练与复测':defaultTitle
    case 'pages/account/account':
    case 'pages/play/play':return d.title||defaultTitle
    case 'gameplay/session/session':return d.game?.name||defaultTitle
    default:return defaultTitle
  }
}
function state(page,layout=page.studentNavLayout||readGeometry()){
  const entry=pages[page.route]
  if(!entry)return null
  return {...layout,title:currentTitle(page,entry[0]),back:page.route!=='pages/home/home',station:page.route==='pages/station/station'}
}
function refresh(page,measure=false){
  if(measure)page.studentNavLayout=readGeometry()
  const nav=state(page)
  const was=page.data.studentNav
  if(nav&&(!was||Object.keys(nav).some(key=>nav[key]!==was[key])))page.setData({studentNav:nav})
}
function back(page){
  if(page.studentBackBusy||!page.data.studentNav?.back)return
  if(page.route==='pages/route/route'&&page.data.gapPanel){
    page.closeGap();refresh(page);return
  }
  if(page.route==='pages/training/training'&&page.data.optionsOpen)return page.closeOptions()
  if(page.route==='pages/station/station'&&page.data.session)return page.exitSession()
  if(page.route==='pages/station/station'&&page.data.result)return page.clearResult()
  if(page.route==='pages/signin/signin'&&page.data.busy)return
  const target=pages[page.route]?.[1]||home
  const clear=()=>{page.studentBackBusy=false}
  const fallback=()=>{
    if(bottomTabs.has(target)){wx.switchTab({url:target,complete:clear});return}
    wx.redirectTo({url:target,fail:()=>wx.switchTab({url:home,complete:clear}),complete:clear})
  }
  page.studentBackBusy=true
  const stack=typeof getCurrentPages==='function'?getCurrentPages():null
  if(wx.navigateBack&&(!Array.isArray(stack)||stack.length>1)){
    wx.navigateBack({delta:1,fail:fallback,success:clear});return
  }
  fallback()
}
module.exports={geometry,readGeometry,state,refresh,back}
