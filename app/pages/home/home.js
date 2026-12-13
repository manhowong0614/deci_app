const {register,api}=require('../../lib/screen')
const published=require('../../lib/published-games'),overlay=require('../../lib/page-overlay'),personal=require('../../lib/personal')
const editor=require('../../lib/lobby-editor')
const studentNav=require('../../lib/student-nav')
const courseBooks=require('../../lib/course-books')
const {image}=require('../../lib/image-assets')
const has=(record,key)=>Object.prototype.hasOwnProperty.call(record,key)
const catchphrase='“每日一词，日有所得。”'
const pawAtlas=image('/assets/atlas/lobby-paw.png')+'?x-oss-process=image/resize,w_640'
register({
 data:{lobbyMode:true,layoutEditing:false,lobbyEntries:[],mascotFrame:0,catchphrase,mascotSpeech:catchphrase,openingGame:'',pawAtlas,guestPreview:true,me:null,balance:0,courseBook:null,courseProgress:null,checkInOpen:false,checkInBusy:false,checkInError:''},
 onLoad(){editor.init(this)},
 onReady(){
  // DevTools starts the main package first. Enter the game's subpackage by navigation.
  if(this.query?.preview&&api.coursePreviewEnabled()&&has(published.previews,this.query.preview))this.openGame(published.previews[this.query.preview])
 },
 onShow(){editor.refresh(this);overlay.sync(this);this.startMascot()},
 onResize(){studentNav.refresh(this,true);this.cancelLobbyDrag();editor.refresh(this)},
 onHide(){this.cancelLobbyDrag();this.stopMascot();this.clearOpeningGame()},onUnload(){this.stopMascot();this.clearOpeningGame()},
 ...editor.methods,
 startMascot(){this.stopMascot();this.typeCatchphrase();if(this.data.motion==='quiet')return;this.blinkInterval=setInterval(()=>{if(this.data.layoutEditing||this.data.mascotFrame===2)return;this.setData({mascotFrame:1});this.blinkTimeout=setTimeout(()=>{if(!this.disposed)this.setData({mascotFrame:0})},170)},5500)},
 stopMascot(){clearInterval(this.blinkInterval);clearTimeout(this.blinkTimeout);clearTimeout(this.greetingTimeout);clearTimeout(this.speechTimeout);if(!this.disposed)this.setData({mascotFrame:0,mascotSpeech:catchphrase,mascotGreeting:false})},
 typeCatchphrase(){
  clearTimeout(this.speechTimeout)
  if(this.data.motion==='quiet'){this.setData({mascotSpeech:catchphrase});return}
  let count=0
  const type=()=>{
   if(this.disposed)return
   this.setData({mascotSpeech:catchphrase.slice(0,++count)})
   if(count<catchphrase.length)this.speechTimeout=setTimeout(type,85)
  }
  type()
 },
 greetMascot(){
  if(this.data.layoutEditing)return
  this.typeCatchphrase()
  if(this.data.motion==='quiet')return
  clearTimeout(this.blinkTimeout);clearTimeout(this.greetingTimeout)
  this.setData({mascotFrame:2,mascotGreeting:true})
  this.greetingTimeout=setTimeout(()=>{if(!this.disposed)this.setData({mascotFrame:0,mascotGreeting:false})},1400)
 },
 async fetchView(){
  let me;try{me=await api.get('/me')}catch(e){if(e.code!=='LOGIN_REQUIRED')throw e;return {guestPreview:true,me:null,avatarArt:'',avatarSymbol:'',balance:0,book:null,courseBook:null,courseProgress:null,bookTitle:'选择正在学的教材',checkIn:null,lottery:null}}
  const [books,checkIn,lottery,courseBook]=await Promise.all([api.get('/books'),api.get('/check-in/today').catch(()=>null),api.get('/lottery').catch(()=>null),courseBooks.current({progress:1}).catch(()=>null)])
  const book=books.items.find(b=>b.id===me.book_id)
  const avatar=personal.avatar(me.avatar)
  const progress=courseBook?.progress
  const courseProgress=progress?.total?{...progress,percent:Math.floor(100*progress.done/progress.total),left:progress.total-progress.done}:null
  return {guestPreview:false,me,avatarArt:me.avatar_url?api.resource(me.avatar_url):'',avatarSymbol:avatar.id==='kingfisher'?'':avatar.icon,
   balance:me.balance,book:book||null,courseBook,courseProgress,bookTitle:me.source_book?.title_zh||(book?[book.edition,book.grade,book.volume].filter(Boolean).join(' · '):'选择正在学的教材'),checkIn,lottery}
 },
 continueCourse(){if(!this.data.layoutEditing)wx.navigateTo({url:courseBooks.gamesPage,fail:()=>wx.showToast({title:'游戏列表没打开，请重试',icon:'none'})})},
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
   }}),this.data.motion==='quiet'?0:240)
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
 wallet(){if(this.requireAccount())wx.navigateTo({url:'/pages/mall/mall'})},
 profile(){wx.navigateTo({url:'/pages/profile/profile'})},
 avatarFallback(){this.setData({avatarArt:''})},
 pawAtlasFallback(){if(this.data.pawAtlas)this.setData({pawAtlas:''})},
 dictionary(){wx.navigateTo({url:'/pages/dictionary/dictionary?view=words'})},
 review(){if(this.requireAccount())wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
 garden(){if(this.requireAccount())wx.navigateTo({url:'/pages/garden/garden'})},
 inviteFriends(){if(!this.data.layoutEditing)wx.navigateTo({url:'/pages/referral/referral'})},
 lottery(){if(this.requireAccount())wx.navigateTo({url:'/pages/lottery/lottery'})},
 records(){if(this.requireAccount())wx.navigateTo({url:'/pages/daily/daily?view=leaderboard'})},
 contest(){if(!this.data.layoutEditing&&this.requireAccount())wx.navigateTo({url:'/pages/daily/daily'})},
 async checkIn(){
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
 onShareAppMessage:personal.share
})
