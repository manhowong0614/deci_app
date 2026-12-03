const focus=require('./audio-focus')
const audioSettings=require('./game-audio')
const {register,api,confirm}=require('./screen')
const {games,url,sessionPath,start}=require('./training')
const {sceneFor}=require('./game-scenes')
const {guideFor,guideKey}=require('./game-guide')
const {prepareScene}=require('./scene-resources')
const {experienceFor}=require('./game-experience')
const labels={object:'物品',reference:'参照物',relation:'位置关系',position:'句中词形',lemma:'词语原形',form:'目标词形',meaning:'词义',evidence:'语境证据',first:'第一处',second:'第二处',affix:'词缀'}
const verdicts={correct:'答对了',incorrect:'首答已记录，可以继续纠错',stage_completed:'本阶段完成，继续下一阶段',pending_review:'已提交，等待复核',unjudged:'暂未判定，可重试或跳过',completed:'练习完成',revealed:'已查看答案，本题不计独立证据'}
function id(){return 'answer-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
function asset(value){return value?api.resource(value):''}
function display(round){
  const item=round.items.find(i=>i.form_id===round.current_form_id)||null
  const face=item?.face||{}, game=games.find(g=>g.id===round.game)
  if(!game)throw new Error('旧版挑战已停用，请返回首页开始新版挑战。')
  const fields=Object.entries(face.fields||{}).map(([key,value])=>({key,label:labels[key]||key,prompt:typeof value==='string'?value:'',choices:Array.isArray(value)?value:[]}))
  const choices=(face.choices||face.segments||[]).map(c=>({...c,label:c.label||c.text||(c.bounds?c.bounds.join('–')+' ms':c.id),id:c.id||c.choice_id,image:asset(c.image_url)}))
  const cards=(round.board?.cards||[]).filter(c=>!round.board.cleared_card_ids.includes(c.id)).map(c=>({...c,image:asset(c.image_url)}))
  return {round,item,game,face,fields,choices,cards,scene:sceneFor(round.game),echoCompared:!!item?.compared,boardSlots:(round.board?.cards||[]).map(c=>({...c,cleared:round.board.cleared_card_ids.includes(c.id),fontSize:Math.floor(Math.max(27,Math.min(46,230/Array.from(c.label).reduce((n,ch)=>n+(ch.charCodeAt(0)>255?1:.56),0))))})),steps:Array.from({length:round.actual_count},(_,i)=>({id:i,done:i<(round.score?.completed||0)})),wave:Array.from({length:35},(_,i)=>({id:i,height:12+((i*19+7)%47)})),pendingChoice:'',bounds:[0,face.duration_ms||1000],rangeDirty:false,maskLetters:Array.from(face.mask||''),
    media:Object.entries(face.media||{}).map(([key,src])=>({key,src,label:key==='first'?'第一站':key==='second'?'第二站':key==='sample'?'示范录音':'播放声音'})),image:asset(face.image_url),
    scenes:(face.scenes||[]).map((s,index)=>({...s,index,slots:s.slots.map((key,i)=>({key,label:String(i+1).padStart(2,'0')}))})),focusedCargo:null,draggingChunk:null,
    textMode:['R02','W01','W02','W05'].includes(round.game)||(round.game==='W03'&&(round.cold||face.cold||item?.phase===1)),
    speech:round.game[0]==='S',order:[],orderLabels:[],orderSelected:{},orderSlots:['大类别','下一层','更具体'],fieldsValue:{},sceneValues:{},sceneLabels:{},selectedCards:[],text:'',feedback:'',clipList:[],draft:null,recording:false,
    receipt:round.result||null,resultDetailsOpen:false,done:round.items.filter(i=>i.status!=='open').length}
}
function create(){return {
  data:{mood:'idle',matchIds:[],matchEffect:'',statusBarHeight:20,sending:false,guideCompact:false},
  onLoad(){const info=wx.getWindowInfo?wx.getWindowInfo():{statusBarHeight:20,windowWidth:375};this.setData({statusBarHeight:info.statusBarHeight||20,waveWidth:(info.windowWidth||375)*612/750})},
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
    if(round.state==='active'&&this.guideConfirmed===round.id&&!this.disposed&&this.visible!==false){
      audioSettings.enter(this)
    }
    const patch=this.present(round)
    if(!round.board&&round.state==='active'&&before.round?.id===round.id&&before.round.current_form_id===round.current_form_id&&before.item?.phase===patch.item?.phase){
      for(const key of ['text','fieldsValue','sceneValues','sceneLabels','order','orderLabels','orderSelected','focusedCargo','bounds','rangeDirty','pendingChoice'])if(before[key]!==undefined)patch[key]=before[key]
    }
    return patch
  },
  present(round){
    const d=display(round)
    d.guide=guideFor(round,d.game)
    d.guideOpen=round.state==='active'&&this.guideConfirmed!==round.id
    d.guideCompact=!!(wx.getStorageSync('deci.ui.gameGuides')||{})[guideKey(round)]
    d.experience=experienceFor(round)
    const local=wx.getStorageSync('deci.clips.'+round.id)||{}
    d.clipList=(local[d.item?.form_id]||[]).map(c=>({...c,registered:(d.item.clips||[]).includes(c.id)}))
    d.canCompare=d.clipList.length===2&&d.clipList.every(c=>c.registered)&&!!d.item?.played?.includes('sample')
    const last=round.items.find(i=>i.last_feedback)?.last_feedback
    if(last){d.feedback=verdicts[last.verdict]||'';d.explanation=last.explanation||''}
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
      const patch=this.present(res.round)
      if(!res.round.board&&res.round.state==='active'&&before.round?.id===res.round.id&&before.round.current_form_id===res.round.current_form_id&&before.item?.phase===patch.item?.phase){
        for(const key of ['text','fieldsValue','sceneValues','sceneLabels','order','orderLabels','orderSelected','focusedCargo','bounds','rangeDirty','pendingChoice'])if(before[key]!==undefined)patch[key]=before[key]
      }
      this.setData({...patch,experience:experienceFor(res.round,feedback,before.round),matchIds:[],matchEffect:'',mood,retryPending:false,feedback:verdicts[feedback.verdict]||'',explanation:feedback.explanation||'',incorrectFields:(feedback.incorrect_fields||[]).map(k=>labels[k]||k).join('、')})
      if(res.round.state==='pending')await this.settlePending()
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
  showGuide(){if(this.data.recording)this.recorder.stop();this.stopAudio();audioSettings.leave(this);this.setData({guideOpen:true,guideCompact:false})},
  expandGuide(){this.setData({guideCompact:false})},
  beginGame(){const r=this.data.round;this.guideConfirmed=r.id;try{const seen=wx.getStorageSync('deci.ui.gameGuides')||{};wx.setStorageSync('deci.ui.gameGuides',{...seen,[guideKey(r)]:true})}catch{}this.setData({guideOpen:false});if(r.state==='active')audioSettings.enter(this)},
  answer(answer){return this.action('answer',{answer})},
  choose(e){return this.answer({choice_id:e.currentTarget.dataset.id})},
  type(e){this.setData({text:e.detail.value})},
  sendText(){if(this.data.text.trim())return this.answer({text:this.data.text.trim()});wx.showToast({title:'先写下你的答案，我陪你一起想',icon:'none'})},
  field(e){const {key,value}=e.currentTarget.dataset;this.setData({fieldsValue:{...this.data.fieldsValue,[key]:value===undefined?e.detail.value:value}})},
  sendFields(){if(this.data.fields.every(f=>this.data.fieldsValue[f.key]?.trim()))return this.answer({fields:this.data.fieldsValue});throw new Error('请完成所有栏目')},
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
  piece(e){const cid=e.currentTarget.dataset.id,previous=this.data.order;if(!this.data.choices.some(c=>c.id===cid))return;if(previous.length>=3&&!previous.includes(cid)){wx.showToast({title:'先点已选的词撤回，再换一个试试',icon:'none'});return}const order=previous.includes(cid)?previous.filter(v=>v!==cid):[...previous,cid];this.setData({order,orderLabels:order.map(id=>this.data.choices.find(c=>c.id===id).label),orderSelected:Object.fromEntries(order.map(id=>[id,true]))})},
  sendOrder(){if(this.data.order.length===3)return this.answer({ids:this.data.order});throw new Error('请依次选择三个词')},
  slot(e){const {scene,key}=e.currentTarget.dataset;const choice=this.data.scenes[scene].choices[Number(e.detail.value)];this.setData({sceneValues:{...this.data.sceneValues,[scene]:{...this.data.sceneValues[scene],[key]:choice.id}},sceneLabels:{...this.data.sceneLabels,[scene]:{...this.data.sceneLabels[scene],[key]:choice.label}}})},
  sendScenes(){const scenes=this.data.scenes.map(s=>this.data.sceneValues[s.index]||{});if(this.data.scenes.some((s,i)=>s.slots.some(slot=>!scenes[i][slot.key])))throw new Error('请填满所有场景的槽位');return this.answer({scenes})},
  cargoSlot(e){if(!this.working&&!this.pendingAction)this.setData({focusedCargo:{scene:Number(e.currentTarget.dataset.scene),key:e.currentTarget.dataset.key}})},
  assignCargo(scene,key,id){
    const choice=this.data.scenes[scene]?.choices.find(c=>c.id===id);if(!choice)return
    this.setData({sceneValues:{...this.data.sceneValues,[scene]:{...this.data.sceneValues[scene],[key]:id}},sceneLabels:{...this.data.sceneLabels,[scene]:{...this.data.sceneLabels[scene],[key]:choice.label}},focusedCargo:null})
  },
  loadCargo(e){
    if(this.working||this.pendingAction||Date.now()-(this.lastCargoDrop||0)<350)return
    const scene=Number(e.currentTarget.dataset.scene),focus=this.data.focusedCargo
    const key=focus?.scene===scene?focus.key:this.data.scenes[scene].slots.find(s=>!this.data.sceneValues[scene]?.[s.key])?.key
    if(key)this.assignCargo(scene,key,e.currentTarget.dataset.id)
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
  selectChoice(e){if(!this.working&&!this.pendingAction){const cid=e.currentTarget.dataset.id,choice=this.data.choices.find(c=>c.id===cid);this.setData({pendingChoice:cid,mood:'idle',...(this.data.round.game==='H04'&&choice?.bounds?{bounds:[...choice.bounds],rangeDirty:false}:{})})}},
  changeBound(e){const bounds=[...this.data.bounds];bounds[Number(e.currentTarget.dataset.index)]=Number(e.detail.value);this.setData({bounds,rangeDirty:true})},
  moveWave(e){
    if(e.detail.source!=='touch'||this.working||this.pendingAction)return
    const index=Number(e.currentTarget.dataset.index),duration=this.data.face.duration_ms,bounds=[...this.data.bounds]
    bounds[index]=Math.round(Math.max(0,Math.min(1,e.detail.x/(this.data.waveWidth-22)))*duration/10)*10
    this.setData({bounds,rangeDirty:true,pendingChoice:''})
  },
  sendInterval(){if(this.data.bounds[0]>=this.data.bounds[1])throw new Error('起点需要早于终点');return this.answer({bounds:this.data.bounds})},
  primary(){
    if(this.working||this.pendingAction)return
    if((this.data.round.game[0]==='H'||['W02','S03'].includes(this.data.round.game))&&this.data.media.some(m=>!this.data.item?.played?.includes(m.key))){wx.showToast({title:'先完整听一遍题目录音，再作答',icon:'none'});return}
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
    wx.showToast({title:'请先在场景中选择答案',icon:'none'})
  },
  reveal(){return this.action('reveal')},
  listen(e){
    const key=e.currentTarget.dataset.key,src=this.data.face.media[key],form=this.data.item.form_id
    return this.playAudio(asset(src),async()=>{
      if(this.data.item?.form_id===form&&!this.data.item.played.includes(key))await this.action('play',{media_id:key})
    })
  },
  audition(){
    if(!this.data.item?.played?.includes('prompt'))throw new Error('请先完整播放题目录音')
    if(this.data.bounds[0]>=this.data.bounds[1])throw new Error('请先选好起点和终点')
    return this.playAudio(asset(this.data.face.media.prompt),null,this.data.bounds)
  },
  playAudio(src,onEnded,bounds){
    this.stopAudio();focus.acquire(this)
    this.setData({playing:true})
    return new Promise((resolve,reject)=>{
      const audio=this.audio=wx.createInnerAudioContext();this.audioCancel=resolve
      audio.onError(()=>{if(this.audio!==audio)return;this.audioCancel=null;this.stopAudio();reject(new Error('音频播放失败，请重试'))})
      audio.onEnded(async()=>{if(this.audio!==audio)return;this.audioCancel=null;this.stopAudio();try{if(onEnded)await onEnded();resolve()}catch(e){reject(e)}})
      if(bounds){audio.startTime=bounds[0]/1000;audio.onTimeUpdate?.(()=>{if(this.audio===audio&&audio.currentTime>=bounds[1]/1000)this.stopAudio()})}
      audio.src=src;audio.play()
    })
  },
  stopAudio(){focus.release(this);if(this.audio){this.audio.destroy();this.audio=null}if(this.audioCancel){this.audioCancel();this.audioCancel=null}if(!this.disposed)this.setData({playing:false})},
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
  async playback(e){const clip=e.currentTarget.dataset.id?this.data.clipList.find(c=>c.id===e.currentTarget.dataset.id):this.data.draft;if(clip)await this.playAudio(clip.path,()=>{if(this.data.draft?.id===clip.id)this.setData({draft:{...clip,checked:true}})})},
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
  async settlePending(){try{const result=await api.post(sessionPath(this.query.id,'/settle'));if(this.disposed)return;audioSettings.cue(this,'finish',this.data.round.stage);this.setData({...this.present({...this.data.round,state:'settled',result}),settleError:''})}catch(error){if(!this.disposed)this.setData({settleError:'保存暂未确认，重试会核对原结果，不会重复发奖。'});throw error}},
  async abandon(){if(await confirm('放弃本局？','已经提交的独立首答会保留。','放弃本局')){await api.post(sessionPath(this.query.id,'/abandon'));this.home()}},
  async next(e){try{const round=await start({source:e.currentTarget.dataset.action,previous_id:this.query.id});if(round)wx.redirectTo({url:url('session',{id:round.id})})}catch(error){if(!['EMPTY_POOL','GROUP_UNAVAILABLE'].includes(error.code))throw error;wx.showToast({title:'这组练完啦，换个玩法继续吧',icon:'none'});this.unit()}},
  station(){wx.switchTab({url:'/pages/station/station'})},
  nextUnit(){const next=this.data.receipt?.next_unit;if(next)wx.redirectTo({url:url('training',{book:this.data.round.book_id,unit:next})})},
  map(){wx.redirectTo({url:url('route',{view:'material',book:this.data.round.book_id})})},
  unit(){wx.redirectTo({url:url('training',{book:this.data.round.book_id,unit:this.data.round.unit_id})})},
  home(){wx.switchTab({url:'/pages/home/home'})},
  back(){if(wx.navigateBack)wx.navigateBack({delta:1,fail:()=>this.home()});else this.home()},
  onHide(){this.visible=false;audioSettings.leave(this);this.stopAudio();if(this.data.recording)this.recorder.stop()},
  onUnload(){this.visible=false;audioSettings.leave(this);this.stopAudio();if(this.recorder){if(this.data.recording)this.recorder.stop();this.recorder.offStop(this.recordStop);this.recorder.offError(this.recordError);this.recorder.offFrameRecorded(this.recordFrame)}}
}}
const actions=['choose','sendText','sendFields','card','sendOrder','sendScenes','sendInterval','hint','reveal','listen','audition','record','playback','acceptClip','submitSaved','compare','complete','defer','finish','abandon','next','retry']
module.exports={create,actions}

