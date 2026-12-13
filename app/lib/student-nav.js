const home='/pages/home/home'
const profile='/pages/profile/profile'
const library='/pages/library/library'
const mall='/pages/mall/mall'
const pages={
  'pages/home/home':['得词',home],
  'pages/library/library':['词库',home],
  'pages/spaced-review/spaced-review':['复习计划',library],
  'pages/profile/profile':['我的',home],
  'pages/station/station':['伙伴',home],
  'pages/garden/garden':['小得农场','/pages/station/station'],
  'pages/inbox/inbox':['站内消息',profile],
  'pages/settings/settings':['设置',profile],
  'pages/operations/operations':['内容运营',profile],
  'pages/account/account':['账户与服务',profile],
  'pages/rank/rank':['学习记录',profile],
  'pages/desk-pk/desk-pk':['同桌 PK',home],
  'pages/referral/referral':['邀请伙伴',home],
  'pages/dictionary/dictionary':['词典',library],
  'pages/notebook/notebook':['发现手册',profile],
  'pages/clinic/clinic':['错词处方','/pages/shop/shop'],
  'pages/route/route':['闯关地图',home],
  'pages/course-route/course-route':['教材闯关',home],
  'pages/course-games/course-games':['闯关任务',home],
  'pages/course-content/course-content':['教材内容','/pages/course-route/course-route?view=map'],
  'pages/course-review/course-review':['复习巩固','/pages/course-route/course-route'],
  'pages/training/training':['教材闯关',home],
  'pages/shop/shop':['金币小铺',mall],
  'pages/mall/mall':['探险补给商店',home],
  'pages/mall/detail':['商城详情',mall],
  'pages/daily/daily':['每日挑战赛',home],
  'pages/lottery/lottery':['今日福利',home],
  'pages/play/play':['单词挑战',home],
}
const bottomTabs=new Set([home,library,'/pages/station/station'])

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
    case 'pages/settings/settings':return d.materialPreviewOpen?'教材预览':q.view==='appearance'?'外观与动效':q.view==='material'?'当前教材':defaultTitle
    case 'pages/course-route/course-route':return d.bookMenu?'选择教材':d.missionOpen?(d.task==='trial'?'游戏体验':'选择玩法'):q.view==='map'&&!d.playing?'教材地图':defaultTitle
    case 'pages/training/training':return d.unitPickerOpen?'选择单元':q.view==='reviews'?'错词补练与复测':q.mode==='free'?'自由训练':defaultTitle
    case 'pages/shop/shop':return q.view==='ledger'?'金币收支明细':defaultTitle
    case 'pages/daily/daily':return q.view==='leaderboard'&&d.panel==='boards'?'排行榜':defaultTitle
    case 'pages/dictionary/dictionary':return q.id?'词条详情':q.book?'教材词表':q.view==='words'?(q.slug?'词书词表':'查词'):defaultTitle
    case 'pages/account/account':
    case 'pages/mall/detail':
    case 'pages/play/play':return d.title||defaultTitle
    case 'pages/desk-pk/desk-pk':return d.report&&!d.match&&!d.invitation?'闯关战报':defaultTitle
    case 'gameplay/writing-desk/writing-desk':return d.resultView?'本轮结算':defaultTitle
    default:return defaultTitle
  }
}
function state(page,layout=page.studentNavLayout||readGeometry()){
  const entry=pages[page.route]
  if(!entry&&!page.gameNavTitle)return null
  const station=page.route==='pages/station/station'
  return {...layout,title:currentTitle(page,entry?.[0]||page.gameNavTitle),home:page.route==='pages/home/home',back:!bottomTabs.has('/'+page.route)||station&&!!(page.data?.session||page.data?.result),station}
}
function refresh(page,measure=false){
  if(measure)page.studentNavLayout=readGeometry()
  const nav=state(page)
  const was=page.data.studentNav
  if(nav&&(!was||Object.keys(nav).some(key=>nav[key]!==was[key])))page.setData({studentNav:nav})
}
function back(page){
  if(page.data.authOpen){if(page.data.authPolicy)page.closeAuthPolicy();else page.closeAuth();return}
  if(page.route==='pages/course-route/course-route'&&page.data.rulesOpen)return page.closeRules()
  if(page.route==='pages/course-games/course-games'&&page.data.pkOpen)return page.closePk()
  if(page.data.materialPreviewOpen){page.closeMaterialPreview();return}
  if(page.route==='pages/course-route/course-route'&&page.data.bookMenu&&!page.data.practicePicker){if(!page.data.busy)page.closeBookMenu();return}
  if(page.data.unitPickerOpen){page.closeUnitPicker();return}
  if(page.studentBackBusy||!page.data.studentNav?.back)return
  if(page.route==='pages/route/route'&&page.data.gapPanel){
    page.closeGap();refresh(page);return
  }
  if(page.route==='pages/training/training'&&page.data.optionsOpen)return page.closeOptions()
  if(page.route==='pages/station/station'&&page.data.session)return page.exitSession()
  if(page.route==='pages/station/station'&&page.data.result)return page.clearResult()
  if(page.route==='pages/mall/detail'&&page.data.busy)return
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
