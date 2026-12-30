const {guide}=require('../../lib/game-help')
const score=require('./game-score')
const {cancelCheck}=require('../../lib/answer-completion')
const studentNav=require('../../lib/student-nav')
const surface=require('./game-surface')

function show(page,id,confirm='开始游戏',review=false){
 if(page.guideResolve||page.guideDisposed)return Promise.resolve('ignored')
 const rule=guide(id)
 if(!rule)return Promise.resolve('unavailable')
 return new Promise(resolve=>{
  page.guideResolve=resolve
  try{page.setData({guideCard:{...rule,confirm,dismissible:true,review,timed:review&&!!(page.data.desk||page.data.missionRemaining!=null)}})}
  catch(_){page.guideResolve=null;resolve('unavailable')}
 })
}

function settle(page,answer,render=true){
 const resolve=page.guideResolve
 if(!resolve)return
 page.guideResolve=null
 if(render)page.setData({guideCard:null})
 resolve(answer)
}

const guideError='玩法说明没打开，点「重试」再打开。'
function guidedPage(identify,page,replays={restart:true}){
 const sharedNavigation=identify!=='match'
 async function enter(){
  if(this.guideStarted||this.guideDisposed)return
  const id=this.guideId
  // An invalid route is handled by the original page, without creating a game.
  const answer=!page.skipEntryGuide?.(this.guideQuery)&&guide(id)?await show(this,id):'confirm'
  if(this.guideDisposed||answer==='ignored')return
  if(answer==='cancel'){
   this.setData({loading:false,guideRetry:true,error:'点「重试」打开玩法说明。'})
   studentNav.leave(this)
   return
  }
  if(answer!=='confirm'){this.setData({loading:false,guideRetry:true,error:guideError});return}
  this.guideStarted=true
  if(this.data.guideRetry)this.setData({guideRetry:false})
  const original=page.onLoad?.call(this,this.guideQuery)
  // The framework calls onShow while the guide is still open.
  if(this.guideVisible)page.onShow?.call(this)
  return original
 }
 const wrapped={...page,
  data:{...page.data,guideCard:null},
  async openGameHelp(){
   const d=this.data
   if(!this.guideStarted||this.guideDisposed||this.guideResolve||d.loading||d.authOpen||d.complete||d.round?.complete)return
   if(d.recording||d.starting||d.micStarting){
    wx.showToast?.({title:'请先结束录音，再查看说明',icon:'none'})
    return
   }
   const pendingTicket=this.answerTimer&&d.question?.ticket
   cancelCheck(this)
   wx.hideKeyboard?.()
   if(d.playing)this.stopAudio?.()
   score.stopVoice(this)
   const id=d.missionRound?.game||this.guideId
   const answer=show(this,id,'继续游戏',true)
   if(this.guideResolve)score.close(this)
   await answer
   if(!this.guideDisposed&&this.guideVisible!==false){
    score.start(this)
    if(pendingTicket&&pendingTicket===this.data.question?.ticket)this.checkWhenReady?.()
   }
  },
  guideConfirm(){settle(this,'confirm')},
  guideCancel(){settle(this,'cancel')},
  stopGuideScroll(){},
  studentBack(){
   if(this.data.learningDialog)return this.dismissDialog()
   if(this.data.guideCard?.review)return this.guideCancel()
   return studentNav.back(this)
  },
  onLoad(query={}){
   this.guideQuery=query
   this.guideId=typeof identify==='function'?identify(query):identify
   const rules=guide(this.guideId)
   this.setData({gameHelpEnabled:!!rules})
   if(sharedNavigation){
    this.gameNavTitle=rules?.title||'教材游戏'
    studentNav.refresh(this,true)
   }
   page.prepareGuide?.call(this)
   surface.paint(this)
   return enter.call(this)
  },
  onReady(){
    if(sharedNavigation)studentNav.refresh(this,true)
    else page.prepareGuide?.call(this)
    surface.paint(this)
    return page.onReady?.call(this)
  },
  onShow(){
   this.guideVisible=true
   studentNav.shown(this)
   if(sharedNavigation)studentNav.refresh(this,true)
    else page.prepareGuide?.call(this)
   surface.paint(this)
   if(this.guideStarted)return page.onShow?.call(this)
  },
  onResize(event){
    if(sharedNavigation)studentNav.refresh(this,true,event?.size)
    const result=page.onResize?.call(this,event)
    surface.paint(this)
    return result
  },
  onHide(){this.guideVisible=false;if(this.guideStarted)return page.onHide?.call(this)},
  onUnload(){this.guideDisposed=true;settle(this,'ignored',false);if(this.guideStarted)return page.onUnload?.call(this)},
  retry(...args){if(!this.guideStarted)return enter.call(this);return (page.retry||page.load)?.apply(this,args)},
 }
 for(const [method,options] of Object.entries(replays)){
  if(!page[method])continue
  wrapped[method]=async function(...args){
   if(!this.guideStarted||this.guideDisposed||this.guideResolve||this.loading||this.data.loading||this.data.busy||this.data.pending||this.data.recording||this.data.micStarting)return
   if(options?.when&&!options.when.call(this,...args))return
   const confirm=method==='pickLesson'?'切换课次':method==='openRecall'?'开始拼写':'再玩一次'
   const answer=await show(this,options?.guide||this.guideId,confirm)
   if(this.guideDisposed)return
   if(answer==='confirm')return page[method].apply(this,args)
   if(answer==='unavailable')wx.showToast?.({title:'玩法说明暂时打不开，请重试',icon:'none'})
  }
 }
 require('../../lib/learning-dialog').attach(wrapped)
 return Page(wrapped)
}

function changedLesson(e){return Number(e.currentTarget.dataset.lesson)!==this.data.lessonNo}
module.exports={guidedPage,guide,changedLesson}
