const {image}=require('./image-assets')
const home='/pages/home/home'
const profile='/pages/profile/profile'
const library='/pages/library/library'
const mall='/pages/mall/mall'
const pages={
  'pages/home/home':['得词',home],
  'pages/home/classic':['更多活动',home],
  'pages/library/classic':['旧版学习记录',library],
  'core/me':['我的',home],
  'core/flow':['得词',home],
  'phonics/learn/home':['自然拼读',home],
  'phonics/learn/lesson':['短元音','/phonics/learn/home'],
  'phonics/learn/blend':['拆音合读','/phonics/learn/home'],
  'phonics/learn/listen':['听音辨词','/phonics/learn/home'],
  'phonics/learn/spell':['听音拼词','/phonics/learn/home'],
  'phonics/learn/speak':['跟读对比','/phonics/learn/home'],
  'phonics/learn/letters':['字母乐园','/phonics/learn/home'],
  'phonics/learn/finish':['练习小结','/phonics/learn/home'],
  'phonics/learn/log':['学习记录','/phonics/learn/home'],
  'pages/library/library':['词库',home],
  'pages/spaced-review/spaced-review':['复习计划',library],
  'pages/profile/profile':['我的',home],
  'pages/family/family':['我的进步',profile],
  'pages/family/versions':['切换版本',home],
  'pages/mall/privileges':['超级会员特权',profile],
  'pages/family/orders':['家庭订单','/pages/family/family?tab=parent'],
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
  'pages/course-games/course-games':['教材游戏',home],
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
const sectionIcons={
  library:'books','spaced-review':'calendar',profile:'profile',family:'friends',versions:'profile',orders:'shop',
  station:'friends',garden:'forest',inbox:'gift',settings:'settings',operations:'layout',account:'profile',
  rank:'trophy','desk-pk':'friends',referral:'friends',dictionary:'search',notebook:'review',clinic:'wrong',
  route:'books','course-route':'books','course-games':'trophy','course-content':'books','course-review':'review',
  training:'review',shop:'coin',mall:'shop',detail:'shop',privileges:'trophy',daily:'trophy',lottery:'gift',play:'review'
}
const bottomTabs=new Set([home,library,'/core/me'])

const positive=n=>Number.isFinite(n)&&n>0
function geometry(info={},menu){
  const width=info.windowWidth||info.screenWidth||375
  const origin=positive(info.screenTop)?info.screenTop:0
  const inset=n=>positive(n)&&n<=origin+128?Math.max(0,n-origin):0
  const safe=Math.max(inset(info.statusBarHeight),inset(info.safeArea?.top))
  // A simulator resize can update the two axes in different frames.
  // A stale left edge must never discard a usable capsule height.
  const h=menu?.height||(menu?.bottom-menu?.top)
  const top=menu?.top-origin
  const valid=top>=0&&top<=128&&h>=20&&h<=48
  // Leave a 4px gap on either side of the capsule if the status bar is absent or stale.
  const status=Math.ceil(valid?Math.max(safe,top-4):safe||(origin?0:54))
  const body=valid?Math.ceil(Math.max(44,h+2*(top-status),top+h+4-status)):44
  const left=menu?.left
  const reserve=left>width/2&&left<width?Math.max(96,Math.ceil(width-left+8)):104
  return {status,body,reserve,height:status+body}
}
function windowMetrics(size={}){
  let info={},menu
  try{info=wx.getWindowInfo()||{}}catch{}
  try{menu=wx.getMenuButtonBoundingClientRect()}catch{}
  if(!positive(info.windowWidth)||!positive(info.windowHeight)||!positive(info.statusBarHeight)||!info.safeArea){
    try{
      const legacy=wx.getSystemInfoSync()||{}
      info={...legacy,...info,safeArea:info.safeArea||legacy.safeArea,
        statusBarHeight:Math.max(info.statusBarHeight||0,legacy.statusBarHeight||0)}
    }catch{}
  }
  const width=size.windowWidth||info.windowWidth||info.screenWidth
  const height=size.windowHeight||info.windowHeight||info.screenHeight
  const nav=geometry({...info,windowWidth:width},menu)
  const bottom=info.safeArea?.bottom,screenHeight=info.screenHeight||height
  const safeBottom=positive(bottom)&&positive(screenHeight)&&bottom<=screenHeight?
    Math.min(64,screenHeight-bottom,Math.max(0,(info.screenTop||0)+(height||screenHeight)-bottom)):0
  return {width,height,nav,bottom:safeBottom,menuLeft:menu?.left}
}
function readGeometry(size){return windowMetrics(size).nav}
function heightStyle(nav){
  return '--student-nav-height:'+nav.height+'px;--student-nav-height:max('+nav.height+'px,calc(env(safe-area-inset-top,0px) + '+nav.body+'px))'
}
function currentTitle(page,defaultTitle){
  const d=page.data||{},q=page.query||{}
  switch(page.route){
    case 'phonics/learn/lesson':return d.fromBook?'教材拼读':defaultTitle
    case 'pages/settings/settings':return d.materialPreviewOpen?'教材预览':q.view==='appearance'?'外观与动效':q.view==='material'?'当前教材':defaultTitle
    case 'pages/course-route/course-route':return d.bookMenu?'选择教材':d.missionOpen?(d.task==='trial'?'游戏体验':'选择玩法'):q.view==='map'&&!d.playing?'教材地图':defaultTitle
    case 'pages/training/training':return d.unitPickerOpen?'选择单元':q.view==='reviews'?'错词补练与复测':q.mode==='free'?'自由训练':defaultTitle
    case 'pages/shop/shop':return q.view==='ledger'?'金币收支明细':'金币兑换'
    case 'pages/daily/daily':return q.view==='leaderboard'&&d.panel==='boards'?'排行榜':defaultTitle
    case 'pages/dictionary/dictionary':return q.id?'词条详情':q.book?'教材词表':q.view==='words'?(q.slug?'词书词表':'搜单词'):defaultTitle
    case 'pages/account/account':
    case 'pages/family/family':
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
  const workspace=page.route==='pages/family/family'&&page.data.workspace
  const section=(page.route||'').split('/').pop()
  const icon=page.query?.view==='plus'?'trophy':sectionIcons[section]||''
  // Included WXML inherits the host page's WXS names. Resolve shared artwork here.
  const artwork={
    icon:icon?image('/assets/lobby/'+icon+'.svg'):'',
    canopy:icon?image('/assets/themes/pet-lobby.jpg'):'',
    backIcon:image('/assets/sky/back.png'),
    avatar:image('/assets/brand/xiaode-avatar.png'),
    retry:image('/assets/lobby/replay.svg')
  }
  return {...layout,...artwork,title:currentTitle(page,entry?.[0]||page.gameNavTitle),home:page.route==='pages/home/home',back:!workspace&&(!bottomTabs.has('/'+page.route)||station&&!!(page.data?.session||page.data?.result)),station}
}
function refresh(page,measure=false,size){
  if(measure)page.studentNavLayout=readGeometry(size)
  const nav=state(page)
  const was=page.data.studentNav
  if(!nav||was&&!Object.keys(nav).some(key=>nav[key]!==was[key]))return
  const patch={studentNav:nav}
  if(page.data.palette&&(!was||nav.height!==was.height||nav.body!==was.body)){
    patch.palette=page.data.palette.split(';').filter(x=>!x.startsWith('--student-nav-height:')).concat(heightStyle(nav)).join(';')
  }
  page.setData(patch)
}
function stack(){
  return typeof getCurrentPages==='function'?getCurrentPages():[]
}
function pending(page){
  return page.studentBackBusy||page.openingPage||page.disposed||page.appearanceVisible===false||page.guideDisposed||page.guideVisible===false
}
function shown(page){
  page.studentBackBusy=false
  page.openingPage=false
}
// Keep the lock until the source is shown again. A successful API callback
// can arrive before the outgoing page stops receiving taps.
function open(page,url,onFail){
  if(pending(page))return
  page.openingPage=true
  wx.navigateTo({url,fail:err=>{
    page.openingPage=false
    if(onFail)return onFail(err)
    wx.showToast?.({title:'暂时无法打开，请重试',icon:'none'})
  }})
}
function membership(page,from){
  const previous=stack().slice(-2,-1)[0]
  if(previous?.route==='pages/mall/detail'&&previous.data?.view==='plus')return leave(page)
  return open(page,'/pages/mall/detail?view=plus'+(from?'&from='+encodeURIComponent(from):''))
}
function parent(page){
  if(page.route==='pages/mall/detail'){
    const from=page.query?.from
    if(from==='profile')return profile
    if(from==='report')return '/pages/account/account?view=member'
    if(from==='practice'||from==='formal')return '/pages/course-games/course-games'
    if(from==='match')return '/gameplay/word-match/word-match?mode=textbook'
  }
  return pages[page.route]?.[1]||home
}
function leave(page,target=parent(page),onFail){
  if(pending(page))return
  const history=stack()
  const top=history[history.length-1]
  if(top?.route&&page.route&&top.route!==page.route)return
  page.studentBackBusy=true
  const fail=err=>{
    page.studentBackBusy=false
    if(pending(page))return
    if(onFail)return onFail(err)
    wx.showToast?.({title:'暂时无法返回，请重试',icon:'none'})
  }
  // Never replace a detail with a fresh copy of its parent on a failed pop.
  // Only a page opened without a previous entry needs a fallback destination.
  if((history.length>1||typeof getCurrentPages!=='function')&&wx.navigateBack){
    wx.navigateBack({delta:1,fail})
  }else if(bottomTabs.has(target)){
    wx.switchTab({url:target,fail})
  }else{
    wx.redirectTo({url:target,fail})
  }
}
function back(page){
  if(pending(page))return
  if(page.data.learningDialog)return page.dismissDialog()
  if(page.route==='pages/play/play'||page.route==='pages/route/route'){
    const preview=page.selectAllComponents?.('.word-preview-layer')?.find(item=>item.data.open)
    if(preview)return preview.close()
  }
  if(page.data.authOpen){if(page.data.authPolicy)page.closeAuthPolicy();else page.closeAuth();return}
  if(page.data.inviteOpen)return page.closeInvite()
  if(page.data.nightPrompt)return page.dismissNightPrompt()
  if(page.route==='pages/home/classic'&&page.data.moreOpen)return page.closeMore()
  if(page.data.checkInOpen)return page.closeCheckIn()
  if(page.data.guideCard?.dismissible)return page.guideCancel()
  if(page.data.gameTip)return page.closeGameTip()
  if(page.data.awardOpen)return page.closeAward()
  if(page.data.certificateOpen)return page.closeCertificate()
  if(page.data.matchWordsOpen)return page.closeMatchWords()
  if(page.data.wordsOpen)return page.closeWords()
  if(page.data.celebrationOpen)return page.reviewResult()
  if(page.route==='phonics/learn/home'&&page.data.filter)return page.closeFilter()
  if(page.route==='pages/daily/daily'&&page.data.sheet)return page.closeSheet()
  if(page.route==='pages/garden/garden'&&page.data.plotOpen)return page.closePlot()
  if(page.route==='pages/course-route/course-route'&&page.data.rulesOpen)return page.closeRules()
  if(page.route==='pages/course-games/course-games'&&page.data.pkOpen)return page.closePk()
  if(page.data.materialPreviewOpen){page.closeMaterialPreview();return}
  if(page.route==='pages/course-route/course-route'){
    if(page.data.bookMenu&&!page.data.practicePicker&&!page.directPicker){if(!page.data.busy)page.closeBookMenu();return}
    if(!page.data.bookMenu&&page.data.playing)return page.showMap()
    if(!page.data.bookMenu&&page.data.missionOpen)return page.closeMissions()
  }
  if(page.route==='pages/course-review/course-review'&&page.data.round)return page.dashboard()
  if(page.data.unitPickerOpen){page.closeUnitPicker();return}
  if(page.route==='gameplay/word-match/word-match')return page.data.gardenPractice?page.returnGarden():leave(page)
  if(!page.data.studentNav?.back)return
  if(page.route==='pages/route/route'&&page.data.gapPanel){
    page.closeGap();refresh(page);return
  }
  if(page.route==='pages/training/training'&&page.data.optionsOpen)return page.closeOptions()
  if(page.route==='pages/station/station'&&page.data.session)return page.exitSession()
  if(page.route==='pages/station/station'&&page.data.result)return page.clearResult()
  if(page.route==='pages/mall/detail'){
    if(page.data.busy)return
    if(page.data.codeOpen)return page.toggleCode()
  }
  return leave(page)
}
module.exports={geometry,windowMetrics,readGeometry,heightStyle,state,refresh,shown,open,membership,leave,back}
