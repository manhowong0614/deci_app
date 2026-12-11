const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const game='sound-fireworks'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`spark-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`

function rocket(id,pos,label=''){
  return {id,pos,label,rays:[0,1,2,3,4,5,6,7]}
}

guidedPage('fireworks',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,playing:false,clip:0,quiet:false,
    choices:[],channels:[],show:null,history:[],step:1},
  onLoad(){this.active=true;this.visible=true;this.epoch=0;this.animation=0;return this.load(false)},
  onShow(){this.visible=true},
  onHide(){this.visible=false;this.stopPlayback()},
  onUnload(){this.active=false;this.onHide()},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.stopPlayback()
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.sound-fireworks:${api.base()}`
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
        run=await api.coursePreview('POST',route,{lesson_no:1,mode:'listen',game,start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||(!run.complete&&run.item?.audio_urls?.length!==2))throw new Error('没有收到两段听力音频，请重试。')
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'烟花小岛暂时没有打开。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const lit=run.item?.lit||[]
    const marked=run.last?.verdict==='miss'?run.last.option_id:''
    const choices=(run.item?.options||[]).map(choice=>({...choice,lit:lit.some(word=>word.id===choice.id),missed:choice.id===marked}))
    this.setData({run,choices,channels:[rocket('left',1,lit[0]?.label),rocket('right',2)],show:null,
      history:run.review.map((words,index)=>({id:index+1,words})),step:lit.length+1,
      pending:false,limit:false,notice:marked?'这朵的位置不对，已经点亮的还在。可以重听。':''})
  },
  closePlayer(){
    clearTimeout(this.playTimeout)
    if(this.player){const player=this.player;this.player=null;player.destroy()}
  },
  stopPlayback(){
    this.epoch++
    clearTimeout(this.gap)
    this.closePlayer()
    if(this.active&&this.data.playing)this.setData({playing:false,clip:0})
  },
  listen(){
    const {run,playing,busy,show,pending,limit}=this.data
    if(!this.visible||!run?.item||playing||busy||show||pending||limit)return
    if(!wx.createInnerAudioContext){
      this.setData({notice:'当前环境无法播放音频。'})
      return
    }
    const session=++this.epoch
    this.setData({playing:true,clip:1,notice:''})
    this.playClip(run.item.audio_urls,0,session,run.item.id)
  },
  playClip(urls,index,session,item){
    const current=()=>this.active&&this.visible&&session===this.epoch&&this.data.run?.item?.id===item
    if(!current())return
    const fail=()=>{
      if(!current())return
      this.stopPlayback()
      this.setData({notice:'音频没有播完，请检查网络，再点一次重听。'})
    }
    try{
      const player=this.player=wx.createInnerAudioContext()
      const valid=()=>current()&&this.player===player
      player.onEnded(()=>{
        if(!valid())return
        this.closePlayer()
        if(index===0){
          this.setData({clip:0})
          this.gap=setTimeout(()=>this.playClip(urls,1,session,item),360)
        }else{
          this.stopPlayback()
          if(!this.data.run.heard)this.submit('heard',null)
        }
      })
      player.onError(()=>{if(valid())fail()})
      this.playTimeout=setTimeout(fail,12000)
      this.setData({clip:index+1})
      player.src=api.resource(urls[index])
      player.play()
    }catch(_){fail()}
  },
  choose(e){
    const value=e.currentTarget.dataset.choice
    if(this.data.run?.heard&&this.data.choices.some(choice=>choice.id===value&&!choice.lit))return this.submit('ignite',value)
  },
  submit(action,value){
    const {run,busy,playing,show,limit}=this.data
    if(!this.visible||!run?.item||busy||playing||show||limit||this.request)return
    this.request={id:run.id,item_id:run.item.id,action,value,request_key:key()}
    return this.send()
  },
  async send(){
    if(this.data.busy||!this.request)return
    const {id,...body}=this.request
    this.setData({busy:true,pending:false,notice:''})
    try{
      const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
      this.request=null
      if(!this.active)return
      this.present(run)
      if(body.action==='ignite'&&run.last?.verdict==='burst')this.burst(run.last.words)
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND','AUDIO_NOT_PLAYED'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮已经试了很多次，可以重新放一轮。'})
      }else this.setData({pending:true,notice:'刚才没收到回执，重试不会重复点亮。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
  burst(words){
    const shot=++this.animation
    this.setData({show:words,channels:words.map((word,index)=>rocket(`${shot}-${index}`,index+1,word.zh))})
  },
  replayBurst(){if(this.data.show)this.burst(this.data.show)},
  next(){if(this.data.show)this.present(this.data.run)},
})
