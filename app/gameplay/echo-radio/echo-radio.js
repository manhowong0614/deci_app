const practiceCatalog=require('../../lib/practice-catalog')
const api=require('../../lib/api')
const {guidedPage,changedLesson}=require('../shared/game-guide')
const recorder=require('../shared/local-recorder')
const route='/practice/rounds'
const game='echo-radio'
const key=()=>`radio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const idPattern=/^[\w-]{16,96}$/
const levels=[42,68,36,80,55,91,43,75,56,36,81,62,93,38,72,46]

guidedPage('radio',{
  data:{loading:true,error:'',lessonNo:1,unit:1,lessonTitle:'',units:[],lessons:[],chooser:false,run:null,
    busy:false,recording:false,micStarting:false,micHelp:false,playing:'',takes:[],notice:'',levels},
  onLoad(query={}){
    this.active=true;this.visible=true;this.permissionEpoch=0
    this.storage=`deci.course.echo-radio:${api.base()}`
    return this.load(Number(query.lesson)||1)
  },
  onShow(){this.visible=true},
  onHide(){this.visible=false;this.permissionEpoch++;this.stopAudio();this.releaseMic()},
  onUnload(){this.active=false;this.onHide();this.clearTakes()},
  async load(wanted){
    if(this.loading)return
    this.loading=true;this.setData({loading:true,error:''})
    try{
      const result=await practiceCatalog.lessons()
      if(!this.active)return
      this.catalog=result.lessons.filter(row=>row.preview_modes?.speak>0)
      const lesson=this.catalog.find(row=>row.lesson_no===wanted)||this.catalog[0]
      if(!lesson)throw new Error('暂时没有可以跟读的内容。')
      this.setData({units:[...new Set(this.catalog.map(row=>row.unit_no))]})
      await this.openLesson(lesson,false)
    }catch(e){if(this.active)this.setData({error:e.message||'暂时没连上电台。'})}
    finally{this.loading=false;if(this.active)this.setData({loading:false})}
  },
  retry(){return this.load(this.data.lessonNo)},
  showChooser(){
    if(!this.data.busy&&!this.data.recording&&!this.data.micStarting){this.stopAudio();this.setData({chooser:true})}
  },
  closeChooser(){this.setData({chooser:false})},
  idle(){},
  pickUnit(e){
    const unit=Number(e.currentTarget.dataset.unit)
    this.setData({unit,lessons:this.catalog.filter(row=>row.unit_no===unit)})
  },
  async pickLesson(e){
    if(this.data.busy||this.data.recording||this.data.micStarting)return
    const lesson=this.catalog.find(row=>row.lesson_no===Number(e.currentTarget.dataset.lesson))
    if(!lesson)return
    if(lesson.lesson_no===this.data.lessonNo&&this.data.run){this.closeChooser();return}
    await this.switchLesson(lesson,false)
  },
  replay(){
    const lesson=this.catalog?.find(row=>row.lesson_no===this.data.lessonNo)
    if(lesson&&!this.data.busy)return this.switchLesson(lesson,true)
  },
  async switchLesson(lesson,fresh){
    this.setData({busy:true,notice:''})
    try{await this.openLesson(lesson,fresh)}
    catch(e){if(this.active)this.setData({chooser:false,notice:e.message||'电台暂时没打开，请重试。'})}
    finally{if(this.active)this.setData({busy:false})}
  },
  async openLesson(lesson,fresh){
    this.stopAudio();this.releaseMic()
    const slot=`${this.storage}:${lesson.lesson_no}`
    const saved=!fresh&&wx.getStorageSync(slot)
    let run
    if(typeof saved==='string'&&idPattern.test(saved)){
      try{
        const current=await api.coursePreview('GET',`${route}/${saved}`)
        if(current.game===game&&current.lesson_no===lesson.lesson_no)run=current
      }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
    }
    if(!run){
      if(this.startIntent?.slot!==slot)this.startIntent={slot,key:key()}
      run=await api.coursePreview('POST',route,{lesson_no:lesson.lesson_no,mode:'speak',game,start_key:this.startIntent.key})
      this.startIntent=null
    }
    if(!this.active)return
    wx.setStorageSync(slot,run.id)
    this.clearTakes();this.pending=null
    this.setData({run,lessonNo:lesson.lesson_no,lessonTitle:lesson.title,unit:lesson.unit_no,
      lessons:this.catalog.filter(row=>row.unit_no===lesson.unit_no),chooser:false,notice:'',micHelp:false,error:''})
  },
  stopAudio(){
    if(this.player){const prior=this.player;this.player=null;prior.destroy()}
    if(this.active&&this.data.playing)this.setData({playing:''})
  },
  play(path,label,after){
    if(!this.active||!this.visible||!path||this.data.recording||this.data.micStarting||this.data.busy)return
    if(!wx.createInnerAudioContext){this.setData({notice:'当前环境不支持播放音频。'});return}
    this.stopAudio()
    const player=this.player=wx.createInnerAudioContext()
    const valid=()=>this.active&&this.visible&&this.player===player
    player.onError(()=>{if(valid()){this.stopAudio();this.setData({notice:'没能播放这段声音，可以再试一次。'})}})
    player.onEnded(()=>{if(valid()){this.stopAudio();after?.()}})
    this.setData({playing:label,notice:''})
    player.src=path;player.play()
  },
  hear(){
    const run=this.data.run
    if(!run?.item?.audio_url)return
    this.play(api.resource(run.item.audio_url),'reference',()=>{
      if(this.data.run?.item?.id===run.item.id&&!this.data.run.heard)return this.submit('heard',null)
    })
  },
  async record(){
    if(this.data.recording){recorder.stop(this);return}
    const run=this.data.run
    if(!this.visible||!run?.heard||!run.item||this.data.takes.length>=2||this.data.micStarting||this.data.busy)return
    this.stopAudio()
    const access=++this.permissionEpoch
    const valid=()=>this.active&&this.visible&&this.permissionEpoch===access&&this.data.run?.item?.id===run.item.id
    this.setData({notice:'',micStarting:true,micHelp:false})
    try{
      if(wx.requirePrivacyAuthorize)await new Promise((ok,no)=>wx.requirePrivacyAuthorize({success:ok,fail:no}))
      if(!valid())return
      await new Promise((ok,no)=>wx.authorize({scope:'scope.record',success:ok,fail:no}))
    }catch(_){if(valid())this.setData({notice:'请允许麦克风权限，再回到电台录音。',micStarting:false,micHelp:!!wx.openSetting});return}
    if(!valid())return
    try{
      recorder.start(this,{
        startedCallback:()=>{if(valid())this.setData({recording:true,micStarting:false})},
        finish:clip=>{
          if(!valid()){recorder.removeClip(clip?.tempFilePath);return}
          this.setData({recording:false,micStarting:false})
          if(!clip?.tempFilePath||!Number.isFinite(clip.duration)||clip.duration<500||clip.duration>15000){
            recorder.removeClip(clip?.tempFilePath);this.setData({notice:'这段没有录完整，读完一句再停。'});return
          }
          const entry={id:key(),path:clip.tempFilePath,duration:Math.round(clip.duration),reviewed:false}
          this.setData({takes:[...this.data.takes,entry],notice:'录好了。先回听，再选要保留的这一段。'})
        },
        fail:e=>{if(valid())this.setData({notice:e.message||'录音没有成功。',recording:false,micStarting:false})},
      })
    }catch(e){if(valid())this.setData({notice:e.message||'当前环境暂不支持录音。',recording:false,micStarting:false})}
  },
  permissionSettings(){wx.openSetting?.({fail:()=>{if(this.active)this.setData({notice:'请在微信中手动开启麦克风权限。'})}})},
  releaseMic(){
    recorder.discard(this)
    if(this.active)this.setData({recording:false,micStarting:false})
  },
  clearTakes(){
    for(const clip of this.data.takes)recorder.removeClip(clip.path)
    if(this.active)this.setData({takes:[]})
  },
  forgetTake(e){
    if(this.data.recording||this.data.micStarting||this.data.busy)return
    const id=e.currentTarget.dataset.take
    const clip=this.data.takes.find(row=>row.id===id)
    if(!clip)return
    if(this.data.playing===id)this.stopAudio()
    recorder.removeClip(clip.path)
    this.setData({takes:this.data.takes.filter(row=>row.id!==id),notice:''})
  },
  hearTake(e){
    const clip=this.data.takes.find(row=>row.id===e.currentTarget.dataset.take)
    if(clip)this.play(clip.path,clip.id,()=>{
      if(this.data.takes.some(row=>row.id===clip.id)&&!clip.reviewed)return this.submit('audition',clip)
    })
  },
  keepTake(e){
    if(this.data.playing)return
    const clip=this.data.takes.find(row=>row.id===e.currentTarget.dataset.take)
    if(clip?.reviewed)return this.submit('checked',clip)
  },
  async submit(action,clip){
    const run=this.data.run
    if(!run?.item||this.data.busy||this.data.recording||this.data.micStarting)return
    const value=clip?{clip_id:clip.id,duration_ms:clip.duration}:null
    const data={item_id:run.item.id,action,value}
    const signature=JSON.stringify([run.id,data])
    if(this.pending?.signature!==signature)this.pending={signature,key:key()}
    this.setData({busy:true,notice:''})
    try{
      const result=await api.coursePreview('POST',`${route}/${run.id}/actions`,{...data,request_key:this.pending.key})
      if(!this.active||this.data.run?.id!==run.id)return
      this.pending=null
      this.setData({run:result})
      if(action==='audition')this.setData({takes:this.data.takes.map(row=>row.id===clip.id?{...row,reviewed:true}:row),notice:'已回听，可以保留这次，也可以再录一段。'})
      if(action==='checked'){this.stopAudio();this.clearTakes();this.setData({notice:''})}
    }catch(e){
      if(!this.active)return
      if(e.status&&e.status<500)this.pending=null
      if(['STALE_CARDS','ROUND_COMPLETE'].includes(e.code)){
        try{const refreshed=await api.coursePreview('GET',`${route}/${run.id}`);if(this.active){this.clearTakes();this.setData({run:refreshed})}}catch(_){/* keep the visible state */}
      }
      if(this.active)this.setData({notice:e.message||'操作没有确认，请再试一次。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
},{replay:true,pickLesson:{when:changedLesson}})
