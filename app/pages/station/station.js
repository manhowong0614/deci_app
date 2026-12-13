const {register,api,confirm}=require('../../lib/screen')
const audioSettings=require('../../lib/game-audio')
const {stationView:decorate}=require('../../lib/station-view')
const studentNav=require('../../lib/student-nav')
const companion=require('../../lib/companion-copy')
const courseBooks=require('../../lib/course-books')
const {cancelCheck,queueCheck}=require('../../lib/answer-completion')
const root='/station'
const names={none:'不使用本领',climb:'攀高',assemble:'组装',navigate:'辨路',route:'合作出行',build:'修造布置',investigate:'线索调查',learned:'已学会',helping:'会帮忙',independent:'能独当一面'}
const status={waiting:'今天的成长已记录，下次可于',attempts_finished:'今天的尝试已用完，下次可于',paused:'内容暂时维护，已保留进度。',no_items:'当前教材没有合格的已学题，先回教材学一会儿吧。',completed:'三份故事都已完成，小得还可以陪你做常驻任务。'}
const notes={correct:'完成了！',incorrect:'还没有答对。',pending_review:'这次写法无法自动判定。',revealed:'已看答案，这次不算独立通过。',incomplete:'还有内容未选完。',disconnected:'路线没有连起来。',blocked:'选到了封闭位置。',skill_required:'请检查这个位置所需的本领。',constraint:'有一项文字条件未满足。',destination:'还没有到达终点。',required_path:'漏了必须经过的位置。',occupied:'这个槽位已放入部件。',position:'两个部件的位置关系不符。',unseen_evidence:'请先观察线索。',evidence:'所选线索不能一起支持结论。',target:'线索没有指向所选对象。',basket_parked:'先取回避雨处的篮子，再提交路线。',saved:'草稿已保存，下次可继续。'}
const path=id=>root+'/sessions/'+id
const ds=e=>e.currentTarget.dataset
const post=(url,body={})=>api.post(root+url,body)
function question(session){
  if(session.kind==='task')return null
  const q=session.questions.find(i=>i.id===session.question_id)
  if(!q)return null
  return {...q,index:session.questions.indexOf(q)+1,
    fields:Object.entries(q.face.fields||{}).map(([id,options])=>({id,title:({meaning:'词义',evidence:'依据',affix:'词缀',first:'第一处',second:'第二处'})[id]||id,options})),
    scenes:(q.face.scenes||[]).map((s,i)=>({...s,index:i,rows:s.slots.map(id=>({id,options:s.choices}))}))}
}
function selection(session,q){
  return q?{text:'',fields:{},fieldLabels:{},scenes:q.scenes.map(()=>({})),sceneLabels:q.scenes.map(()=>({}))}:{ids:[],fields:{},skill:'none',choice_id:'',...session.draft}
}
function controls(s,a){
  if(s.kind!=='task')return {}
  const w=s.world
  if(s.type==='build')return {parts:w.parts.map(p=>({...p,selected:w.slots.find(slot=>slot.id===a.fields[p.id])?.label})),slots:w.slots}
  if(s.type==='investigate')return {clues:w.clues.map(c=>({...c,selected:a.ids.includes(c.id),available:!c.skill||s.skills.includes(c.skill),skillLabel:names[c.skill]})),targets:w.targets}
  const chosen=a.ids.map(id=>w.edges.find(edge=>edge.id===id)).filter(Boolean)
  const at=chosen.length?chosen[chosen.length-1].end:w.start
  return {edges:w.edges.filter(e=>e.start===at&&!a.ids.includes(e.id)).map(e=>({...e,skillLabel:names[e.skill]})),
    path:chosen.map(e=>e.label).join(' → '),arrived:at===w.end,skills:['none',...s.skills].map(id=>({id,label:names[id]}))}
}
function taskAnswer(type,a){
  return type==='route'?{ids:a.ids,skill:a.skill}:type==='build'?{fields:a.fields}:{ids:a.ids,...(a.choice_id?{choice_id:a.choice_id}:{})}
}
function exampleText(s,a){
  const w=s.world
  if(s.type==='route')return a.ids.map(id=>w.edges.find(e=>e.id===id).label).join(' → ')+' · '+names[a.skill]
  if(s.type==='build')return w.parts.map(p=>p.label+'放在'+w.slots.find(slot=>slot.id===a.fields[p.id]).label).join('，')
  return a.ids.map(id=>w.clues.find(c=>c.id===id).label).join('、')+' → '+w.targets.find(t=>t.id===a.choice_id).label
}
function stateOf(s,old){
  s=companion.labels(s)
  const q=question(s)
  const a=old||selection(s,q)
  return {session:s,question:q,selection:a,controls:controls(s,a)}
}

