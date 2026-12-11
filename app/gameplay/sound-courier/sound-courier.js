const practiceCatalog=require('../../lib/practice-catalog')
const api=require('../../lib/api')
const {guidedPage,changedLesson}=require('../shared/game-guide')
const path='/practice/rounds'
const game='sound-courier'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`courier-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const letters='ABCD'
const statements=['树屋邮局','松果小街','森林驿站']

function pointer(e,finished=false){
  const touch=(finished?e.changedTouches:e.touches)?.[0]
  return touch&&Number.isFinite(touch.clientX)&&Number.isFinite(touch.clientY)?{x:touch.clientX,y:touch.clientY}:null
}

guidedPage('courier',{
  data:{loading:true,error:'',unit:1,lessonNo:1,lessonTitle:'',lessons:[],units:[],chooser:false,run:null,mailboxes:[],
    nickname:'小得',station:'树屋邮局',truckX:5,percent:0,dragging:false,ghostX:0,ghostY:0,playing:false,busy:false,
    sound:true,feedback:'',marked:'',message:'听清包裹的声音，再选邮筒。'},
  onLoad(query={}){
    this.active=true
    this.visible=true
    this.storage=`deci.course.courier:${api.base()}`
    const lesson=Number(query.lesson)
    return this.load(Number.isInteger(lesson)?lesson:1)
  },
  onShow(){this.visible=true},
  onHide(){this.visible=false;this.cancelDrag();this.stopPlayback();this.stopEffects()},
  onUnload(){this.active=false;clearTimeout(this.advanceTimer);this.onHide()},
  async load(wanted){
    if(this.loading)return
    this.loading=true
    this.setData({loading:true,error:''})
    try{
      const data=await practiceCatalog.lessons()
      if(!this.active)return
      this.catalog=data.lessons.filter(row=>row.preview_modes?.listen>0)
      const row=this.catalog.find(r=>r.lesson_no===wanted)||this.catalog[0]
      if(!row)throw new Error('目前没有可投递的听力包裹。')
      this.setData({units:[...new Set(this.catalog.map(r=>r.unit_no))]})
      await this.openLesson(row,false)
    }catch(e){if(this.active)this.setData({error:e.message||'邮局暂时没有连接上。'})}
    finally{this.loading=false;if(this.active)this.setData({loading:false})}
  },
  retry(){return this.load(this.data.lessonNo)},
  showChooser(){if(!this.data.busy&&!this.loading){this.stopPlayback();this.setData({chooser:true})}},
  closeChooser(){this.setData({chooser:false})},
  idle(){},
  pickUnit(e){
    const unit=Number(e.currentTarget.dataset.unit)
    this.setData({unit,lessons:this.catalog.filter(row=>row.unit_no===unit)})
  },
  async pickLesson(e){
    if(this.data.busy||this.loading)return
    const row=this.catalog.find(r=>r.lesson_no===Number(e.currentTarget.dataset.lesson))
    if(!row)return
    this.closeChooser()
    if(row.lesson_no!==this.data.lessonNo||!this.data.run)await this.switchTo(row,false)
    else this.setData({unit:row.unit_no,lessons:this.catalog.filter(r=>r.unit_no===row.unit_no)})
  },
  replay(){
    const row=this.catalog?.find(r=>r.lesson_no===this.data.lessonNo)
    if(row&&!this.data.busy)return this.switchTo(row,true)
  },
  async switchTo(row,fresh){
    this.setData({busy:true})
    try{await this.openLesson(row,fresh)}
    catch(e){if(this.active)this.setData({message:e.message||'暂时不能开局，请重试。'})}
    finally{if(this.active)this.setData({busy:false})}
  },
  async openLesson(row,fresh){
    this.cancelDrag();this.stopPlayback();this.stopEffects();this.pending=null
    const cache=`${this.storage}:${row.lesson_no}`
    const effects=api.coursePreview('GET',`/lesson?lesson=${row.lesson_no}`).catch(()=>null)
    const saved=!fresh&&wx.getStorageSync(cache)
    let run
    if(typeof saved==='string'&&idPattern.test(saved)){
      try{
        const existing=await api.coursePreview('GET',`${path}/${saved}`)
        if(existing.game===game&&existing.lesson_no===row.lesson_no)run=existing
      }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
    }
    if(!run){
      if(this.startIntent?.cache!==cache)this.startIntent={cache,key:key()}
      run=await api.coursePreview('POST',path,{mode:'listen',game,lesson_no:row.lesson_no,start_key:this.startIntent.key})
      this.startIntent=null
    }
    if(!this.active)return
    this.sounds={}
    wx.setStorageSync(cache,run.id)
    this.setData({lessonNo:row.lesson_no,unit:row.unit_no,lessonTitle:row.title,
      lessons:this.catalog.filter(r=>r.unit_no===row.unit_no),chooser:false,error:''})
    this.present(run)
    effects.then(lesson=>{if(this.active&&this.data.run?.id===run.id)this.sounds=lesson?.sounds||{}})
  },
  present(run){
    const ratio=run.total?run.done/run.total:0
    this.setData({run,mailboxes:(run.item?.options||[]).map((o,i)=>({...o,letter:letters[i]||String(i+1)})),
      truckX:5+Math.round(ratio*71),percent:Math.round(ratio*100),station:statements[Math.min(2,Math.floor(ratio*3))],
      marked:'',feedback:'',message:run.complete?'':run.heard?'选一个邮筒，把包裹送进去。':'听清包裹的声音，再选邮筒。'})
  },
  stopPlayback(){
    if(this.player){const previous=this.player;this.player=null;previous.destroy()}
    if(this.active)this.setData({playing:false})
  },
  stopEffects(){if(this.fx){const previous=this.fx;this.fx=null;previous.destroy()}},
  toggleSound(){const sound=!this.data.sound;this.setData({sound});if(!sound)this.stopEffects()},
  playEffect(name){
    if(!this.data.sound||!this.active||!this.visible||!this.sounds?.[name]||!wx.createInnerAudioContext)return
    this.stopEffects()
    const player=this.fx=wx.createInnerAudioContext()
    const close=()=>{if(this.fx===player)this.stopEffects()}
    player.onEnded(close);player.onError(close)
    player.volume=name==='incorrect'?.81:.58
    player.src=api.resource(this.sounds[name])
    player.play()
  },
  hear(){
    const run=this.data.run
    if(!run?.item?.audio_url||this.data.playing||this.data.busy||this.data.chooser)return
    if(!wx.createInnerAudioContext){this.setData({message:'当前环境无法播放录音。'});return}
    this.stopEffects();this.stopPlayback()
    const player=this.player=wx.createInnerAudioContext()
    const valid=()=>this.active&&this.visible&&this.player===player&&this.data.run?.item?.id===run.item.id
    player.onError(()=>{if(valid()){this.stopPlayback();this.setData({message:'这段声音暂时没播放成功，点一下重试。'})}})
    player.onEnded(()=>{
      if(!valid())return
      this.stopPlayback()
      if(!this.data.run.heard)this.submit('heard',null)
      else this.setData({message:'听完啦，可以投递。'})
    })
    this.setData({playing:true,marked:'',feedback:'',message:'小得在听包裹的声音…'})
    player.src=api.resource(run.item.audio_url)
    player.play()
  },
  canDeliver(){
    return this.active&&this.visible&&this.data.run?.heard&&!this.data.run.complete&&!this.data.busy&&!this.data.playing&&!this.data.chooser
  },
  pickMailbox(e){return this.deliver(e.currentTarget.dataset.id)},
  deliver(id){
    if(this.canDeliver()&&this.data.mailboxes.some(box=>box.id===id))return this.submit('deliver',id)
  },
  async submit(action,value){
    const run=this.data.run
    if(this.data.busy||!run?.item)return
    const data={item_id:run.item.id,action,value}
    const signature=JSON.stringify([run.id,data])
    if(this.pending?.signature!==signature)this.pending={signature,key:key()}
    this.setData({busy:true,marked:value||'',feedback:''})
    let defer=false
    try{
      const result=await api.coursePreview('POST',`${path}/${run.id}/actions`,{...data,request_key:this.pending.key})
      if(!this.active||this.data.run?.id!==run.id)return
      this.pending=null
      if(action==='heard'){this.present(result);return}
      if(result.last?.verdict==='incorrect'){
        this.setData({run:result,feedback:'wrong',message:'包裹送错了，已经退回。可以重听，再选一次。'})
        this.playEffect('incorrect')
        return
      }
      defer=true
      this.setData({feedback:'right',message:result.complete?'最后一件也送到了！':'送达！小得出发去下一站。'})
      this.playEffect(result.complete?'clear':'correct')
      this.advanceTimer=setTimeout(()=>{
        if(this.active&&this.data.run?.id===run.id){this.present(result);this.setData({busy:false})}
      },440)
    }catch(e){
      if(!this.active)return
      if(e.status&&e.status<500)this.pending=null
      if(['STALE_CARDS','ROUND_COMPLETE'].includes(e.code)){
        try{this.present(await api.coursePreview('GET',`${path}/${run.id}`))}catch(_){/* Retain the visible parcel. */}
      }
      if(this.active)this.setData({message:e.message||'投递没有确认，请再试一次。'})
    }finally{if(this.active&&!defer)this.setData({busy:false})}
  },
  startDrag(e){
    if(!this.canDeliver())return
    this.dragStart=pointer(e)
  },
  moveDrag(e){
    const current=pointer(e)
    if(!this.dragStart||!current||!this.canDeliver())return
    if(!this.data.dragging&&Math.hypot(current.x-this.dragStart.x,current.y-this.dragStart.y)<9)return
    this.setData({dragging:true,ghostX:current.x,ghostY:current.y})
  },
  endDrag(e){
    const point=pointer(e,true)
    const wasDragging=this.data.dragging
    const current=this.data.run?.item?.id
    this.cancelDrag()
    if(!point||!wasDragging||!this.canDeliver())return
    wx.createSelectorQuery().selectAll('.mail-slot').fields({rect:true,dataset:true},boxes=>{
      if(!this.canDeliver()||this.data.run?.item?.id!==current)return
      const box=boxes?.find(x=>point.x>=x.left&&point.x<=x.right&&point.y>=x.top&&point.y<=x.bottom)
      if(box)this.deliver(box.dataset.id)
      else this.setData({message:'包裹回到小车上了，也可以直接点邮筒投递。'})
    }).exec()
  },
  cancelDrag(){this.dragStart=null;if(this.active&&this.data.dragging)this.setData({dragging:false})},
},{replay:true,pickLesson:{when:changedLesson}})
