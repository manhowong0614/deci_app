const studentNav=require('../../lib/student-nav')
const {register,api}=require('../../lib/screen')
const published=require('../../lib/published-games'),overlay=require('../../lib/page-overlay'),personal=require('../../lib/personal')
const editor=require('../../lib/lobby-editor')
const {entries,moreActions}=require('../../lib/lobby-layout')
const progressKey=require('../../lib/phonics-progress-key')
const courseBooks=require('../../lib/course-books')
const versions=require('../../lib/versions')
const {image}=require('../../lib/image-assets')
const has=(record,key)=>Object.prototype.hasOwnProperty.call(record,key)
const {slogan:catchphrase}=require('../../lib/brand')
const pawAtlas=image('/assets/sky/home-icons.png')
const mascotArt=image('/assets/sky/xiaode-actions.png')
const shortcuts=(...ids)=>ids.map(id=>entries.find(e=>e.id===id))
function practiced(learner,book){
 if(!book)return []
 try{
  const saved=wx.getStorageSync(progressKey(learner,book))
  return Array.isArray(saved)?saved:[]
 }catch{return []}
}
register({
 data:{lobbyMode:true,layoutEditing:false,lobbyEntries:[],mascotArt,mascotAction:'',mascotDuration:0,catchphrase,openingGame:'',pawAtlas,guestPreview:true,me:null,balance:0,courseBook:null,courseProgress:null,checkInOpen:false,checkInBusy:false,checkInError:'',
  quickActions:shortcuts('dictionary','daily','garden'),dockActions:shortcuts('shop','tools','profile'),
  moreActions,moreOpen:false,phonicsSeen:0,nightGreeting:'',nightPrompt:false,nightError:false,themeSaving:false},
 onLoad(q){editor.init(this);this.restoreVersion=!q?.preview},
 switchVersion(){if(!this.data.layoutEditing)versions.open()},
 onReady(){
  editor.measure(this)
  // DevTools starts the main package first. Enter the game's subpackage by navigation.
  if(this.query?.preview&&api.coursePreviewEnabled()&&has(published.previews,this.query.preview))this.openGame(published.previews[this.query.preview])
 },
 onShow(){this.syncLobby()},
 syncLobby(){
  if(this.disposed||this.appearanceVisible===false||this.data.leavingHome)return
  editor.measure(this)
  overlay.sync(this)
  this.lobbyReady=true
  this.welcomeOnce()
  this.syncNightGreeting()
  this.refreshPhonics()
  this.refreshReviewBadge()
  this.refreshRewardBadges()
 },
 async refreshPhonics(){
  const book=this.data.courseBook?.id,learner=this.data.me?.learner_id
  const sequence=this.sequence,local=practiced(learner,book)
  this.setData({phonicsSeen:new Set(local).size})
  if(!learner||!book||this.data.freeLayout)return
  try{
   const state=await api.get('/me/phonics/'+encodeURIComponent(book))
   if(!this.appearanceVisible||this.disposed||this.sequence!==sequence||state.learner_id!==learner||!Array.isArray(state.words))return
   this.setData({phonicsSeen:new Set([...local,...state.words]).size})
  }catch{ /* Offline learners can still start with their local progress. */ }
 },
 openMore(){
  if(!this.data.layoutEditing&&!this.data.authOpen&&Date.now()>=(this.ignoreLobbyTapUntil||0))this.setData({moreOpen:true})
 },
 closeMore(){if(this.data.moreOpen)this.setData({moreOpen:false})},
 refreshRewardBadges(){
  if(!this.data.me)return
  const version=this.sequence,checkInVersion=this.checkInVersion
  const badge=(url,key)=>api.get(url).then(value=>{
   if(!this.appearanceVisible||this.disposed||this.sequence!==version)return
   if(key==='checkIn'&&(this.checkInVersion!==checkInVersion||this.data.checkInBusy))return
   this.setData({[key]:value})
  }).catch(()=>{}) // Opening either feature refreshes its own data.
  badge('/check-in/today','checkIn')
  badge('/lottery','lottery')
 },
 async retryHome(){
  if(this.data.loading||this.data.refreshing)return
  await this.reload()
  if(this.appearanceVisible&&!this.data.pageError&&!this.data.refreshError)this.syncLobby()
 },
 async refreshReviewBadge(){
  const sequence=this.sequence
  if(!this.data.me)return
  try{
   const plan=await api.get('/spaced-review')
   if(this.disposed||sequence!==this.sequence)return
   const reviewBadge=plan.active?'继续':plan.due>0?(plan.due>99?'99+':plan.due):''
   this.setData({reviewBadge})
  }catch{ /* The review shortcut still works when the count is unavailable. */ }
 },
 onResize(event){this.cancelLobbyDrag();editor.measure(this,event?.size)},
 onHide(){this.lobbyReady=false;this.stopNightGreeting();this.closeMore();this.cancelLobbyDrag();this.stopMascot();this.clearOpeningGame()},onUnload(){this.stopNightGreeting();this.stopMascot();this.clearOpeningGame()},
 ...editor.methods,
 ...require('./mascot'),
 ...require('./night'),
 async fetchView(){
  let courseSyncError=false
  const course=courseBooks.current({progress:1}).catch(()=>{courseSyncError=true;return null})
  let me;try{me=await api.get('/me')}catch(e){if(e.code!=='LOGIN_REQUIRED')throw e;return {guestPreview:true,me:null,avatarArt:'',avatarSymbol:'',balance:0,book:null,courseBook:courseBooks.guestSelection(),courseProgress:null,courseSyncError:false,bookTitle:'选择正在学的教材',checkIn:null,lottery:null,reviewBadge:'',phonicsSeen:0}}
  if(this.restoreVersion&&this.appearanceVisible){
   this.restoreVersion=false
   const version=versions.preference(me.learner_id)
   if(version!=='child'&&wx.reLaunch){
    wx.reLaunch({url:versions.url(version),fail:()=>{if(!this.disposed)this.reload()}})
    return {leavingHome:true}
   }
  }
  const sameLearner=this.data.me?.learner_id===me.learner_id
  const current=await course
  const courseBook=courseSyncError&&sameLearner?this.data.courseBook:current
  const avatar=personal.avatar(me.avatar)
  const progress=courseBook?.progress
  const courseProgress=progress?.total?{...progress,percent:Math.floor(100*progress.done/progress.total),left:progress.total-progress.done}:null
  return {leavingHome:false,guestPreview:false,me,avatarArt:me.avatar_url?api.resource(me.avatar_url):'',avatarSymbol:avatar.id==='kingfisher'?'':avatar.icon,
   balance:me.balance,balanceText:String(me.balance??0).replace(/\B(?=(\d{3})+(?!\d))/g,','),courseBook,courseProgress,courseSyncError,
   ...(sameLearner?{}:{checkIn:null,lottery:null,reviewBadge:''})}
 },
 openPhonics(){
  if(this.data.layoutEditing)return
  const id=this.data.courseBook?.id
  studentNav.open(this,'/phonics/learn/home'+(id?'?book='+encodeURIComponent(id):''))
 },
 continueCourse(){
  if(this.data.layoutEditing)return
  const url=this.data.courseBook?courseBooks.gamesPage:courseBooks.pickerPage
  studentNav.open(this,url,()=>wx.showToast({title:'学习页面没打开，请重试',icon:'none'}))
 },
 openCourseMap(){if(!this.data.layoutEditing)wx.navigateTo({url:courseBooks.mapPage})},
 openCoursePicker(){if(!this.data.layoutEditing)wx.navigateTo({url:courseBooks.pickerPage})},
 openGame(id){
  if(!has(published.entries,id))return false
  if(this.data.openingGame)return true
  const game=published.entries[id]
  const book=this.data.me?.source_book?.book_slug
  const url=book?`${game.route}&book=${encodeURIComponent(book)}`:game.route
  this.setData({openingGame:game.name},()=>{
   if(this.disposed||this.data.openingGame!==game.name)return
   this.openGameTimer=setTimeout(()=>wx.navigateTo({url,fail:()=>{
    if(this.disposed||this.data.openingGame!==game.name)return
    this.clearOpeningGame()
    wx.showToast({title:'游戏没打开，请重试',icon:'none'})
   }}),0)
  })
  return true
 },
 clearOpeningGame(){
  clearTimeout(this.openGameTimer)
  if(!this.disposed&&this.data.openingGame)this.setData({openingGame:''})
 },
 requireAccount(){if(this.data.me)return true;this.openSignin();return false},
 holdLobby(){},
 settings(){if(!this.data.layoutEditing)wx.navigateTo({url:'/pages/settings/settings'})},
 wallet(){if(this.requireAccount())studentNav.open(this,'/pages/mall/mall')},
 profile(){wx.navigateTo({url:'/pages/profile/profile'})},
 avatarFallback(){this.setData({avatarArt:''})},
 pawAtlasFallback(){if(this.data.pawAtlas)this.setData({pawAtlas:''})},
 dictionary(){wx.navigateTo({url:'/pages/dictionary/dictionary?view=words'})},
 review(){if(this.requireAccount())wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
 garden(){if(this.requireAccount())wx.navigateTo({url:'/pages/garden/garden'})},
 lottery(){if(this.requireAccount())wx.navigateTo({url:'/pages/lottery/lottery'})},
 records(){if(this.requireAccount())wx.navigateTo({url:'/pages/daily/daily?view=leaderboard&suggest='+Number(this.data.courseBook?.grade||0)})},
 contest(){if(!this.data.layoutEditing&&this.requireAccount())wx.navigateTo({url:'/pages/daily/daily?suggest='+Number(this.data.courseBook?.grade||0)})},
 async checkIn(){
  this.checkInVersion=(this.checkInVersion||0)+1
  if(!this.requireAccount())return
  this.setData({checkInOpen:true,checkInError:'',checkInBusy:true})
  try{
   const checkIn=await api.get('/check-in/today')
   if(!this.disposed)this.setData({checkIn})
  }catch(error){
   if(!this.disposed)this.setData({checkInError:error.message||'打卡进度加载失败，请重试。'})
  }finally{
   if(!this.disposed)this.setData({checkInBusy:false})
  }
 },
 closeCheckIn(){this.setData({checkInOpen:false})},
 checkInGo(){this.closeCheckIn();this.continueCourse()},
 checkInChallenge(){this.closeCheckIn();this.contest()},
 async claimCheckIn(){
  const {checkIn,checkInBusy}=this.data
  if(checkInBusy||checkIn?.state!=='ready')return
  this.setData({checkInBusy:true,checkInError:''})
  try{
   const reward=await api.post('/check-in/claim',{day:checkIn.day})
   if(this.disposed)return
   const streak=reward.streak_days||checkIn.streak+1
   this.setData({checkIn:{...checkIn,state:'claimed',attendance:reward,streak,
    calendar:checkIn.calendar.map(day=>day.today?{...day,checked:true}:day),
    milestones:checkIn.milestones.map(milestone=>({...milestone,reached:streak>=milestone.days}))}})
   await this.reload()
   if(!this.disposed)editor.refresh(this)
  }catch(error){
   if(this.disposed)return
   if(error.code==='DAY_CHANGED'||error.code==='NOT_ELIGIBLE'){
    await this.checkIn()
    return
   }
   this.setData({checkInError:error.message||'奖励领取失败，请重试。'})
  }finally{
   if(!this.disposed)this.setData({checkInBusy:false})
  }
 },
 ...require('../../lib/invitation').methods
})
