const api=require('../../lib/api')
const {gamesPage}=require('../../lib/course-books')
const {cancelCheck}=require('../../lib/answer-completion')
const {selectCard}=require('../../lib/match-selection')
const {cardsFrom}=require('./recall')
const {presentResult,isComparison}=require('./course-result')
const studentNav=require('../../lib/student-nav')
const score=require('./game-score')

function modeLink(page){
  const {book,lesson_id,unit_id,replace,mode,desk}=page.mission
  if(desk)return {root:'/desk-pk/'+encodeURIComponent(desk),desk:true}
  return {
    root:'/course-route/'+encodeURIComponent(book)+'/mission',
    body:{lesson_id,unit_id,game:page.mode,mode,replace}
  }
}
function readTimer(page){
  const item=page.data.question
  if(item?.deadline_ms)return Math.max(0,Math.ceil((item.deadline_ms-(Date.now()-page.missionOffset))/1000))
  return item?.deadline?Math.max(0,item.deadline-Math.floor((Date.now()-page.missionOffset)/1000)):null
}

function readDuelTimer(page,run=page.data.missionRound){
  return run?.expires_at_ms?Math.max(0,Math.ceil((run.expires_at_ms-(Date.now()-page.missionOffset))/1000)):null
}
function duelClock(seconds){
  return seconds===null?'':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}