register({
  data:{home:null,session:null,result:null,history:null,trial:false,tab:'story',tabBusy:'',greeting:'',rulesOpen:false,notice:'',example:'',status,typeNames:names},
  onHide(){cancelCheck(this);clearTimeout(this.cheerTimer);if(this.data.cheering)this.setData({cheering:false});audioSettings.leave(this)},
  onUnload(){cancelCheck(this);clearTimeout(this.cheerTimer);audioSettings.leave(this)},
  async fetchView(){
    const home=decorate(await api.get(root)), previous=this.data.session
    if(!previous)return {home}
    const session=await api.get(path(previous.id))
    if(session.state==='settled')return {home,session:null,result:companion.labels(session.snapshot)}
    if(session.state==='abandoned')return {home,session:null}
    if(session.state==='active'&&!this.disposed)audioSettings.enter(this)
    return {home,...stateOf(session,session.question_id===previous.question_id?this.data.selection:null)}
  },
  async update(url,body){
    const home=url?await post(url,body):await api.get(root)
    this.setData({home:decorate({...home,learning_milestones:home.learning_milestones||this.data.home?.learning_milestones||null})})
    studentNav.refresh(this)
  },
  playCheer(){
    if(!this.data.home?.learning_milestones?.cheer)return
    clearTimeout(this.cheerTimer)
    this.setData({cheering:false},()=>{
      if(this.disposed)return
      this.setData({cheering:true})
      this.cheerTimer=setTimeout(()=>{if(!this.disposed)this.setData({cheering:false})},1400)
    })
  },
  courseMilestone(e){
    const kind=e.currentTarget.dataset.kind
    wx.navigateTo({url:kind==='first-due-review'?'/pages/course-review/course-review':courseBooks.mapPage})
  },
  adopt(){return this.update('/adopt')},
  greet(){const letters=['树屋是慢慢变热闹的，每一小步我都记得。','把学过的词用起来，路标和线索就更容易读懂啦。','今天想走走、搭搭，还是找找线索？我们一起挑。'];this.letterIndex=((this.letterIndex??-1)+1)%letters.length;this.setData({greeting:letters[this.letterIndex]})},
  toggleRules(){this.setData({rulesOpen:!this.data.rulesOpen})},
  shop(){wx.navigateTo({url:'/pages/shop/shop'})},
  appearance(){wx.navigateTo({url:'/pages/settings/settings?view=appearance'})},
  garden(){wx.navigateTo({url:'/pages/garden/garden'})},
  nextActivity(){const next=this.data.home.next;if(next.action==='tasks')return this.tabChange({currentTarget:{dataset:{tab:'tasks'}}});if(next.action==='choosePlan')return this.choosePlan({currentTarget:{dataset:{id:next.id}}});if(['adopt','learn','resume','openStory'].includes(next.action))return this[next.action]()},
  learn(){wx.navigateTo({url:courseBooks.mapPage})},
  async tabChange(e){
    const tab=ds(e).tab
    if(!['story','tasks','projects','history'].includes(tab))return
    this.setData({tabBusy:tab})
    try{
      if(tab==='history')await this.history()
      if(tab==='tasks')await this.update('/board')
      if(!this.disposed){this.setData({tab,notice:''});wx.pageScrollTo?.({selector:'#station-panel',duration:this.data.motion==='quiet'?0:200})}
    }finally{if(!this.disposed)this.setData({tabBusy:''})}
  },
  async history(more=false){
    const previous=this.data.history
    const page=companion.labels(await api.get(root+'/history',more?{cursor:previous.next_cursor}:{}))
    this.setData({history:more?{...page,items:[...previous.items,...page.items]}:page})
  },
  more(){return this.history(true)},
  async startTrial(){await post('/trial',{action:'start'});this.setData({trial:true,trialMoment:'',trialPassed:false,trialHelp:false})},
  async tryChoice(e){
    const r=await post('/trial',{action:'choose',choice_id:ds(e).id})
    this.setData({trialMoment:r.moment,trialPassed:r.passed})
  },
  tryHelp(){this.setData({trialHelp:true})},
  async closeTrial(){
    if(!this.data.trialPassed)await post('/trial',{action:'skip'})
    this.setData({trial:false});await this.update()
  },
  choosePlan(e){return this.update('/plans',{code:ds(e).id})},
  replaceTask(e){return this.update('/board',{replace_id:ds(e).id})},
  chooseProject(e){return this.update('/projects',{code:ds(e).id})},
  keepsake(e){return this.update('/keepsakes',{type:ds(e).id,item:ds(e).item})},
  enter(s){if(s.snapshot){this.setData({session:null,result:companion.labels(s.snapshot)});studentNav.refresh(this);return}if(s.state==='active')audioSettings.enter(this);this.setData({...stateOf(s),result:null,notice:'',example:''});studentNav.refresh(this)},
  async openStory(){this.enter(await post('/sessions',{kind:'story'}))},
  async openReview(){this.enter(await post('/sessions',{kind:'review'}))},
  async openTask(e){this.enter(await post('/sessions',{kind:'task',task_id:ds(e).id}))},
  async resume(){this.enter(await api.get(path(this.data.home.active_session)))},
  async exitSession(){cancelCheck(this);if(this.pendingSubmission)throw new Error('上次操作尚未确认，请先原样重试。');if(this.data.session?.kind==='task'&&this.data.session.state==='active')await this.draft();audioSettings.leave(this);this.setData({session:null,notice:'',example:''});await this.update()},
  async abandon(){
    if(!await confirm('结束这一轮？','已记录的成长不会丢失，这轮不能继续。','结束本轮'))return
    await api.post(path(this.data.session.id)+'/abandon')
    this.pendingSubmission=null
    await this.exitSession()
  },
  clearResult(){audioSettings.leave(this);this.setData({result:null,notice:''});studentNav.refresh(this)},
  async send(action,fields={}){
    const old=this.data.session
    const request={action,...(old.kind==='task'?{}:{question_id:old.question_id}),...fields}
    const fingerprint=JSON.stringify([old.id,request])
    if(this.pendingSubmission&&this.pendingSubmission.fingerprint!==fingerprint)throw new Error('上次操作尚未确认，请先点击“原样重试”。')
    if(!this.pendingSubmission)this.pendingSubmission={fingerprint,sessionId:old.id,request,id:'station-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
    return this.submitPending()
  },
  retry(){if(this.pendingSubmission)return this.submitPending()},
  async submitPending(){
    const pending=this.pendingSubmission,old=this.data.session
    let reply
    try{
      reply=await api.post(path(pending.sessionId)+'/actions',{...pending.request,submission_id:pending.id})
      this.pendingSubmission=null
      this.setData({retryPending:false})
    }catch(e){
      if(e.status&&e.status<500)this.pendingSubmission=null
      this.setData({retryPending:!!this.pendingSubmission})
      throw e
    }
    const {session:s,feedback:f}=reply
    const notice=companion.text((notes[f.code]||'')+(f.official==='recorded'?' 教材已记正式首答。':f.official==='practice'?' 普通同伴复习。':'')+(f.explanation||''))
    if(s.snapshot){
      audioSettings.cue(this,s.snapshot.passed?'finish':'incorrect')
      this.setData({session:null,result:companion.labels(s.snapshot),notice,example:''});await this.update();return
    }
    if(['correct','incorrect'].includes(f.code))audioSettings.cue(this,f.code)
    this.setData({...stateOf(s,s.question_id===old?.question_id?this.data.selection:null),notice,example:f.example?exampleText(s,f.example):this.data.example})
  },
  choice(e){return this.send('answer',{answer:{choice_id:ds(e).id}})},
  textInput(e){
    const q=this.data.question,value=e.detail.value,text=value.normalize('NFKC').trim()
    if(this.working||this.pendingSubmission||value===this.data.selection.text)return
    this.setData({'selection.text':value,notice:''})
    cancelCheck(this)
    const blanks=q.face.mask?.match(/_/g)?.length
    if(text&&(text.length===blanks||text.length===q.answer_length||/[。！？.!?]$/.test(text)))this.queueStoryCheck()
  },
  finishText(){if(this.data.question?.format==='text'&&this.data.selection.text.trim())this.queueStoryCheck()},
  field(e){
    const id=ds(e).id,q=this.data.question.fields.find(f=>f.id===id),option=q.options[Number(e.detail.value)]
    this.setData({['selection.fields.'+id]:option.id,['selection.fieldLabels.'+id]:option.label})
    this.queueStoryCheck()
  },
  slot(e){
    const {scene,id}=ds(e),q=this.data.question.scenes[Number(scene)]
    const choice=q.choices[Number(e.detail.value)]
    if(Object.entries(this.data.selection.scenes[scene]).some(([key,value])=>key!==id&&value===choice.id)){
      this.setData({notice:'同一个选项只能放一处。'});return
    }
    this.setData({['selection.scenes['+scene+'].'+id]:choice.id,['selection.sceneLabels['+scene+'].'+id]:choice.label})
    this.queueStoryCheck()
  },
  storyReady(){
    const q=this.data.question,a=this.data.selection
    return q&&(q.format==='text'?!!a.text.trim():q.format==='fields'?Object.keys(a.fields).length===q.fields.length:
      q.format==='slots'&&a.scenes.every((s,i)=>Object.keys(s).length===q.scenes[i].rows.length&&new Set(Object.values(s)).size===q.scenes[i].rows.length))
  },
  queueStoryCheck(){
    cancelCheck(this)
    const id=this.data.question?.id
    if(!this.working&&!this.pendingSubmission&&this.storyReady())queueCheck(this,()=>{
      if(!this.disposed&&this.data.question?.id===id)this.answerStory()
    })
  },
  async answerStory(){
    cancelCheck(this)
    if(this.pendingSubmission||!this.storyReady())return
    const q=this.data.question,a=this.data.selection
    await this.send('answer',q.format==='text'?{answer:{text:a.text.trim()}}:q.format==='fields'?{answer:{fields:a.fields}}:{answer:{scenes:a.scenes}})
  },
  async reveal(){if(await confirm('查看答案？','揭晓后，本题或任务只算练习。','查看'))await this.send('reveal')},
  edit(patch){
    const session=this.data.session
    if(this.working||this.pendingSubmission||session?.state!=='active')return
    cancelCheck(this)
    const a={...this.data.selection,...patch},next=controls(session,a)
    this.setData({selection:a,controls:next,notice:''})
    const complete=session.type==='route'?next.arrived&&(a.skillChosen||next.skills.length===1):
      session.type==='build'?Object.keys(a.fields).length===next.parts.length:a.ids.length>=2&&!!a.choice_id
    if(complete)queueCheck(this,()=>{if(!this.disposed&&!this.pendingSubmission&&this.data.session?.id===session.id)this.answerTask()})
  },
  addEdge(e){this.edit({ids:[...this.data.selection.ids,ds(e).id]})},
  undoEdge(){this.edit({ids:this.data.selection.ids.slice(0,-1)})},
  skill(e){this.edit({skill:ds(e).id,skillChosen:true})},
  place(e){
    const part=ds(e).id,slot=this.data.controls.slots[Number(e.detail.value)].id,a=this.data.selection.fields
    if(Object.keys(a).some(id=>id!==part&&a[id]===slot)){this.setData({notice:notes.occupied});return}
    this.edit({fields:{...a,[part]:slot}})
  },
  inspect(e){return this.send('inspect',{choice_id:ds(e).id})},
  toggleClue(e){const id=ds(e).id,ids=this.data.selection.ids;this.edit({ids:ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]})},
  target(e){this.edit({choice_id:ds(e).id})},
  facility(e){return this.send('facility',{choice_id:ds(e).id})},
  draft(){cancelCheck(this);return this.send('draft',{answer:taskAnswer(this.data.session.type,this.data.selection)})},
  answerTask(){cancelCheck(this);return this.send('answer',{answer:taskAnswer(this.data.session.type,this.data.selection)})}
},['adopt','tabChange','more','startTrial','tryChoice','closeTrial','choosePlan','replaceTask','chooseProject','keepsake',
  'openStory','openReview','openTask','resume','exitSession','abandon','choice','answerStory','reveal','inspect','facility','draft','answerTask','retry'])

