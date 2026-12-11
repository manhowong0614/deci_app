const {register,api}=require('../../lib/screen')
const published=require('../../lib/published-games'),overlay=require('../../lib/page-overlay'),personal=require('../../lib/personal')
const editor=require('../../lib/lobby-editor')
const studentNav=require('../../lib/student-nav')
const courseBooks=require('../../lib/course-books')
const practiceCatalog=require('../../lib/practice-catalog')
const has=(record,key)=>Object.prototype.hasOwnProperty.call(record,key)
const services=[['map','教材地图','books'],['otherMaps','其他教材地图','books'],['material','我的教材','books'],['words','单元词表','review'],['dictionary','查单词','search'],['review','复习计划','review'],['wrong','我的错词','wrong'],['station','小得伙伴','profile'],['garden','我的词田','gift'],['notebook','发现手册','books'],['rank','学习记录','trophy'],['daily','每日挑战','calendar'],['inbox','站内消息','friends']].map(([id,name,icon])=>({id,name,icon}))
register({
 data:{lobbyMode:true,moduleOpen:false,practiceOnly:false,layoutEditing:false,lobbyEntries:[],mascotFrame:0,mascotSpeech:'',tools:[...Object.values(published.entries),...services],gameGroups:published.groups,services,guestPreview:true,me:null,balance:0,courseBook:null},
 onLoad(){editor.init(this)},
 onReady(){
  // DevTools starts the main package first. Enter the game's subpackage by navigation.
  if(this.query?.preview&&api.coursePreviewEnabled()&&has(published.previews,this.query.preview))this.openGame(published.previews[this.query.preview])
 },
 onShow(){if(this.data.openingGame)this.setData({openingGame:''});editor.refresh(this);overlay.sync(this);this.startMascot()},
 onResize(){studentNav.refresh(this,true);this.cancelLobbyDrag();editor.refresh(this)},
 onHide(){this.cancelLobbyDrag();this.stopMascot()},onUnload(){this.stopMascot()},
 ...editor.methods,
 startMascot(){this.stopMascot();if(this.data.motion==='quiet')return;this.blinkInterval=setInterval(()=>{if(this.data.layoutEditing||this.data.mascotFrame===2)return;this.setData({mascotFrame:1});this.blinkTimeout=setTimeout(()=>{if(!this.disposed)this.setData({mascotFrame:0})},170)},5500)},
 stopMascot(){clearInterval(this.blinkInterval);clearTimeout(this.blinkTimeout);clearTimeout(this.greetingTimeout);clearTimeout(this.speechTimeout);this.setData({mascotFrame:0,mascotSpeech:'',mascotGreeting:false})},
 greetMascot(){if(this.data.layoutEditing)return;clearTimeout(this.blinkTimeout);clearTimeout(this.greetingTimeout);clearTimeout(this.speechTimeout);const lines=['你好呀，我是小得！','一起认识新单词吧！','一点点进步，也很棒！'];this.greetingIndex=(this.greetingIndex||0)+1;this.setData({mascotFrame:2,mascotGreeting:true,mascotSpeech:lines[(this.greetingIndex-1)%lines.length]});this.greetingTimeout=setTimeout(()=>{if(!this.disposed)this.setData({mascotFrame:0,mascotGreeting:false})},1400);this.speechTimeout=setTimeout(()=>{if(!this.disposed)this.setData({mascotSpeech:''})},2800)},
 async fetchView(){
  let me;try{me=await api.get('/me')}catch(e){if(e.code!=='LOGIN_REQUIRED')throw e;return {guestPreview:true,me:null,balance:0,book:null,courseBook:null,bookTitle:'选择正在学的教材',checkIn:null,lottery:null}}
  const [books,checkIn,lottery,courseBook]=await Promise.all([api.get('/books'),api.get('/check-in/today').catch(()=>null),api.get('/lottery').catch(()=>null),courseBooks.current().catch(()=>null)])
  const book=books.items.find(b=>b.id===me.book_id)
  return {guestPreview:false,me,balance:me.balance,book:book||null,courseBook,bookTitle:me.source_book?.title_zh||(book?[book.edition,book.grade,book.volume].filter(Boolean).join(' · '):'选择正在学的教材'),checkIn,lottery}
 },
 openCourseMatch(){if(!this.data.layoutEditing)wx.navigateTo({url:published.first.route})},
 continueCourse(){if(!this.data.layoutEditing)wx.navigateTo({url:'/pages/course-route/course-route?resume=1'})},
 openCourseMap(){if(!this.data.layoutEditing)wx.navigateTo({url:courseBooks.mapPage,fail:()=>wx.showToast({title:'教材地图没打开，请重试',icon:'none'})})},
 openCoursePicker(){if(!this.data.layoutEditing)wx.navigateTo({url:courseBooks.pickerPage})},
 freeCourse(){if(!this.data.layoutEditing){this.setData({moduleOpen:true,practiceOnly:true});overlay.sync(this);if(api.coursePreviewEnabled())practiceCatalog.warm()}},
 openGame(id){
  if(!has(published.entries,id))return false
  const game=published.entries[id]
  this.setData({openingGame:game.name})
  wx.navigateTo({url:game.route,fail:()=>{
    if(!this.disposed)this.setData({openingGame:''})
    wx.showToast({title:'游戏没打开，请从学习工具再试',icon:'none'})
  }})
  return true
 },
 openSoundCourier(){this.closeModules();this.openGame('courier')},
 requireAccount(){if(this.data.me)return true;this.closeModules();this.openSignin();return false},
 showModules(){this.setData({moduleOpen:true,practiceOnly:false});overlay.sync(this)},
 closeModules(){this.setData({moduleOpen:false});overlay.sync(this)},holdLobby(){},
 settings(){if(!this.data.layoutEditing)wx.navigateTo({url:'/pages/settings/settings'})},
 appearance(){if(this.requireAccount())wx.navigateTo({url:'/pages/settings/settings?view=appearance'})},
 wallet(){if(this.requireAccount())wx.switchTab({url:'/pages/mall/mall'})},
 profile(){wx.switchTab({url:'/pages/profile/profile'})},
 dictionary(){wx.navigateTo({url:'/pages/dictionary/dictionary?view=words'})},
 review(){if(this.requireAccount())wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
 wrongWords(){if(this.requireAccount()){getApp().globalData.libraryTab=2;wx.switchTab({url:'/pages/library/library'})}},
 lottery(){if(this.requireAccount())wx.navigateTo({url:'/pages/lottery/lottery'})},
 records(){if(this.requireAccount())wx.navigateTo({url:'/pages/rank/rank'})},
 contest(){if(!this.data.layoutEditing&&this.requireAccount())wx.navigateTo({url:'/pages/daily/daily'})},
 async checkIn(){
  if(!this.requireAccount())return
  const state=this.data.checkIn?.state
  if(state==='claimed'){wx.showToast({title:'今天已签到，明天再来',icon:'none'});return}
  if(state!=='ready'){
   const {reward,coin_reward:coins}=this.data.checkIn||{}
   const bonus=reward&&coins>0?'可领取 '+reward+' 经验值和 '+coins+' 金币。':'可以回来领取签到奖励。'
   wx.showModal({title:'今日签到',content:'完成今日学习任务后，'+bonus,showCancel:false});return
  }
  const result=await api.post('/check-in/claim',{day:this.data.checkIn.day})
  const coins=result.coins_awarded>0?' · 金币 +'+result.coins_awarded:''
  wx.showToast({title:'签到成功 · 经验 +'+result.xp_awarded+coins,icon:'none'});await this.reload();editor.refresh(this)
 },
 useTool(e){
  const id=e.currentTarget.dataset.id;this.closeModules()
  if(this.openGame(id))return
  if(id==='map'){this.openCourseMap();return}
  if(id==='material'){this.openCoursePicker();return}
  if(id==='dictionary'){this.dictionary();return}if(!this.requireAccount())return
  const links={otherMaps:'/pages/route/route?view=material',words:'/pages/training/training?book='+encodeURIComponent(this.data.book?.id||'')+'&unit='+encodeURIComponent(this.data.me?.unit_id||''),review:'/pages/spaced-review/spaced-review',garden:'/pages/garden/garden',notebook:'/pages/notebook/notebook',rank:'/pages/rank/rank',daily:'/pages/daily/daily',inbox:'/pages/inbox/inbox'}
  if(id==='wrong'){this.wrongWords();return}if(id==='station'){wx.switchTab({url:'/pages/station/station'});return}if(links[id])wx.navigateTo({url:links[id]})
 },onShareAppMessage:personal.share
},['checkIn'])
