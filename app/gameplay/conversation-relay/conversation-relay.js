const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const recorder=require('../shared/local-recorder')
const route='/practice/rounds'
const game='conversation-relay'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`relay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`

guidedPage('relay',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,reply:null,quiet:false,
    playing:'',recording:false,micStarting:false,micHelp:false,hasClip:false,reviewed:false},
  onLoad(){this.active=true;this.visible=true;this.epoch=0;return this.load(false)},
  onShow(){this.visible=true},
  onHide(){
    this.visible=false
    this.epoch++
    this.stopAudio()
    recorder.discard(this)
    this.clearClip()
    if(this.data.pending&&this.request?.action==='audition'){
      this.request=null
      if(this.active)this.setData({pending:false,notice:''})
    }
    if(this.active)this.setData({recording:false,micStarting:false})
  },
  onUnload(){this.active=false;this.onHide()},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy||this.data.recording||this.data.micStarting)return
    this.stopAudio()
    this.clearClip()
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.conversation-relay:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===game&&current.lesson_no===1)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{lesson_no:1,mode:'speak',game,start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||(!run.complete&&!run.item?.audio_url))throw new Error('没有收到对话开场音频，请重试。')
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'接力小屋暂时打不开。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){this.setData({run,reply:null,notice:'',pending:false,limit:false,micHelp:false})},
  next(){this.setData({reply:null,notice:''})},
  stopAudio(){
    clearTimeout(this.audioTimer)
    if(this.player){const player=this.player;this.player=null;player.destroy()}
    if(this.active&&this.data.playing)this.setData({playing:''})
  },
  clearClip(){
    if(this.clip)recorder.removeClip(this.clip.path)
    this.clip=null
    if(this.active)this.setData({hasClip:false,reviewed:false})
  },
  play(src,label,after){
    const {busy,playing,recording,micStarting,pending,limit}=this.data
    if(!this.visible||busy||playing||recording||micStarting||pending||limit)return
    if(!wx.createInnerAudioContext){this.setData({notice:'当前环境不支持播放音频。'});return}
    try{
      const item=this.data.run?.item?.id
      const player=this.player=wx.createInnerAudioContext()
      const valid=()=>this.active&&this.visible&&this.player===player&&this.data.run?.item?.id===item
      const fail=()=>{if(valid()){this.stopAudio();this.setData({notice:'这段声音没有播完，可以重新播放。'})}}
      player.onError(fail)
      player.onEnded(()=>{if(valid()){this.stopAudio();after()}})
      this.audioTimer=setTimeout(fail,17000)
      this.setData({playing:label,notice:''})
      player.src=src
      player.play()
    }catch(_){
      this.stopAudio()
      if(this.active)this.setData({notice:'这段声音没能打开，请再试一次。'})
    }
  },
  hear(){
    const run=this.data.run
    if(!run?.item)return
    try{this.play(api.resource(run.item.audio_url),'partner',()=>{if(!this.data.run.heard)this.submit('heard')})}
    catch(_){this.setData({notice:'暂时无法打开小得的音频。'})}
  },
  async record(){
    if(this.data.recording){recorder.stop(this);return}
    const {run,busy,playing,pending,limit,micStarting,reply}=this.data
    if(!this.visible||!run?.heard||!run.item||busy||playing||pending||limit||micStarting||reply)return
    const epoch=++this.epoch
    const valid=()=>this.active&&this.visible&&epoch===this.epoch&&run.item.id===this.data.run?.item?.id
    this.setData({micStarting:true,notice:'',micHelp:false})
    try{
      if(wx.requirePrivacyAuthorize)await new Promise((ok,no)=>wx.requirePrivacyAuthorize({success:ok,fail:no}))
      if(!valid())return
      if(wx.authorize)await new Promise((ok,no)=>wx.authorize({scope:'scope.record',success:ok,fail:no}))
    }catch(_){
      if(valid())this.setData({notice:'请允许麦克风权限，再回来说一句。',micStarting:false,micHelp:!!wx.openSetting})
      return
    }
    if(!valid())return
    try{
      recorder.start(this,{
        startedCallback:()=>{if(valid())this.setData({recording:true,micStarting:false})},
        finish:clip=>{
          if(!valid()){recorder.removeClip(clip?.tempFilePath);return}
          this.setData({recording:false,micStarting:false})
          if(!clip?.tempFilePath||!Number.isFinite(clip.duration)||clip.duration<500||clip.duration>15000){
            recorder.removeClip(clip?.tempFilePath)
            this.setData({notice:'录音太短或不完整，可以重新说一句。'})
            return
          }
          this.clearClip()
          this.clip={id:key(),path:clip.tempFilePath,duration:Math.round(clip.duration)}
          this.setData({hasClip:true,notice:'录好了。先听听自己说的这一句。'})
        },
        fail:e=>{if(valid())this.setData({notice:e.message||'没有录成功。',recording:false,micStarting:false})},
      })
    }catch(e){if(valid())this.setData({notice:e.message||'当前环境无法录音。',recording:false,micStarting:false})}
  },
  settings(){wx.openSetting?.({fail:()=>{if(this.active)this.setData({notice:'可在微信设置里开启麦克风权限。'})}})},
  hearSelf(){
    const clip=this.clip
    if(clip)this.play(clip.path,'self',()=>{
      if(this.clip===clip&&!this.data.reviewed)this.submit('audition',clip)
    })
  },
  handOff(){
    if(this.data.reviewed&&this.clip)return this.submit('checked',this.clip)
  },
  submit(action,clip){
    const {run,busy,playing,recording,micStarting,limit,reply}=this.data
    if(!this.visible||!run?.item||busy||playing||recording||micStarting||limit||reply||this.request)return
    this.request={id:run.id,item_id:run.item.id,action,value:clip?{clip_id:clip.id,duration_ms:clip.duration}:null,request_key:key()}
    return this.send()
  },
  async send(){
    if(this.data.busy||!this.request)return
    const {id,...body}=this.request
    this.setData({busy:true,notice:'',pending:false})
    try{
      const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
      this.request=null
      if(!this.active)return
      this.present(run)
      if(body.action==='audition'&&this.clip?.id===body.value.clip_id){
        this.setData({reviewed:true,notice:'听完了。满意就交棒，也可以重录。'})
      }
      if(body.action==='checked'&&run.last?.verdict==='relayed'){
        this.clearClip()
        this.setData({reply:run.last})
      }
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND','AUDIO_NOT_PLAYED'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='CLIP_NOT_REVIEWED'){
        this.request=null
        this.setData({reviewed:false,notice:'请完整回听这段录音，再交棒。'})
      }else if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮对话已达到操作上限，可以再开一轮。'})
      }else if(body.action==='audition'&&!this.clip){
        this.request=null
        this.setData({notice:'这段录音已清除，可以重新录制。'})
      }else this.setData({pending:true,notice:'刚才的接力没收到回执，可以重试。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
})
