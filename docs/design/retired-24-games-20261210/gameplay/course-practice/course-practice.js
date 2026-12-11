const api=require('../../lib/api')
const route='/practice/rounds'
const key=()=>`lesson-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const modes=[['recognize','认词','◆','英汉配对'],['listen','听力','♫','听音选词义'],['spell','拼写','Aa','按词义写单词'],['speak','口语','◉','跟读并回听'],['phrase','词组','✦','选出合适的词组'],['sentence','句子','▣','按顺序连接词块']]

Page({
  data:{loading:true,error:'',unit:1,lessonNo:1,units:[],lessons:[],modeCards:[],mode:'',run:null,answer:'',selected:[],
    notice:'',saving:false,feedback:null,playing:false,recording:false,clipReady:false,clipChecked:false},
  onLoad(query={}){this.open=true;this.catalog(query.lesson)},
  onHide(){this.stopAudio();this.removeRecorder()},
  onUnload(){this.open=false;this.onHide()},
  async catalog(wanted){
    this.setData({loading:true,error:''})
    try{
      const result=await api.coursePreview('GET','/lessons')
      if(!this.open)return
      this.rows=result.lessons
      const row=this.rows.find(l=>l.lesson_no===Number(wanted))||this.rows[0]
      if(!row)throw new Error('教材目录暂未开放。')
      this.setData({units:[...new Set(this.rows.map(l=>l.unit_no))]})
      this.showLessons(row.unit_no,row.lesson_no)
    }catch(e){if(this.open)this.setData({error:e.message||'无法加载教材目录'})}
    finally{if(this.open)this.setData({loading:false})}
  },
  reloadCatalog(){return this.catalog(this.data.lessonNo)},
  showLessons(unit,number){
    const lessons=this.rows.filter(row=>row.unit_no===unit)
    const lesson=lessons.find(l=>l.lesson_no===number)||lessons[0]
    this.setData({unit,lessons,lessonNo:lesson.lesson_no,lessonTitle:lesson.title,wordCount:lesson.word_count,
      modeCards:modes.map(([id,title,icon,description])=>({id,title,icon,description,count:lesson.preview_modes?.[id]||0}))})
  },
  pickUnit(e){this.showLessons(Number(e.currentTarget.dataset.unit))},
  pickLesson(e){this.showLessons(this.data.unit,Number(e.currentTarget.dataset.lesson))},
  async openMode(e){
    const mode=e.currentTarget.dataset.mode,no=this.data.lessonNo
    const card=this.data.modeCards.find(c=>c.id===mode)
    if(!card?.count||this.data.saving)return
    if(mode==='recognize'){wx.navigateTo({url:`/gameplay/word-match/word-match?lesson=${no}`});return}
    return this.begin(mode,no,false)
  },
  storage(mode,no){return `deci.course.practice:${api.base()}:${no}:${mode}`},
  async begin(mode,no,replay){
    this.setData({saving:true,notice:''})
    const storage=this.storage(mode,no)
    try{
      const last=!replay&&wx.getStorageSync(storage)
      if(last){
        try{
          const run=await api.coursePreview('GET',`${route}/${last}`)
          if(run.lesson_no===no&&run.mode===mode){this.present(run);return}
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(this.startIntent?.storage!==storage)this.startIntent={storage,key:key()}
      const run=await api.coursePreview('POST',route,{mode,lesson_no:no,start_key:this.startIntent.key})
      this.startIntent=null
      if(!this.open)return
      wx.setStorageSync(storage,run.id)
      this.present(run)
    }catch(e){if(this.open)this.setData({notice:e.message})}
    finally{if(this.open)this.setData({saving:false})}
  },
  present(run){
    if(!this.open)return
    this.resetClip()
    this.nextRun=null
    this.setData({mode:run.mode,run,modeTitle:modes.find(x=>x[0]===run.mode)?.[1]||'',answer:'',selected:[],feedback:null,notice:'',
      clipReady:false,clipChecked:false})
  },
  replay(){if(!this.data.saving)return this.begin(this.data.mode,this.data.lessonNo,true)},
  backToCourse(){
    this.stopAudio();this.removeRecorder();this.resetClip();this.nextRun=null
    this.setData({mode:'',run:null,feedback:null,notice:'',clipReady:false,clipChecked:false})
  },
  async action(action,value){
    const run=this.data.run
    if(!run?.item||this.data.saving||this.data.feedback)return
    this.setData({saving:true,notice:''})
    const payload={item_id:run.item.id,action,value}
    const signature=JSON.stringify([run.id,payload])
    if(this.pending?.signature!==signature)this.pending={signature,key:key()}
    try{
      const result=await api.coursePreview('POST',`${route}/${run.id}/actions`,{...payload,request_key:this.pending.key})
      if(this.data.run?.id!==run.id||!this.open)return
      this.pending=null
      if(action==='heard')this.setData({run:result})
      else{this.nextRun=result;this.setData({feedback:result.last})}
    }catch(e){
      if(!this.open||this.data.run?.id!==run.id)return
      if(e.status&&e.status<500)this.pending=null
      if(e.code==='STALE_CARDS'||e.code==='ROUND_COMPLETE'){
        try{this.present(await api.coursePreview('GET',`${route}/${run.id}`))}catch(_){/* keep the last board */}
      }
      this.setData({notice:e.message||'提交失败，请重试。'})
    }finally{if(this.open)this.setData({saving:false})}
  },
  next(){if(this.nextRun)this.present(this.nextRun)},
  typeAnswer(e){this.setData({answer:e.detail.value})},
  spell(){if(this.data.answer.trim())return this.action('answer',this.data.answer.trim())},
  choose(e){
    if(this.data.mode==='listen'&&!this.data.run.heard)return
    return this.action('answer',e.currentTarget.dataset.id)
  },
  addChunk(e){
    if(this.data.feedback||this.data.saving)return
    const id=e.currentTarget.dataset.id
    const chosen=this.data.selected
    if(chosen.length>=this.data.run.item.slots||chosen.some(x=>x.id===id))return
    const value=this.data.run.item.options.find(x=>x.id===id)
    if(value)this.setData({selected:[...chosen,value],picked:{...this.data.picked,[id]:true}})
  },
  removeChunk(e){
    if(this.data.feedback||this.data.saving)return
    const id=e.currentTarget.dataset.id,picked={...this.data.picked}
    delete picked[id]
    this.setData({selected:this.data.selected.filter(x=>x.id!==id),picked})
  },
  sentence(){
    if(this.data.selected.length===this.data.run.item.slots)return this.action('answer',this.data.selected.map(x=>x.id))
  },
  resetClip(){this.clip=null;if(this.open)this.setData({picked:{},clipReady:false,clipChecked:false})},
  playAudio(path,finished){
    if(!path||!this.open)return
    this.stopAudio()
    const player=this.audio=wx.createInnerAudioContext()
    const active=()=>this.open&&this.audio===player
    player.onEnded(()=>{if(!active())return;this.stopAudio();finished?.()})
    player.onError(()=>{if(!active())return;this.stopAudio();this.setData({notice:'音频未能播放，可以重试。'})})
    this.setData({playing:true,notice:''})
    player.src=path
    player.play()
  },
  stopAudio(){if(this.audio){const audio=this.audio;this.audio=null;audio.destroy()}if(this.open)this.setData({playing:false})},
  hear(){
    const run=this.data.run
    if(!run?.item?.audio_url||this.data.recording||this.data.saving||this.data.feedback)return
    this.playAudio(api.resource(run.item.audio_url),()=>{if(this.data.run?.item?.id===run.item.id&&!this.data.run.heard)this.action('heard',null)})
  },
  async record(){
    if(this.data.recording){this.recorder?.stop();return}
    if(!this.data.run?.heard||this.data.mode!=='speak'||this.data.saving||this.data.feedback)return
    this.stopAudio();this.removeRecorder();this.resetClip()
    const expected=this.data.run.item.id
    try{
      await new Promise((resolve,reject)=>wx.authorize({scope:'scope.record',success:resolve,fail:reject}))
      if(!this.open||this.data.run?.item?.id!==expected)return
      const recorder=this.recorder=wx.getRecorderManager()
      this.recorderStop=clip=>{
        if(!this.open||this.recorder!==recorder||this.data.run?.item?.id!==expected)return
        this.setData({recording:false})
        if(!clip.tempFilePath||!Number.isFinite(clip.duration)||clip.duration<500){this.setData({notice:'录音太短，读完一句再停。'});return}
        this.clip={path:clip.tempFilePath,duration:Math.round(clip.duration)}
        this.setData({clipReady:true,clipChecked:false})
      }
      this.recorderError=()=>{if(this.open&&this.recorder===recorder)this.setData({recording:false,notice:'无法录音，请检查麦克风权限。'})}
      recorder.onStop(this.recorderStop);recorder.onError(this.recorderError)
      this.setData({recording:true,notice:''})
      recorder.start({duration:12000,sampleRate:16000,numberOfChannels:1,format:'mp3'})
    }catch(_){if(this.open)this.setData({recording:false,notice:'请在小程序设置中允许麦克风权限，再重试。'})}
  },
  removeRecorder(){
    const recorder=this.recorder
    this.recorder=null
    if(!recorder)return
    recorder.offStop?.(this.recorderStop);recorder.offError?.(this.recorderError)
    if(this.data.recording)recorder.stop()
    if(this.open)this.setData({recording:false})
  },
  hearClip(){
    const clip=this.clip
    if(clip&&!this.data.recording)this.playAudio(clip.path,()=>{if(this.clip===clip)this.setData({clipChecked:true})})
  },
  finishSpeaking(){
    if(this.clip&&this.data.clipChecked)return this.action('checked',this.clip.duration)
  },
})
