const focus=require('./audio-focus')
const audioSettings=require('./game-audio')
const {register,api,confirm}=require('./screen')
const {games,url,path,sessionPath,start}=require('./training')
const {sceneFor}=require('./game-scenes')
const {guideFor}=require('./game-guide')
const {prepareScene}=require('./scene-resources')
const {experienceFor}=require('./game-experience')
const {menuFor}=require('./game-replay')
const {practiceBody}=require('./training-missions')
const {taskFor,formatSeconds,soundRange}=require('./game-task')
const labels={object:'物品',reference:'参照物',relation:'位置关系',position:'句中词形',lemma:'词语原形',form:'目标词形',meaning:'词义',evidence:'语境证据',first:'第一处',second:'第二处',affix:'词缀'}
const verdicts={correct:'答对了',incorrect:'首答已记录，可以继续纠错',stage_completed:'本阶段完成，继续下一阶段',pending_review:'已提交，等待复核',unjudged:'暂未判定，可重试或跳过',completed:'练习完成',revealed:'已查看答案，本题不计独立证据',tool_hint:'已用 1 张提示卡，本题不计独立首答'}
function id(){return 'answer-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
function asset(value){return value?api.resource(value):''}
function tileFont(label){
  const units=Array.from(label).reduce((n,ch)=>n+(ch.codePointAt(0)>255?1.05:/[mwMW@]/.test(ch)?.94:/[ilIjtfr.,'\s-]/.test(ch)?.4:.65),0)
  return Math.floor(Math.max(26,Math.min(46,204/units)))
}
function recallPrompt(prompt){
  const original=typeof prompt==='string'?prompt.trim():''
  const matched=/^写出\s*[「“]([^」”]+)[」”]\s*的一个教材义项[。.!！]?([\s\S]*)$/.exec(original)
  if(!matched)return {word:'',instruction:original}
  return {word:matched[1].trim(),instruction:['写出一个教材义项。',matched[2].trim()].filter(Boolean).join(' ')}
}
function display(round){
  const item=round.items.find(i=>i.form_id===round.current_form_id)||null
  const face=item?.face||{}, game=games.find(g=>g.id===round.game)
  if(!game)throw new Error('旧版挑战已停用，请返回首页开始新版挑战。')
  const fields=Object.entries(face.fields||{}).map(([key,value])=>({key,label:labels[key]||key,prompt:typeof value==='string'?value:'',choices:Array.isArray(value)?value:[]}))
  const sourceChoices=['H04','R07'].includes(round.game)&&face.segments?.length?face.segments:face.choices
  const choices=(sourceChoices||[]).map((c,index)=>({...c,label:c.label||c.text||(c.bounds?'片段 '+(index+1):c.id),id:c.id||c.choice_id,image:asset(c.image_url),...(c.bounds?{time:formatSeconds(c.bounds[0])+' – '+formatSeconds(c.bounds[1])}:{})}))
  const bounds=[0,face.duration_ms||1000],audioRequired=round.game[0]==='H'||['W02','S03'].includes(round.game),played=item?.played||[]
  const cards=(round.board?.cards||[]).filter(c=>!round.board.cleared_card_ids.includes(c.id)).map(c=>({...c,image:asset(c.image_url)}))
  return {round,item,game,face,fields,choices,cards,scene:sceneFor(round.game),task:taskFor(round,item,face),echoCompared:!!item?.compared,boardSlots:(round.board?.cards||[]).map(c=>({...c,cleared:round.board.cleared_card_ids.includes(c.id),fontSize:tileFont(c.label)})),steps:Array.from({length:round.actual_count},(_,i)=>({id:i,done:i<(round.score?.completed||0)})),wave:Array.from({length:35},(_,i)=>({id:i,height:12+((i*19+7)%47)})),pendingChoice:'',bounds,rangeDirty:false,soundRange:soundRange(bounds,face.duration_ms),maskLetters:Array.from(face.mask||''),
    ...(round.game==='R02'?{recall:{...recallPrompt(face.prompt),position:Math.max(1,round.items.indexOf(item)+1)}}:{}),
    mediaPending:audioRequired&&Object.keys(face.media||{}).some(key=>!played.includes(key)),media:Object.entries(face.media||{}).map(([key,src])=>({key,src,heard:played.includes(key),label:key==='first'?'听第一站录音':key==='second'?'听第二站录音':key==='sample'?'听示范录音':round.game==='H04'?'播放整句':'播放题目录音'})),image:asset(face.image_url),
    scenes:(face.scenes||[]).map((s,index)=>({...s,index,used:{},slots:s.slots.map((key,i)=>({key,label:String(i+1).padStart(2,'0')}))})),focusedCargo:null,draggingChunk:null,
    textMode:['R02','W01','W02','W05'].includes(round.game)||(round.game==='W03'&&(round.cold||face.cold||item?.phase===1)),
    speech:round.game[0]==='S',order:[],orderLabels:[],orderSelected:{},orderSlots:['最大类','下一类','最具体'],fieldsValue:{},sceneValues:{},sceneLabels:{},selectedCards:[],text:'',feedback:'',clipList:[],draft:null,recording:false,
    receipt:round.result||null,resultDetailsOpen:false,previousFeedback:false,explanation:'',incorrectFields:'',done:round.items.filter(i=>i.status!=='open').length}
}
function create(){return {
  data:{mood:'idle',matchIds:[],matchEffect:'',statusBarHeight:20,sending:false,guideOpen:false,playing:false,playingTrack:''},
  onLoad(){this.resizeTimeline()},
  onResize(){this.resizeTimeline()},
  resizeTimeline(){const info=wx.getWindowInfo?wx.getWindowInfo():{statusBarHeight:20,windowWidth:375};this.setData({statusBarHeight:info.statusBarHeight||20,waveWidth:(info.windowWidth||375)*594/750})},
  async fetchView(){
    this.visible=true
    let round=await api.get(sessionPath(this.query.id))
    const before=this.data
    if(!games.some(game=>game.id===round.game))throw new Error('旧版挑战已停用，请返回首页开始新版挑战。')
    await prepareScene(sceneFor(round.game))
    if(round.state==='pending'){
      try{round={...round,state:'settled',result:await api.post(sessionPath(round.id,'/settle'))}}
      catch(e){return {...display(round),settleError:e.message}}
    }
    const patch=this.present(round)
    this.preserveDraft(before,patch)
    return patch
  },
  onShow(){if(this.data.round?.state==='settled')this.loadNextMenu();else if(this.data.round?.state==='active'&&!this.data.guideOpen)audioSettings.enter(this)},
  preserveDraft(before,patch){
    const {round}=patch
    if(round.board||round.state!=='active'||before.round?.id!==round.id||before.round.current_form_id!==round.current_form_id||before.item?.phase!==patch.item?.phase)return
    for(const key of ['text','fieldsValue','sceneValues','sceneLabels','order','orderLabels','orderSelected','focusedCargo','bounds','rangeDirty','soundRange','pendingChoice','draft'])if(before[key]!==undefined)patch[key]=before[key]
    if(round.game==='W04')patch.scenes=this.cargoUsage(patch.scenes,patch.sceneValues)
  },
  present(round){
    round={...round,free_practice:!!(round.free_practice||round.result?.free_practice)}
    const d=display(round)
    d.guide=guideFor(round,d.game)
    d.guideOpen=!!(round.state==='active'&&this.data.round?.id===round.id&&this.data.guideOpen)
    d.experience=experienceFor(round)
    const local=wx.getStorageSync('deci.clips.'+round.id)||{}
    d.clipList=(local[d.item?.form_id]||[]).map(c=>({...c,registered:(d.item.clips||[]).includes(c.id)}))
    d.canCompare=d.clipList.length===2&&d.clipList.every(c=>c.registered)&&!!d.item?.played?.includes('sample')
    const last=d.item?.last_feedback?d.item:[...round.items].reverse().find(i=>i.last_feedback)
    if(last){d.feedback=verdicts[last.last_feedback.verdict]||'';d.explanation=last.last_feedback.explanation||'';d.previousFeedback=last!==d.item}
    if(round.state==='settled'){
      d.resultMenu=menuFor(round)
      d.returnToGarden=!!getApp().globalData.returnToGarden
      d.resultNote=''
      d.resultPulse=false
      d.resultClue=round.items.find(item=>item.completed&&item.last_feedback?.explanation)?.last_feedback.explanation||''
    }
    return d
  },
  async action(action,fields={}){
    if(this.data.guideOpen)return
    if(this.data.round.state!=='active')return
    const target=this.data.item?.form_id
    const signature=JSON.stringify([target,action,fields])
    if(this.pendingAction&&this.pendingAction.signature!==signature)throw new Error('上次操作尚未确认，请先点击“重试上次操作”。')
    if(!this.pendingAction)this.pendingAction={signature,body:{submission_id:id(),action,...(!this.data.round.board?{form_id:target}:{}),...fields}}
    const body=this.pendingAction.body,sequence=this.sequence
    const before=this.data
    this.setData({sending:action==='answer'||action==='complete'})
    try{
      const res=await api.post(sessionPath(this.query.id,'/actions'),body)
      this.pendingAction=null
      if(this.disposed||sequence!==this.sequence)return
      const feedback={...res.feedback}
      this.stopAudio()
      const mood=feedback.verdict==='correct'?'win':feedback.verdict==='incorrect'?'lose':'idle'
      if(body.answer?.ids&&this.data.round.board){
        this.setData({matchIds:body.answer.ids,matchEffect:mood,mood})
        if(wx.vibrateShort&&mood==='win'&&this.data.motion!=='quiet')wx.vibrateShort({type:'light'})
        await new Promise(resolve=>setTimeout(resolve,this.data.motion==='quiet'?0:380))
        if(this.disposed||sequence!==this.sequence)return
      }
      if(this.beforeGameActionResult)await this.beforeGameActionResult(res,before,body)
      if(this.disposed||sequence!==this.sequence)return
      const patch=this.present(res.round)
      this.preserveDraft(before,patch)
      if(action==='record')patch.draft=null
      this.setData({...patch,experience:experienceFor(res.round,feedback,before.round),matchIds:[],matchEffect:'',mood,retryPending:false,feedback:verdicts[feedback.verdict]||'',explanation:feedback.explanation||'',previousFeedback:!!before.item&&before.item.form_id!==patch.item?.form_id,incorrectFields:(feedback.incorrect_fields||[]).map(k=>labels[k]||k).join('、')})
      if(this.afterGameAction)await this.afterGameAction(res,before,body)
      if(res.round.state==='pending'&&!this.data.gameTransition)await this.settlePending()
      else if(['correct','incorrect'].includes(feedback.verdict))audioSettings.cue(this,feedback.verdict,res.round.stage)
      return res
    }catch(e){
      if(e.status&&e.status<500)this.pendingAction=null
      this.setData({retryPending:!!this.pendingAction})
      throw e
    }finally{if(!this.disposed)this.setData({sending:false})}
  },
  retry(){const p=this.pendingAction;if(p){const {action,form_id,submission_id,...fields}=p.body;return this.action(action,fields)}},
  holdGuide(){},
  rewardShop(e){const id=e.currentTarget.dataset.id;wx.navigateTo({url:'/pages/shop/shop'+(id?'?offer='+encodeURIComponent(id):'')})},
  toggleResultDetails(){this.setData({resultDetailsOpen:!this.data.resultDetailsOpen})},
  showGuide(){if(this.data.recording)this.recorder.stop();this.stopAudio();audioSettings.leave(this);this.setData({guideOpen:true})},
  beginGame(){this.setData({guideOpen:false});if(this.data.round?.state==='active')audioSettings.enter(this)},
  answer(answer){return this.action('answer',{answer})},
  choose(e){return this.answer({choice_id:e.currentTarget.dataset.id})},
  type(e){this.setData({text:e.detail.value})},
  async sendText(){
    const text=this.data.text.trim()
    if(!text){wx.showToast({title:'先写下你的答案，我陪你一起想',icon:'none'});return}
    try{return await this.answer({text})}
    catch(error){
      const mask=this.data.face?.mask
      if(error.code!=='INVALID_ACTION'||this.data.round.game!=='W01'||!mask)throw error
      const blanks=Array.from(mask).filter(char=>char==='_').length
      this.setData({experience:{...this.data.experience,tone:'retry',heading:'空位还没填齐',detail:'填上 '+blanks+' 个空位字母，或写出完整单词。这次没有计分。'}})
    }
  },
  field(e){const {key,value}=e.currentTarget.dataset;this.setData({fieldsValue:{...this.data.fieldsValue,[key]:value===undefined?e.detail.value:value}})},
  sendFields(){const missing=this.data.fields.find(f=>!this.data.fieldsValue[f.key]?.trim());if(missing)return this.explainNext('还要填「'+missing.label+'」','这一题需要答完每一部分，再一起核对。');return this.answer({fields:this.data.fieldsValue})},
  card(e){
    if(this.pendingAction)return
    const card=this.data.cards.find(c=>c.id===e.currentTarget.dataset.id),chosen=this.data.selectedCards
    if(!card)return
    if(chosen.includes(card.id)){this.setData({selectedCards:chosen.filter(i=>i!==card.id)});return}
    if(this.data.round.game==='R01'&&card.side==='en'){this.setData({selectedCards:[card.id],mood:'idle'});return}
    if(this.data.round.game==='R01'&&((chosen.length===0&&card.side!=='en')||(chosen.length===1&&card.side!=='zh'))){this.setData({experience:{...this.data.experience,heading:'先找一张英文卡，再找中文小伙伴',detail:'点英文 → 点中文释义，配对后一起回家。',tone:'calm'}});return}
    const ids=chosen.includes(card.id)?chosen.filter(i=>i!==card.id):[...chosen,card.id]
    this.setData({selectedCards:ids})
    if(ids.length===2)return this.answer({ids})
  },
  piece(e){const cid=e.currentTarget.dataset.id,previous=this.data.order;if(this.working||this.pendingAction||!this.data.choices.some(c=>c.id===cid))return;if(previous.length>=3&&!previous.includes(cid)){this.explainNext('路径已经排满','点路径上的词撤回，再换一个。');return}this.setOrder(previous.includes(cid)?previous.filter(v=>v!==cid):[...previous,cid])},
  unsetOrder(e){if(this.working||this.pendingAction)return;const index=Number(e.currentTarget.dataset.index);this.setOrder(this.data.order.filter((_,i)=>i!==index))},
  setOrder(order){this.setData({order,orderLabels:order.map(id=>this.data.choices.find(c=>c.id===id).label),orderSelected:Object.fromEntries(order.map((id,index)=>[id,index+1]))})},
  sendOrder(){if(this.data.order.length===3)return this.answer({ids:this.data.order});return this.explainNext('还差 '+(3-this.data.order.length)+' 个词','从最大类开始，最后放最具体的词。')},
  slot(e){const {scene,key}=e.currentTarget.dataset;const choice=this.data.scenes[scene].choices[Number(e.detail.value)];this.setData({sceneValues:{...this.data.sceneValues,[scene]:{...this.data.sceneValues[scene],[key]:choice.id}},sceneLabels:{...this.data.sceneLabels,[scene]:{...this.data.sceneLabels[scene],[key]:choice.label}}})},
  sendScenes(){const scenes=this.data.scenes.map(s=>this.data.sceneValues[s.index]||{});for(const cargo of this.data.scenes){const slot=cargo.slots.find(s=>!scenes[cargo.index][s.key]);if(slot){this.setData({focusedCargo:{scene:cargo.index,key:slot.key}});return this.explainNext('还有空位没填','找到高亮的空位，点一个词块放进去。')}}return this.answer({scenes})},
  cargoSlot(e){if(!this.working&&!this.pendingAction)this.setData({focusedCargo:{scene:Number(e.currentTarget.dataset.scene),key:e.currentTarget.dataset.key}})},
  cargoUsage(scenes,values){return scenes.map(cargo=>({...cargo,used:Object.fromEntries(Object.values(values[cargo.index]||{}).map(id=>[id,true]))}))},
  assignCargo(scene,key,id){
    const cargo=this.data.scenes[scene],choice=cargo?.choices.find(c=>c.id===id);if(!choice||!cargo.slots.some(s=>s.key===key))return
    const values={...this.data.sceneValues[scene]},labels={...this.data.sceneLabels[scene]}
    for(const slot of Object.keys(values))if(slot!==key&&values[slot]===id){delete values[slot];delete labels[slot]}
    const sceneValues={...this.data.sceneValues,[scene]:{...values,[key]:id}}
    this.setData({sceneValues,scenes:this.cargoUsage(this.data.scenes,sceneValues),sceneLabels:{...this.data.sceneLabels,[scene]:{...labels,[key]:choice.label}},focusedCargo:null})
  },
  loadCargo(e){
    if(this.working||this.pendingAction||Date.now()-(this.lastCargoDrop||0)<350)return
    const {id}=e.currentTarget.dataset,scene=Number(e.currentTarget.dataset.scene),focus=this.data.focusedCargo
    const values=this.data.sceneValues[scene]||{}
    if(focus?.scene!==scene&&Object.values(values).includes(id))return
    const key=focus?.scene===scene?focus.key:this.data.scenes[scene]?.slots.find(s=>!values[s.key])?.key
    if(key)this.assignCargo(scene,key,id)
  },
  dragCargoStart(e){
    if(this.working||this.pendingAction)return
    const point=e.touches?.[0];if(!point)return
    this.dragSource={scene:Number(e.currentTarget.dataset.scene),id:e.currentTarget.dataset.id,x:point.clientX,y:point.clientY}
    this.dragPoint=point;this.dragBoxes=[]
    if(wx.createSelectorQuery){const slots=this.data.scenes.flatMap(s=>s.slots.map(slot=>({scene:s.index,key:slot.key})));wx.createSelectorQuery().selectAll('.cargo-slot').boundingClientRect(boxes=>{this.dragBoxes=(boxes||[]).map((box,i)=>({...box,...slots[i]}))}).exec()}
  },
  dragCargoMove(e){
    const p=e.touches?.[0],source=this.dragSource;if(!p||!source)return
    this.dragPoint=p
    if(Math.hypot(p.clientX-source.x,p.clientY-source.y)<7)return
    const choice=this.data.scenes[source.scene].choices.find(c=>c.id===source.id)
    this.setData({draggingChunk:{label:choice.label,x:p.clientX-45,y:p.clientY-20}})
  },
  dragCargoEnd(e){
    const source=this.dragSource,p=e.changedTouches?.[0]||this.dragPoint;if(!source||!p)return
    if(e.type!=='touchcancel'&&this.data.draggingChunk){const target=this.dragBoxes.find(b=>b.scene===source.scene&&p.clientX>=b.left&&p.clientX<=b.right&&p.clientY>=b.top&&p.clientY<=b.bottom);if(target)this.assignCargo(target.scene,target.key,source.id);this.lastCargoDrop=Date.now()}
    this.dragSource=null;this.setData({draggingChunk:null})
  },
  hint(){return this.action('hint')},
  async useSpellingCard(){
    if(!this.data.round?.spelling_card_count||this.pendingAction)return
    if(await confirm('使用拼写提示卡？','消耗 1 张，显示前两个缺失字母。本题不计独立首答。','使用 1 张')){
      return this.action('tool_hint')
    }
  },
  selectChoice(e){if(!this.working&&!this.pendingAction){const cid=e.currentTarget.dataset.id,choice=this.data.choices.find(c=>c.id===cid);if(!choice)return;this.setData({pendingChoice:cid,mood:'idle',...(this.data.round.game==='H04'&&choice.bounds?{bounds:[...choice.bounds],soundRange:soundRange(choice.bounds,this.data.face.duration_ms),rangeDirty:false}:{})})}},
  updateBound(index,ms){
    const duration=this.data.face.duration_ms,bounds=[...this.data.bounds]
    if(!duration||!Number.isFinite(ms)||![0,1].includes(index))return
    const gap=Math.min(duration,40)
    bounds[index]=Math.max(index?bounds[0]+gap:0,Math.min(index?duration:bounds[1]-gap,ms))
    this.setData({bounds,soundRange:soundRange(bounds,duration),rangeDirty:true,pendingChoice:''})
  },
  changeBound(e){this.updateBound(Number(e.currentTarget.dataset.index),Number(e.detail.value))},
  moveWave(e){
    if(e.detail.source!=='touch'||this.working||this.pendingAction)return
    const index=Number(e.currentTarget.dataset.index),duration=this.data.face.duration_ms
    this.updateBound(index,Math.round(Math.max(0,Math.min(1,e.detail.x/(this.data.waveWidth-38)))*duration/10)*10)
  },
  explainNext(heading,detail){this.setData({experience:{...this.data.experience,heading,detail,tone:'retry'},feedback:heading,explanation:detail,previousFeedback:false,incorrectFields:''})},
  sendInterval(){if(this.data.bounds[0]>=this.data.bounds[1])throw new Error('起点需要早于终点');return this.answer({bounds:this.data.bounds})},
  primary(){
    if(this.working||this.pendingAction)return
    if(this.data.mediaPending)return this.explainNext('先把题目录音听完','点上方播放键，听完后再作答。')
    if(this.data.speech){
      if(this.data.round.game==='S01'&&this.data.clipList.length===2){
        if(!this.data.canCompare){wx.showToast({title:'先同步两段录音，并听完示范声音',icon:'none'});return}
        if(this.data.echoCompared){wx.showToast({title:'从上方选一遍录音，完成本题',icon:'none'});return}
        return this.compare()
      }
      return this.record()
    }
    if(this.data.round.board){wx.showToast({title:this.data.round.game==='R03'?'点选两张互为反义词的卡片':'先点英文卡，再点中文释义',icon:'none'});return}
    if(this.data.round.game==='W04')return this.sendScenes()
    if(this.data.fields.length)return this.sendFields()
    if(this.data.round.game==='R09')return this.sendOrder()
    if(this.data.textMode)return this.sendText()
    if(this.data.round.game==='H04'&&this.data.rangeDirty)return this.sendInterval()
    if(this.data.pendingChoice)return this.choose({currentTarget:{dataset:{id:this.data.pendingChoice}}})
    return this.explainNext(this.data.round.game==='H04'?'先点一个片段':'先选一个答案',this.data.round.game==='H04'?'也可以拖动起点和终点，再点试听。':'选好以后，再点下方按钮核对。')
  },
  reveal(){return this.action('reveal')},
  listen(e){
    if(this.data.recording)return
    const key=e.currentTarget.dataset.key,src=this.data.face.media[key],form=this.data.item.form_id
    return this.playAudio(asset(src),async()=>{
      if(this.data.item?.form_id===form&&!this.data.item.played.includes(key))await this.action('play',{media_id:key})
    },null,'media:'+key)
  },
  audition(){
    if(!this.data.item?.played?.includes('prompt'))return this.explainNext('先把整句听一遍','听完后再来选择目标词的片段。')
    if(!this.data.pendingChoice&&!this.data.rangeDirty)return this.explainNext('先选一个片段','点下面的片段，或者直接拖动时间轴。')
    if(this.data.bounds[0]>=this.data.bounds[1])throw new Error('请先选好起点和终点')
    return this.playAudio(asset(this.data.face.media.prompt),null,this.data.bounds,'interval')
  },
  playAudio(src,onEnded,bounds,track=''){
    this.stopAudio();focus.acquire(this)
    this.setData({playing:true,playingTrack:track})
    return new Promise((resolve,reject)=>{
      const audio=this.audio=wx.createInnerAudioContext();this.audioCancel=resolve
      audio.onError(()=>{if(this.audio!==audio)return;this.audioCancel=null;this.stopAudio();reject(new Error('音频播放失败，请重试'))})
      audio.onEnded(async()=>{if(this.audio!==audio)return;this.audioCancel=null;this.stopAudio();try{if(onEnded)await onEnded();resolve()}catch(e){reject(e)}})
      if(bounds){audio.startTime=bounds[0]/1000;audio.onTimeUpdate?.(()=>{if(this.audio===audio&&audio.currentTime>=bounds[1]/1000)this.stopAudio()})}
      audio.src=src;audio.play()
    })
  },
  stopAudio(){focus.release(this);if(this.audio){this.audio.destroy();this.audio=null}if(this.audioCancel){this.audioCancel();this.audioCancel=null}if(!this.disposed)this.setData({playing:false,playingTrack:''})},
  async record(){
    if(this.data.recording){this.recorder.stop();return}
    if(this.data.game.id==='S01'&&this.data.clipList.length>=2)throw new Error('本题已有两段录音，请回放后对照')
    if(this.data.round.scoring!=='completion')throw new Error('本环境尚未接入私有录音上传服务，无法提交服务端语音评分。')
    this.stopAudio()
    await new Promise((resolve,reject)=>wx.authorize({scope:'scope.record',success:resolve,fail:()=>reject(new Error('请在小程序设置中允许麦克风权限'))}))
    this.recorder=wx.getRecorderManager();this.audible=false;focus.acquire(this)
    if(this.recordFrame)this.recorder.offFrameRecorded(this.recordFrame)
    this.recordFrame=frame=>{const samples=new Int16Array(frame.frameBuffer);let power=0;for(const v of samples)power+=v*v;if(samples.length&&Math.sqrt(power/samples.length)>200)this.audible=true}
    this.recorder.onFrameRecorded(this.recordFrame)
    if(this.recordStop)this.recorder.offStop(this.recordStop)
    this.recordStop=res=>{
      focus.release(this)
      if(this.disposed)return
      this.setData({recording:false})
      if(!this.audible||res.duration<300){wx.showToast({title:'未检测到有效声音，请重新录制',icon:'none'});return}
      // PCM frames provide a real silence check. Wrap the resulting PCM in a
      // WAV container so the local audio player can decode it.
      const fs=wx.getFileSystemManager(),clipId=id(),filePath=wx.env.USER_DATA_PATH+'/'+clipId+'.wav'
      fs.readFile({filePath:res.tempFilePath,success:raw=>{
        const pcm=new Uint8Array(raw.data),wav=new ArrayBuffer(44+pcm.length),v=new DataView(wav),bytes=new Uint8Array(wav)
        const word=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i))}
        word(0,'RIFF');v.setUint32(4,36+pcm.length,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,pcm.length,true);bytes.set(pcm,44)
        fs.writeFile({filePath,data:wav,success:()=>{if(!this.disposed)this.setData({draft:{id:clipId,path:filePath,duration:res.duration,checked:false}})},fail:()=>wx.showToast({title:'录音保存失败，请重录',icon:'none'})})
      },fail:()=>wx.showToast({title:'录音读取失败，请重录',icon:'none'})})
    }
    this.recorder.onStop(this.recordStop)
    if(this.recordError)this.recorder.offError(this.recordError)
    this.recordError=()=>{focus.release(this);if(!this.disposed){this.setData({recording:false});wx.showToast({title:'录音失败，请重试',icon:'none'})}}
    this.recorder.onError(this.recordError)
    this.setData({recording:true,draft:null})
    this.recorder.start({duration:8000,sampleRate:16000,numberOfChannels:1,format:'PCM',frameSize:1})
  },
  async playback(e){if(this.data.recording)return;const clip=e.currentTarget.dataset.id?this.data.clipList.find(c=>c.id===e.currentTarget.dataset.id):this.data.draft;if(clip)await this.playAudio(clip.path,()=>{if(this.data.draft?.id===clip.id)this.setData({draft:{...clip,checked:true}})},null,'clip:'+clip.id)},
  async acceptClip(){
    const clip=this.data.draft;if(!clip?.checked)throw new Error('请先完整回放录音并确认有声音')
    const key='deci.clips.'+this.query.id,local=wx.getStorageSync(key)||{},form=this.data.item.form_id
    if(!(local[form]||[]).some(c=>c.id===clip.id))local[form]=[...(local[form]||[]),clip]
    wx.setStorageSync(key,local)
    await this.action('record',{clip_id:clip.id,duration_ms:clip.duration,audible:true})
  },
  submitSaved(e){const clip=this.data.clipList.find(c=>c.id===e.currentTarget.dataset.id);if(clip)return this.action('record',{clip_id:clip.id,duration_ms:clip.duration,audible:true})},
  compare(){return this.action('compare')},
  complete(e){return this.action('complete',{clip_id:e.currentTarget.dataset.id})},
  defer(){return this.action('defer')},
  finish(){return this.settlePending()},
  async settlePending(){try{const result=await api.post(sessionPath(this.query.id,'/settle'));if(this.disposed)return;audioSettings.cue(this,'finish',this.data.round.stage);this.setData({...this.present({...this.data.round,state:'settled',result}),settleError:'',resultPulse:true});this.loadNextMenu()}catch(error){if(!this.disposed)this.setData({settleError:'保存暂未确认，重试会核对原结果，不会重复发奖。'});throw error}},
  async abandon(){if(await confirm('放弃本局？','已经提交的独立首答会保留。','放弃本局')){await api.post(sessionPath(this.query.id,'/abandon'));this.home()}},
  async loadNextMenu(){
    const {round}=this.data,sequence=this.sequence
    if(round?.state!=='settled'||round.source==='mastery'||!round.book_id||!round.unit_id)return
    try{
      const unit=await api.get(path(round.book_id,round.unit_id),round.free_practice?{mode:'free'}:undefined)
      if(!this.disposed&&this.visible!==false&&this.sequence===sequence&&this.data.round.id===round.id&&!this.data.resultNote)this.setData({resultMenu:menuFor(round,unit)})
    }catch{} // The existing replay actions stay available if the inventory cannot be read.
  },
  async next(e){
    const {round,resultMenu}=this.data,action=e.currentTarget.dataset.action
    if(round?.state!=='settled')return
    if(action==='unit')return this.nextUnit()
    if(action==='map')return this.map()
    if(action==='browse')return this.unit()
    if(round.source==='mastery'||(round.route_step&&action!=='chapter')||!['repeat','mistakes','continue','switch','chapter'].includes(action))return
    const suggestion=resultMenu?.suggestion
    if(action==='switch'&&!suggestion)return this.unit()
    const pick=action==='switch'?suggestion:action==='continue'?(resultMenu?.fresh||{game:round.game}):null
    const payload=action==='chapter'?{source:'map',book_id:round.book_id,unit_id:round.unit_id}:
      pick?practiceBody(round,pick,round.free_practice):{source:action,previous_id:round.id}
    this.setData({replayStarting:action,resultNote:''})
    try{
      const replay=await start(payload)
      if(replay&&!this.disposed&&this.visible!==false)wx.redirectTo({url:url('session',{id:replay.id,quick:1}),fail:()=>wx.showToast({title:'本局已保存，可从首页继续',icon:'none'})})
    }catch(error){
      if(!['EMPTY_POOL','GROUP_UNAVAILABLE','UNIT_LOCKED','CONTENT_UNPUBLISHED'].includes(error.code))throw error
      if(this.disposed)return
      const current=this.data.resultMenu||menuFor(round)
      const alternate=action!=='switch'&&['EMPTY_POOL','GROUP_UNAVAILABLE'].includes(error.code)?current.suggestion:null
      const primary=alternate?{action:'switch',label:'换任务 · '+(alternate.count===1?'1 词速练':alternate.count+' 词')}:{action:'browse',label:'看看其他玩法'}
      this.setData({resultMenu:{...current,...primary,suggestion:alternate},resultNote:'刚才那组暂时不能开局，本局成绩已保留。'})
    }finally{if(!this.disposed)this.setData({replayStarting:''})}
  },
  station(){wx.switchTab({url:'/pages/station/station'})},
  nextUnit(){const next=this.data.receipt?.next_unit;if(next)wx.redirectTo({url:url('training',{book:this.data.round.book_id,unit:next})})},
  map(){wx.redirectTo({url:url('route',{view:'material',book:this.data.round.book_id})})},
  unit(){wx.redirectTo({url:url('training',{book:this.data.round.book_id,unit:this.data.round.unit_id,mode:this.data.round.free_practice?'free':null})})},
  home(){wx.switchTab({url:'/pages/home/home'})},
  gardenReturn(){delete getApp().globalData.returnToGarden;wx.redirectTo({url:'/pages/garden/garden'})},
  back(){if(wx.navigateBack)wx.navigateBack({delta:1,fail:()=>this.home()});else this.home()},
  onHide(){this.visible=false;audioSettings.leave(this);this.stopAudio();if(this.data.recording)this.recorder.stop()},
  onUnload(){this.visible=false;audioSettings.leave(this);this.stopAudio();if(this.recorder){if(this.data.recording)this.recorder.stop();this.recorder.offStop(this.recordStop);this.recorder.offError(this.recordError);this.recorder.offFrameRecorded(this.recordFrame)}}
}}
const actions=['choose','sendText','sendFields','card','sendOrder','sendScenes','sendInterval','hint','useSpellingCard','reveal','listen','audition','record','playback','acceptClip','submitSaved','compare','complete','defer','finish','abandon','next','retry']
module.exports={create,actions}