const methods={
  async restartMission(){
    const {root,body,desk}=modeLink(this)
    const run=this.data.missionRound
    if(desk||!run||run.status!=='active'||this.data.busy||this.missionPending)return
    this.setData({busy:true,submitError:''})
    try{
      const plan=await api.post(root+'/rounds',{...body,restart_id:run.id,restart_revision:run.revision},{compact:1})
      if(this.closed)return
      if(!plan.run?.item||plan.run.id===run.id)throw Error('未能重开，本局进度已保留。')
      this.mission={...this.mission,mode:plan.run.mode,lesson_id:plan.run.lesson.id,replace:false}
      this.stopMatchSound()
      this.setData({busy:false,plus:!!plan.plus})
      this.applyMission(plan.run)
      wx.pageScrollTo?.({scrollTop:0,duration:0})
    }catch(error){
      if(this.closed)return
      this.setData({busy:false})
      const title=error.code==='INVALID_ACTION'?'服务尚未更新，本局已保留':error.message||'暂时无法重玩，请重试'
      wx.showToast({title,icon:'none'})
      if(error.code==='STALE_REVISION')await this.syncMission()
    }
  },
  async loadMission(){
    if(this.data.busy)return
    this.setData({loading:true,error:'',errorCode:'',submitError:''})
    try{
      const {root,body,desk}=modeLink(this)
      const plan=desk?await api.get(root):await api.post(root+'/rounds',body,{compact:1})
      if(this.closed)return
      if(desk&&plan.round.status==='waiting'){
        this.setData({loading:false,errorCode:'PK_WAITING_FOR_FRIEND',error:'同桌应战后才能开始作答。'})
        return
      }
      this.setData({bookTitle:plan.title||plan.duel?.book_title,plus:!!plan.plus})
      if(!desk)this.mission={...this.mission,mode:plan.run.mode,lesson_id:plan.run.lesson.id,replace:false}
      this.applyMission(desk?plan.round:plan.run)
      this.startMissionClock()
    }catch(error){
      if(this.closed)return
      const locked=error.code==='CHAPTER_LOCKED'&&this.mission.direct
      this.setData({loading:false,error:locked?'当前课次已更新，请回游戏列表重新选择。':error.message,errorCode:error.code||''})
    }
  },
  applyMission(run,packet){
    this.missionOffset=Date.now()-(run.now_ms||run.now*1000)
    const old=this.data.question
    const previous=this.data.missionRound
    const item=run.item
    const newRound=previous?.id!==run.id
    if(newRound||packet?.action==='replay')score.stopVoice(this)
    // Do not infer a duration for rounds resumed from another session.
    if(newRound)this.roundStart=run.revision===0&&run.status==='active'?run.now:null
    const changed=newRound||old?.id!==item?.id
    if(changed){
      if(this.data.learningDialog)this.dismissDialog()
      this.resetMedia()
    }
    const accepted=(item?.accepted||[]).map(id=>item.chips.find(chip=>chip.id===id))
    const marks=Object.fromEntries(accepted.map(chip=>[chip.id,true]))
    const cards=(item?.cards||[]).map(card=>({...card,removed:item.cleared.includes(card.id)}))
    const deskRemaining=readDuelTimer(this,run)
    const patch={
      ...(changed?this.inputState():{}),
      scopeLabel:run.extension?'原创拓展':run.unit_practice?'本单元巩固':run.book_practice?'全册巩固':isComparison(run.game)?'自主对照':run.mode==='practice'?'通关复习':'',
      missionRound:run,deskRemaining,deskClock:duelClock(deskRemaining),missionWaiting:!!this.mission.desk&&!item&&run.status==='active',
      question:this.displayQuestion(item?{...item,ticket:item.id,cards}:null),
      missionRemaining:item?.deadline_ms?Math.max(0,Math.ceil((item.deadline_ms-run.now_ms)/1000)):item?.deadline?Math.max(0,item.deadline-run.now):null,
      picked:item?.kind==='order'?accepted:changed?[]:this.data.picked,
      marks:item?.kind==='order'?marks:changed?{}:this.data.marks,
      missionPair:'',selected:'',loading:false,complete:run.status!=='active',
      passed:run.status==='passed',correctCount:run.correct,feedback:null
    }
    if(packet?.action==='answer'||(previous?.revision!==run.revision&&['order','pair'].includes(item?.kind)))patch.gameTip=''
    if(newRound){
      this.missionPending=null
      clearTimeout(this.questionTransitionTimer)
      clearTimeout(this.matchGroupTimer)
      Object.assign(patch,{matchTransition:null,questionTransition:null,submitError:'',checkFailed:false,
        roundNotice:'',memberOffer:false,matchWordsOpen:false,matchMarks:{},recallDone:false})
    }
    if(item?.kind==='pair'){
      if(this.data.missionPair)patch.missionFeedback=''
      patch.matchProgress={
        matched:item.cleared.length/2,
        total:cards.length/2,
        percent:cards.length?100*item.cleared.length/cards.length:0
      }
      patch.compassMarked=Object.fromEntries((item.compass_pair||[]).map(id=>[id,true]))
      patch.compassActive=!!item.compass_pair?.length
    }
    let cue
    if(this.data.matchMission){
      const groupDone=packet?.action==='answer'&&run.last?.verdict==='correct'
      if(changed||!item||packet?.action==='replay')Object.assign(patch,{matchWordsOpen:false,matchMarks:{}})
      if(run.status==='active'&&previous?.id===run.id&&run.done>previous.done&&!this.matchHidden){
        patch.matchTransition={done:run.done,total:run.total,cleared:groupDone}
      }
      if(packet?.action==='answer'||packet?.action==='expire'){
        if(run.last?.verdict==='incorrect'&&packet.parts&&!changed)
          patch.matchMarks=Object.fromEntries(packet.parts.map(id=>[id,'wrong']))
        cue=run.status==='passed'&&groupDone?'clap':groupDone?'clear':
          run.last?.verdict==='placed'?'correct':['incorrect','timeout'].includes(run.last?.verdict)?'incorrect':null
      }
    }else if(packet?.action==='answer'||packet?.action==='expire'){
      const verdict=run.last?.verdict
      if(verdict==='correct'){
        // Keep a short response for ordinary answers. A longer flourish marks a completed set.
        cue=run.status==='passed'?'clap':run.status!=='active'||(run.done>0&&run.done%5===0)?'clear':'correct'
      }else if(verdict==='placed')cue='correct'
      else if(['incorrect','timeout'].includes(verdict))cue='incorrect'
      if(run.status==='active'&&!newRound&&changed&&old&&!this.matchHidden){
        patch.questionTransition={verdict,comparison:isComparison(run.game),reference:run.last?.reference||'',meaning:run.last?.meaning||''}
      }
    }
    if(run.game==='postcard'){
      // Keep the learner's own examples on the page for side-by-side review.
      if(previous?.id!==run.id)this.postcards={}
      if(packet?.action==='answer'&&run.done>previous?.done&&packet.text)this.postcards[previous.done]=packet.text
    }
    if(run.status!=='active'&&!this.mission.desk){
      patch.resultView=presentResult(run,this.roundStart)
      if(run.game==='postcard'){
        patch.resultView.drafts=this.postcards
        patch.resultWordsOpen=true
      }
      patch.recallCards=patch.resultView.comparison?[]:cardsFrom((run.result?.words||[]).filter(word=>!word.correct))
      if(patch.resultView.certificate&&!this.data.complete)patch.certificateOpen=true
    }else if(this.data.resultView){
      Object.assign(patch,{resultView:null,resultWordsOpen:false,certificateOpen:false,recallCards:[],recallDone:false})
    }
    if(changed||run.last?.verdict==='incorrect'&&item?.kind==='mark')Object.assign(patch,{typed:'',picked:item?.kind==='order'?accepted:[],marks})
    if(changed||packet?.action==='ready')Object.assign(patch,{missionFeedback:'',missionVerdict:'',lastChip:''})
    if(run.last&&this.data.missionRound?.revision!==run.revision){
      const pair=(item||old)?.kind==='pair'
      const feedback={correct:'答对了',placed:pair?'配对成功，继续消除。':'接对一块，接着排。',
        incorrect:pair?'再找找这张卡的搭档。':item?.kind==='order'?'这一块位置不对，已放回候选区。':
          item?.kind==='mark'?'再找找词组的起点和终点。':'再想一想，可以修正答案。',timeout:pair?'本组时间到了。':'这题时间到了。'}
      if(this.data.matchMission||!changed){
        patch.missionFeedback=run.last.retry?'再试一次，订正后可拿回本题分数':run.last.note||feedback[run.last.verdict]||''
        patch.missionVerdict=run.last.verdict
        patch.lastChip=run.last.verdict==='incorrect'?packet?.selection||'':''
      }
    }
    this.setData(patch,()=>{
      if(run.status!=='active')score.leave(this)
      else if(item)score.start(this)
      if(patch.resultView!==undefined)studentNav.refresh(this)
      if(patch.certificateOpen)this.loadCertificateName()
      if(cue){
        const success=packet.action==='answer'&&run.revision!==previous?.revision&&
          (run.last?.verdict==='correct'||this.data.matchMission&&run.last?.verdict==='placed')
        this.playMatchSound(cue,success&&run.last?.audio_url)
      }
      if(patch.matchTransition){this.waitForMatchGroup();return}
      if(patch.questionTransition){this.waitForQuestion();return}
      if(this.mission.desk&&!item&&run.status==='active'){this.missionReady();return}
      if(item&&!item.deadline&&!item.clips?.length&&item.kind!=='speak'&&run.status==='active')this.missionReady()
    })
  },
  startMissionClock(){
    if(this.missionTimer||this.closed)return
    this.missionTimer=setInterval(()=>{
      const seconds=readTimer(this),deskRemaining=readDuelTimer(this)
      if(seconds!==this.data.missionRemaining||deskRemaining!==this.data.deskRemaining)
        this.setData({missionRemaining:seconds,deskRemaining,deskClock:duelClock(deskRemaining)})
      if(this.data.busy||this.data.missionRound?.status!=='active')return
      if(deskRemaining===0){
        if(Date.now()<(this.duelRefreshAt||0))return
        this.duelRefreshAt=Date.now()+1000
        this.syncMission()
      }else if(seconds===0&&!this.missionPending)this.sendMission('expire')
    },250)
    this.missionTimer.unref?.()
  },
  stopMissionClock(){clearInterval(this.missionTimer);this.missionTimer=null},
  async syncMission(){
    if(this.missionSyncing||this.data.busy||this.data.complete||!this.data.missionRound)return
    this.missionSyncing=true
    const {root,desk}=modeLink(this)
    try{
      const view=await api.get(root,desk?undefined:this.mission.mode==='unit-match'?{context:'unit-match'}:{run_id:this.data.missionRound.id})
      if(desk)view.run=view.round
      // A read at the same revision cannot confirm a pending submission.
      if(this.closed||this.data.busy||view.run?.id!==this.data.missionRound.id)return
      if(this.missionPending&&view.run.revision<=this.missionPending.revision)return
      if(view.run.revision>=this.data.missionRound.revision){
        this.missionPending=null
        this.setData({submitError:'',checkFailed:false})
        this.applyMission(view.run)
      }
    }catch(error){if(!this.closed&&!this.data.busy&&!this.missionPending)this.setData({submitError:error.message})}
    finally{this.missionSyncing=false}
  },
  missionReady(){
    const {question,missionRound}=this.data
    if((this.mission.desk?!question||!question.deadline:question&&!question.deadline)&&missionRound?.status==='active'&&!this.data.busy&&!this.missionPending&&!this.data.matchTransition&&!this.data.questionTransition&&!this.matchHidden)
      return this.sendMission('ready')
  },
  missionInput(){
    return !!(this.data.question?.deadline&&this.data.missionRemaining>0&&this.data.deskRemaining!==0&&!this.data.busy&&!this.missionPending&&!this.data.matchTransition&&!this.data.questionTransition&&!this.data.matchWordsOpen)
  },
  missionChip(event){
    if(!this.missionInput()||!this.requiredAudio())return
    const id=String(event.currentTarget.dataset.id)
    const {question,picked}=this.data
    if(question.kind==='mark'){
      if(!picked.length||Number(id)<Number(picked[0].id)){
        this.setData({picked:[{id}],marks:{[id]:true}})
        return
      }
      return this.sendMission('answer',{parts:[picked[0].id,id]})
    }
    return this.sendMission('answer',{selection:id})
  },
  missionCard(event){
    if(!this.missionInput())return
    const {question,missionPair}=this.data
    const move=selectCard(question.cards,missionPair,event.currentTarget.dataset.id)
    if(!move)return
    if(move.parts)return this.sendMission('answer',{parts:move.parts})
    this.setData({missionPair:move.selected,matchMarks:{},missionFeedback:move.prompt,gameTip:''})
  },
  missionText(){
    if(!this.missionInput()||!this.requiredAudio())return
    const answer=this.answerValue()
    if(typeof answer==='string'&&answer.trim())return this.sendMission('answer',{text:answer.trim()})
  },
  async sendMission(action,input={}){
    if(this.closed||!this.data.missionRound||this.data.busy)return
    const {root,desk}=modeLink(this)
    const {id,revision}=this.data.missionRound
    const packet=this.missionPending||{action,revision,...input}
    this.missionPending=packet
    cancelCheck(this)
    this.setData({busy:true,submitError:'',checkFailed:false})
    let accepted,expired=false
    try{
      const response=await api.post(desk?root+'/actions':root+'/rounds/'+id+'/actions',packet)
      if(!this.closed){accepted=response.round;this.missionPending=null}
    }catch(error){
      if(!this.closed){
        expired=error.code==='DUEL_EXPIRED'
        if(error.status&&error.status<500)this.missionPending=null
        this.setData({submitError:error.message,checkFailed:!!this.missionPending})
      }
    }finally{
      if(!this.closed){
        this.setData({busy:false})
        if(accepted)this.applyMission(accepted,packet)
        else if(expired||!this.missionPending&&packet.action!=='expire')await this.syncMission()
      }
    }
  },
  missionHint(){if(this.missionInput())return this.sendMission('hint')},
  retryMissionAction(){return this.missionPending?this.sendMission():this.missionReady()},
  backToMission(){
    const url=this.mission.desk?'/pages/desk-pk/desk-pk?id='+encodeURIComponent(this.mission.desk):this.mission.direct?gamesPage:courseMap(this.mission.book)
    studentNav.leave(this,url)
  },
}
function courseMap(book){
  return '/pages/course-route/course-route?view=map&book='+encodeURIComponent(book)
}
module.exports=methods
