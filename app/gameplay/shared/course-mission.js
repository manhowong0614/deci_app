const api=require('../../lib/api')
const {gamesPage}=require('../../lib/course-books')
const {cancelCheck}=require('../../lib/answer-completion')
const {presentResult}=require('./course-result')
const studentNav=require('../../lib/student-nav')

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
  async loadMission(){
    if(this.data.busy)return
    this.setData({loading:true,error:'',errorCode:'',submitError:''})
    try{
      const {root,body,desk}=modeLink(this)
      const plan=desk?await api.get(root):await api.post(root+'/rounds',body)
      if(this.closed)return
      if(desk&&plan.round.status==='waiting'){
        this.setData({loading:false,errorCode:'PK_WAITING_FOR_FRIEND',error:'同桌应战后才能开始作答。'})
        return
      }
      this.setData({bookTitle:plan.title||plan.duel?.book_title})
      this.applyMission(desk?plan.round:plan.run)
      this.startMissionClock()
    }catch(error){
      if(this.closed)return
      const locked=error.code==='CHAPTER_LOCKED'&&this.mission.direct
      this.setData({loading:false,error:locked?'当前课次已更新，请回闯关任务重新选择。':error.message,errorCode:error.code||''})
    }
  },
  applyMission(run,packet){
    this.missionOffset=Date.now()-(run.now_ms||run.now*1000)
    const old=this.data.question
    const previous=this.data.missionRound
    const item=run.item
    const changed=old?.id!==item?.id
    if(changed)this.resetMedia()
    const accepted=(item?.accepted||[]).map(id=>item.chips.find(chip=>chip.id===id))
    const marks=Object.fromEntries(accepted.map(chip=>[chip.id,true]))
    const cards=(item?.cards||[]).map(card=>({...card,removed:item.cleared.includes(card.id)}))
    const deskRemaining=readDuelTimer(this,run)
    const patch={
      ...(changed?this.inputState():{}),
      missionRound:run,deskRemaining,deskClock:duelClock(deskRemaining),missionWaiting:!!this.mission.desk&&!item&&run.status==='active',
      question:this.displayQuestion(item?{...item,ticket:item.id,cards}:null),
      missionRemaining:item?.deadline_ms?Math.max(0,Math.ceil((item.deadline_ms-run.now_ms)/1000)):item?.deadline?Math.max(0,item.deadline-run.now):null,
      picked:item?.kind==='order'?accepted:changed?[]:this.data.picked,
      marks:item?.kind==='order'?marks:changed?{}:this.data.marks,
      missionPair:'',selected:'',loading:false,complete:run.status!=='active',
      passed:run.status==='passed',correctCount:run.correct,feedback:null
    }
    if(item?.kind==='pair'){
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
      cue=verdict==='correct'&&run.status==='passed'?'clap':verdict==='correct'?'clear':
        verdict==='placed'?'correct':['incorrect','timeout'].includes(verdict)?'incorrect':null
      if(run.status==='active'&&changed&&old&&!this.matchHidden){
        patch.questionTransition={verdict,reference:run.last?.reference||'',meaning:run.last?.meaning||''}
      }
    }
    if(run.status!=='active'&&!this.mission.desk){
      patch.resultView=presentResult(run)
      if(patch.resultView.certificate&&!this.data.complete)patch.certificateOpen=true
    }else if(this.data.resultView){
      Object.assign(patch,{resultView:null,resultWordsOpen:false,certificateOpen:false})
    }
    if(changed||run.last?.verdict==='incorrect'&&item?.kind==='mark')Object.assign(patch,{typed:'',picked:item?.kind==='order'?accepted:[],marks})
    if(changed||packet?.action==='ready')Object.assign(patch,{missionFeedback:'',missionVerdict:'',lastChip:''})
    if(run.last&&this.data.missionRound?.revision!==run.revision){
      const pair=(item||old)?.kind==='pair'
      const feedback={correct:'答对了',placed:pair?'配对成功，继续消除。':'接对一块，接着排。',
        incorrect:pair?'再找找这张卡的搭档。':item?.kind==='order'?'这一块位置不对，已放回候选区。':
          item?.kind==='mark'?'再找找词组的起点和终点。':'再想一想，可以修正答案。',timeout:pair?'本组时间到了。':'这题时间到了。'}
      if(this.data.matchMission||!changed){
        patch.missionFeedback=run.last.note||feedback[run.last.verdict]||''
        patch.missionVerdict=run.last.verdict
        patch.lastChip=run.last.verdict==='incorrect'?packet?.selection||'':''
      }
    }
    this.setData(patch,()=>{
      if(patch.resultView!==undefined)studentNav.refresh(this)
      if(patch.certificateOpen)this.loadCertificateName()
      if(cue)this.playMatchSound(cue)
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
      const view=await api.get(root,this.mission.mode==='unit-match'?{context:'unit-match'}:undefined)
      if(desk)view.run=view.round
      if(!this.closed&&view.run?.id===this.data.missionRound.id&&view.run.revision>=this.data.missionRound.revision){
        this.missionPending=null
        this.setData({submitError:'',checkFailed:false})
        this.applyMission(view.run)
      }
    }catch(error){if(!this.closed)this.setData({submitError:error.message})}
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
    const {id,side}=event.currentTarget.dataset
    if(side==='en'){this.setData({missionPair:this.data.missionPair===id?'':id,matchMarks:{}});return}
    if(this.data.missionPair)return this.sendMission('answer',{parts:[this.data.missionPair,id]})
    this.setData({missionFeedback:'先点英文卡，再点对应的中文卡。'})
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
    wx.navigateBack({delta:1,fail:()=>wx.redirectTo({url})})
  },
}
function courseMap(book){
  return '/pages/course-route/course-route?view=map&book='+encodeURIComponent(book)
}
module.exports=methods
