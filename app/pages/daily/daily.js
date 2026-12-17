const {register,api,confirm}=require('../../lib/screen')
const focus=require('../../lib/audio-focus')
const audioSettings=require('../../lib/game-audio')
const daily=require('../../lib/daily')
const scopes=[{id:'day',name:'日榜'},{id:'month',name:'月星榜'},{id:'final',name:'决赛总榜'},{id:'final_day',name:'决赛日榜'}]
function roundData(round){
  const q=round.question
  return {round,question:q,kindName:daily.kindNames[q?.kind]||'',stateName:daily.states[round.state],letters:[],slots:q?.kind==='spelling'?Array(q.length).fill(''):[],usedKeys:{},
    elapsed:daily.seconds(round.server_now_ms-round.started_ms),questionElapsed:daily.seconds(round.server_now_ms-round.question_opened_ms),
    review:(round.review||[]).map(r=>({...r,kindName:daily.kindNames[r.question.kind],seconds:daily.seconds(r.elapsed_ms)})),
    progress:Array.from({length:round.total},(_,index)=>({index,state:index<round.answered?'done':index===round.answered?'current':''})),
    resultSeconds:daily.seconds(round.result?.elapsed_ms),rankReason:daily.reasons[round.ranking?.reason]||'',rankState:daily.boardStates[round.ranking?.state]||''}
}
register({
  data:{panel:'home',grades:daily.gradeNames,gradeIndex:0,boardGradeIndex:0,upgradeIndex:0,scopes,scope:'day',shareScore:false,shareTime:false,shareText:'',pending:false,preloading:false,wrongOnly:false,history:[],review:[],boardCalendar:[],upgrades:[],round:null,question:null,board:null},
  onLoad(q){
    this.suggestion=/^[1-9]$/.test(q.suggest||'')?Number(q.suggest):0
    if(this.suggestion)this.setData({gradeIndex:this.suggestion-1})
    if(q.view==='leaderboard'){
      this.setData({panel:'boards'})
    }else if(q.view==='board'&&/^\d{4}-\d{2}-\d{2}$/.test(q.day||'')&&/^[1-9]$/.test(q.grade||'')){
      this.setData({panel:'boards',boardExplicit:true,boardDay:q.day,boardGradeIndex:Number(q.grade)-1,boardGradeSet:true})
    }
  },
  onShow(){if(this.data.panel==='boards')return this.loadBoardData()},
  async fetchView(){
    this.visible=true
    const sequence=this.sequence
    const home=await api.get('/daily')
    const baseGrade=home.grade_change?.grade||home.grade||0
    const upgrades=Array.from({length:9-baseGrade},(_,i)=>({grade:baseGrade+i+1,label:daily.gradeNames[baseGrade+i]}))
    const [month,day]=home.day.slice(5).split('-')
    const patch={home,dateTitle:Number(month)+'月'+Number(day)+'日',recent:(home.recent||[]).map(row=>({...row,label:Number(row.day.slice(-2))})),stateName:daily.states[home.state],phaseName:home.phase==='final'?'决赛周':'资格期',finalName:daily.finals[home.final_status],gradeName:daily.gradeNames[home.grade-1]||'未选择',upgrades,
      boardDay:this.data.boardExplicit?this.data.boardDay:home.day,historyMonth:this.data.historyMonth||home.month,boardGradeIndex:this.data.boardGradeSet?this.data.boardGradeIndex:(home.grade||this.suggestion||1)-1}
    if(this.query.id){
      const round=await api.get(daily.roundPath(this.query.id),this.data.wrongOnly?{filter:'wrong'}:{})
      if(round.state==='active'&&this.visible&&!this.disposed)audioSettings.enter(this)
      this.syncClock(round);Object.assign(patch,roundData(round),{panel:'round'})
    }
    if(!this.disposed&&this.visible&&sequence===this.sequence){
      this.startClock()
      this.scheduleIssue(home)
    }
    return patch
  },
  scheduleIssue(home){
    clearTimeout(this.issueTimer)
    if(!home.refresh_at_ms||!home.server_now_ms)return
    const midnight=Math.max(1000,home.refresh_at_ms-home.server_now_ms+1500)
    const waiting=home.state==='maintenance'&&!home.maintenance_reason
    const delay=waiting?Math.min(midnight,midnight>86340000?5000:60000):midnight
    this.issueTimer=setTimeout(()=>this.refreshIssue(),delay)
    this.issueTimer.unref?.()
  },
  async refreshIssue(){
    if(!this.visible||this.disposed)return
    if(this.working||this.pendingWrite||this.data.refreshing||this.data.round?.state==='active'){
      this.issueTimer=setTimeout(()=>this.refreshIssue(),5000)
      this.issueTimer.unref?.()
      return
    }
    clearTimeout(this.issueTimer)
    await this.reload()
    if(!this.visible||this.disposed)return
    if(this.data.refreshError||this.data.pageError){
      this.issueTimer=setTimeout(()=>this.refreshIssue(),60000)
      this.issueTimer.unref?.()
    }else if(this.data.panel==='boards')await this.loadBoardData()
  },
  startClock(){
    clearInterval(this.timer)
    this.timer=setInterval(()=>{
      const r=this.data.round;if(!this.visible||r?.state!=='active')return
      const now=Date.now()+this.clockOffset
      this.setData({elapsed:daily.seconds(Math.min(now,r.deadline_ms)-r.started_ms),questionElapsed:daily.seconds(now-r.question_opened_ms)})
      if(now>=r.deadline_ms&&!this.working&&!this.refreshingDeadline){this.refreshingDeadline=true;this.reload().finally(()=>{this.refreshingDeadline=false})}
    },250)
  },
  syncClock(round){this.clockOffset=round.server_now_ms-Date.now()},
  async acceptRound(round){
    if(this.disposed)return
    if(this.data.question?.id!==round.question?.id)this.stopAudio()
    if(round.state==='active'&&this.visible)audioSettings.enter(this)
    this.query.id=round.id;this.syncClock(round)
    this.setData({...roundData(round),panel:'round',shareText:''})
    if(round.state!=='active'&&!round.review){
      const report=await api.get(daily.roundPath(round.id))
      if(!this.disposed)this.setData(roundData(report))
    }
  },
  async write(path,body,kind='round'){
    if(this.pendingWrite&&JSON.stringify([path,body])!==JSON.stringify([this.pendingWrite.path,this.pendingWrite.body]))throw new Error('请先重试尚未确认的操作')
    let result
    try{result=await api.post(path,body)}catch(e){
      if(!e.status||e.status>=500){this.pendingWrite={path,body,kind};this.setData({pending:true})}
      else{
        this.pendingWrite=null;this.setData({pending:false})
        if(['DAY_CHANGED','DAILY_PACK_CHANGED','DAILY_MAINTENANCE','WRONG_STATE','NOT_ENROLLED'].includes(e.code)&&!this.disposed)await this.reload()
      }
      throw e
    }
    this.pendingWrite=null;this.setData({pending:false})
    if(this.disposed)return
    if(kind==='home')await this.reload()
    else if(kind==='share'){
      const parts=[result.title,result.day,daily.gradeNames[result.grade-1]]
      if(result.correct!==null)parts.push(result.correct+'/10')
      if(result.elapsed_ms!==null)parts.push(daily.seconds(result.elapsed_ms)+' 秒')
      this.setData({shareText:parts.join(' · ')})
    }else {
      const wasActive=this.data.round?.state==='active'
      await this.acceptRound(result)
      if(wasActive&&result.result&&result.state!=='active')audioSettings.cue(this,'finish')
      else if(path.endsWith('/answers')&&result.feedback?.correct!==undefined)
        audioSettings.cue(this,result.feedback.correct?'correct':'incorrect')
    }
  },
  rewardShop(e){const id=e.currentTarget.dataset.id;wx.navigateTo({url:'/pages/shop/shop'+(id?'?offer='+encodeURIComponent(id):'')})},
  retry(){const p=this.pendingWrite;if(p)return this.write(p.path,p.body,p.kind)},
  selectGrade(e){this.setData({gradeIndex:Number(e.detail.value)})},
  pickGrade(e){this.setData({gradeIndex:Number(e.currentTarget.dataset.index)})},
  openGrade(){this.setData({sheet:'grade'})},
  openRules(){this.setData({sheet:'rules',startAfterRules:false})},
  requestStart(){this.setData({sheet:'rules',startAfterRules:true})},
  closeSheet(){this.setData({sheet:'',startAfterRules:false})},
  holdSheet(){},
  async acceptRules(){const start=this.data.startAfterRules;this.closeSheet();if(start)return this.start(true)},
  toggleDetails(){this.setData({detailsOpen:!this.data.detailsOpen})},
  async toggleReminder(){const value=await api.post('/inbox/reminder',{enabled:!this.data.home.inbox_reminder});this.setData({'home.inbox_reminder':value.daily_reminder})},
  selectUpgrade(e){this.setData({upgradeIndex:Number(e.detail.value)})},
  async enroll(){
    const h=this.data.home,grade=this.data.gradeIndex+1
    if(!await confirm('确认报名每日挑战赛',h.fee?'报名 '+daily.gradeNames[grade-1]+'，本月扣除 '+h.fee+' 金币；本月完成 '+h.refund_days+' 天返还报名费。'+(!h.refund_possible?'本月剩余可参赛天数不足，无法达成返还条件。':''):'报名 '+daily.gradeNames[grade-1]+'，本赛季免费参加。','确认报名'))return
    await this.write('/daily/enroll',{month:h.month,grade,confirm:true},'home')
    if(!this.disposed)this.closeSheet()
  },
  async upgrade(){
    const h=this.data.home,choice=this.data.upgrades[this.data.upgradeIndex||0];if(!choice)return
    if(!await confirm('确认上调年级','上调至 '+choice.label+'，次日生效，只能升不能降。'+(h.next_grade_change_forfeits?'原决赛席位将放弃且不递补。':''),'确认上调'))return
    await this.write('/daily/grade',{month:h.month,grade:choice.grade,confirm:true,accept_forfeit:!!h.next_grade_change_forfeits},'home')
  },
  async start(acknowledged){
    if(this.pendingWrite)throw new Error('请先重试尚未确认的操作')
    if(acknowledged!==true&&!await confirm('开始今日挑战？','共 10 题，正式开局开始计时。退出或到期会用掉今日机会。先加载并检查全部音频，加载失败不消耗机会。','开始加载'))return
    let pack
    try{pack=await api.get('/daily/preflight')}catch(e){
      if(e.code==='DAILY_ALREADY_STARTED'){const h=await api.get('/daily');if(h.round_id)return this.acceptRound(await api.get(daily.roundPath(h.round_id)))}
      throw e
    }
    if(pack.day!==this.data.home.day||pack.grade!==this.data.home.grade){
      await this.reload()
      throw new Error('场次或年级已更新，请核对后重新开始。未消耗机会。')
    }
    this.setData({preloading:true})
    try{
      const media=await Promise.all(pack.audio.map(daily.preload))
      if(this.disposed||!this.visible)return
      this.cachedAudio=new Map(media.map(m=>[m.url,m.path]))
      await this.write('/daily/rounds',{day:pack.day,grade:pack.grade,version:pack.version,media_ready:media.map(m=>m.id)})
    }finally{if(!this.disposed)this.setData({preloading:false})}
  },
  async loadRound(e){
    const id=e.currentTarget.dataset.id||this.data.home.round_id
    this.setData({wrongOnly:false});await this.acceptRound(await api.get(daily.roundPath(id)))
  },
  next(){const r=this.data.round;return this.write(daily.roundPath(r.id,'/ready'),{number:r.answered+1})},
  submit(fields){
    if(this.pendingWrite)throw new Error('请先重试尚未确认的答案')
    const r=this.data.round,q=this.data.question;if(r?.state!=='active'||!q)return
    return this.write(daily.roundPath(r.id,'/answers'),{question_id:q.id,submission_id:daily.submissionId(),...fields})
  },
  choose(e){if(this.data.question.kind==='listening'&&!this.data.question.played)throw new Error('请先播放本题音频');return this.submit({choice_id:e.currentTarget.dataset.id})},
  key(e){
    if(this.pendingWrite)return
    const q=this.data.question,key=q.keys.find(k=>k.id===e.currentTarget.dataset.id),letters=this.data.letters
    if(!key||letters.some(k=>k.id===key.id)||letters.length>=q.length)return
    const next=[...letters,key]
    this.setData({letters:next,slots:Array.from({length:q.length},(_,i)=>next[i]?.letter||''),usedKeys:Object.fromEntries(next.map(k=>[k.id,true]))})
    if(next.length===q.length)return this.submit({keys:next.map(k=>k.id)})
  },
  undo(){if(this.working||this.pendingWrite)return;const letters=this.data.letters.slice(0,-1);this.setData({letters,slots:Array.from({length:this.data.question.length},(_,i)=>letters[i]?.letter||''),usedKeys:Object.fromEntries(letters.map(k=>[k.id,true]))})},
  listen(){
    const q=this.data.question,r=this.data.round
    this.stopAudio();focus.acquire(this)
    return new Promise((resolve,reject)=>{
      const audio=this.audio=wx.createInnerAudioContext();this.cancelAudio=resolve
      audio.onError(()=>{if(this.audio!==audio)return;this.cancelAudio=null;this.stopAudio();reject(new Error('音频播放失败，请重试；计时继续'))})
      audio.onEnded(async()=>{
        if(this.audio!==audio)return;this.cancelAudio=null;this.stopAudio()
        try{if(!q.played)await this.write(daily.roundPath(r.id,'/played'),{question_id:q.id});resolve()}catch(e){reject(e)}
      })
      audio.src=this.cachedAudio?.get(q.audio_url)||api.resource(q.audio_url);audio.play()
    })
  },
  stopAudio(){focus.release(this);if(this.audio){this.audio.destroy();this.audio=null}if(this.cancelAudio){this.cancelAudio();this.cancelAudio=null}},
  async abandon(){
    if(!await confirm('确认放弃今日挑战？','放弃会用掉今日机会，本场不计完成、不发奖励，也不累计返还天数。','确认放弃'))return
    this.stopAudio();await this.write(daily.roundPath(this.data.round.id,'/abandon'),{confirm:true})
  },
  async filterReview(){
    const wrongOnly=!this.data.wrongOnly
    const round=await api.get(daily.roundPath(this.data.round.id),wrongOnly?{filter:'wrong'}:{})
    await this.acceptRound(round);this.setData({wrongOnly})
  },
  toggleShare(e){
    if(this.working||this.pendingWrite){this.setData({shareScore:this.data.shareScore,shareTime:this.data.shareTime});return}
    this.setData({[e.currentTarget.dataset.field]:e.detail.value,shareText:''})
  },
  share(){return this.write(daily.roundPath(this.data.round.id,'/share'),{score:this.data.shareScore,time:this.data.shareTime},'share')},
  copyShare(){if(this.data.shareText)wx.setClipboardData({data:this.data.shareText})},
  onShareAppMessage(){return {title:this.data.shareText||'得词 · 闯词关每日挑战赛',path:'/pages/daily/daily'}},
  async tab(e){
    if(this.pendingWrite)throw new Error('请先重试尚未确认的操作')
    this.stopAudio();delete this.query.id
    const panel=e.currentTarget.dataset.panel
    const today=panel==='boards'&&this.data.panel==='home'
    this.setData({panel,round:null,question:null,shareText:'',wrongOnly:false,
      ...(today?{scope:'day',boardDay:this.data.home.day,boardExplicit:false,
        boardGradeIndex:(this.data.home.grade||this.suggestion||1)-1,boardGradeSet:false}:{})})
    if(panel==='boards')return this.loadBoardData()
    if(panel==='history')return this.loadHistoryData()
    return this.reload()
  },
  updateBoard(patch){
    this.setData({...patch,board:null,boardHint:''})
    return this.loadBoardData()
  },
  todayBoard(){
    return this.updateBoard({boardExplicit:false,boardDay:this.data.home.day,scope:'day',
      boardGradeIndex:(this.data.home.grade||this.suggestion||1)-1,boardGradeSet:false})
  },
  boardGrade(e){return this.updateBoard({boardGradeIndex:Number(e.detail.value),boardGradeSet:true})},
  boardDay(e){return this.updateBoard({boardExplicit:e.detail.value!==this.data.home.day,boardDay:e.detail.value})},
  scope(e){return this.updateBoard({scope:e.currentTarget.dataset.id})},
  historyMonth(e){this.setData({historyMonth:e.detail.value})},
  async loadBoardData(){
    const token=this.boardToken=(this.boardToken||0)+1
    const {boardDay:day,scope,boardGradeIndex}=this.data
    const [year,month,num]=day.split('-').map(Number)
    const finalDay=new Date(year,month,0).getDate()-6
    if(scope==='final_day'&&num<finalDay){
      this.setData({board:null,boardLoading:false,boardHint:'决赛日榜仅显示每月最后 7 天，请选决赛日期。'})
      return
    }
    this.setData({board:null,boardHint:'',boardLoading:true})
    let board
    try{board=await api.get('/daily/boards',{day,grade:boardGradeIndex+1,scope})}
    catch(error){
      if(!this.disposed&&token===this.boardToken)this.setData({boardHint:error.message||'榜单加载失败，请重试',boardLoading:false})
      return
    }
    if(this.disposed||token!==this.boardToken)return
    const row=r=>r?{...r,hasScore:Number.isFinite(r.correct),seconds:daily.seconds(r.elapsed_ms)}:null
    this.setData({boardLoading:false,board:{...board,items:board.items.map(row),me:row(board.me),champion:row(board.champion),qualification_line:row(board.qualification_line)},boardState:daily.boardStates[board.state],boardReason:daily.reasons[board.reason]||'',boardCalendar:board.calendar.map(d=>({...d,label:daily.boardStates[d.state]||d.state}))})
  },
  loadBoard(){return this.loadBoardData()},
  async loadHistoryData(){const history=await api.get('/daily/history',{month:this.data.historyMonth});this.setData({history:history.items.map(r=>({...r,gradeName:daily.gradeNames[r.grade-1],label:daily.states[r.state],seconds:daily.seconds(r.result?.elapsed_ms)}))})},
  loadHistory(){return this.loadHistoryData()},
  onHide(){this.visible=false;audioSettings.leave(this);clearTimeout(this.issueTimer);clearInterval(this.timer);this.stopAudio()},
  onUnload(){this.visible=false;audioSettings.leave(this);clearTimeout(this.issueTimer);clearInterval(this.timer);this.stopAudio()}
},['enroll','upgrade','start','toggleReminder','retry','loadRound','next','choose','key','listen','abandon','filterReview','share','tab','loadBoard','loadHistory'])
