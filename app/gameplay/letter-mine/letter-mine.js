const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const MINE='letter-mine',RECALL='letter-mine-recall'
const key=()=>`mine-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const idPattern=/^[\w-]{16,96}$/
const doughMessage='点字模，把这个单词印在面团上。'
const recallMessage='不看字模，写出这个单词再烤。'

guidedPage(()=>wx.getStorageSync(`deci.course.letter-mine:${api.base()}:variant`)===RECALL?'mine-recall':'mine',{
  data:{loading:true,error:'',run:null,stamps:[],box:[],used:{},input:'',ready:false,busy:false,feedback:'',message:doughMessage,
    sound:true,recall:false,focusSlot:-1,pressed:-1,bad:{},bakedCount:0},
  onLoad(){
    this.active=true
    this.visible=true
    this.storage=`deci.course.letter-mine:${api.base()}`
    return this.load()
  },
  onShow(){this.visible=true},
  onHide(){this.visible=false;this.stopEffect()},
  onUnload(){clearTimeout(this.animationTimer);clearTimeout(this.stampTimer);this.onHide();this.active=false},
  async load(){
    if(this.loading)return
    this.loading=true
    this.setData({loading:true,error:''})
    try{
      this.sounds={}
      const effects=api.coursePreview('GET','/lesson?lesson=1').catch(()=>null)
      const last=wx.getStorageSync(`${this.storage}:variant`)
      await this.openRound(last===RECALL?RECALL:MINE,false)
      effects.then(lesson=>{if(this.active)this.sounds=lesson?.sounds||{}})
    }catch(e){if(this.active)this.setData({error:e.message||'饼干屋暂时没有连接上。'})}
    finally{this.loading=false;if(this.active)this.setData({loading:false})}
  },
  async openRound(game,fresh){
    this.pending=null
    this.stopEffect()
    const storage=`${this.storage}:${game}`
    const saved=!fresh&&wx.getStorageSync(storage)
    let run
    if(typeof saved==='string'&&idPattern.test(saved)){
      try{
        const existing=await api.coursePreview('GET',`${route}/${saved}`)
        if(existing.game===game&&existing.lesson_no===1)run=existing
      }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
    }
    if(!run){
      if(this.startIntent?.storage!==storage)this.startIntent={storage,key:key()}
      run=await api.coursePreview('POST',route,{mode:'spell',lesson_no:1,game,start_key:this.startIntent.key})
      this.startIntent=null
    }
    if(!this.active)return
    wx.setStorageSync(storage,run.id)
    wx.setStorageSync(`${this.storage}:variant`,game)
    this.present(run,true)
  },
  async startAgain(game,fresh){
    if(this.data.busy||this.loading)return
    this.setData({busy:true,message:''})
    try{await this.openRound(game,fresh)}
    catch(e){if(this.active)this.setData({message:e.message||'暂时不能开局，请重试。'})}
    finally{if(this.active)this.setData({busy:false})}
  },
  practiceAgain(){return this.startAgain(MINE,true)},
  openRecall(){return this.startAgain(RECALL,false)},
  repeatRecall(){return this.startAgain(RECALL,true)},
  draftKey(run){return `${this.storage}:draft:${run.id}`},
  makeBox(run,fresh=false){
    const words=run.baked_words||[]
    return Array.from({length:run.total},(_,i)=>({i,word:words[i]||'',fresh:fresh&&i===words.length-1}))
  },
  present(run,restore=false,notice){
    if(!this.active)return
    const item=run.item
    const recall=run.game===RECALL
    const stamps=[]
    const saved=restore?wx.getStorageSync(this.draftKey(run)):null
    if(!recall&&item){
      const tileMap=new Map(item.tiles.map(t=>[t.id,t]))
      const assigned=new Set(item.confirmed.filter(Boolean))
      for(let i=0;i<item.slots;i++){
        const lock=item.confirmed[i]
        let tile=lock
        if(!tile&&saved?.item===item.id&&Array.isArray(saved.slots)&&tileMap.has(saved.slots[i])&&!assigned.has(saved.slots[i])){
          tile=saved.slots[i]
          assigned.add(tile)
        }
        stamps.push({id:i,tile:tile||null,letter:tileMap.get(tile)?.letter||'',locked:!!lock})
      }
    }
    this.setData({run,recall,stamps,box:this.makeBox(run),bakedCount:run.done,used:this.usedTiles(stamps),input:'',feedback:'',bad:{},pressed:-1,
      focusSlot:stamps.findIndex(s=>!s.tile),ready:!recall&&stamps.length>0&&stamps.every(s=>s.tile),
      message:notice??(run.complete?'':recall?recallMessage:doughMessage)})
    if(!recall&&item)this.saveDraft(run,stamps)
    if(run.complete&&wx.removeStorageSync)wx.removeStorageSync(this.draftKey(run))
  },
  usedTiles(stamps){return Object.fromEntries(stamps.filter(s=>s.tile).map(s=>[s.tile,true]))},
  saveDraft(run,stamps){wx.setStorageSync(this.draftKey(run),{item:run.item.id,slots:stamps.map(s=>s.tile)})},
  canStamp(){return this.active&&this.visible&&!this.data.recall&&!!this.data.run?.item&&!this.data.busy},
  changeDough(stamps,pressed=-1,focusSlot=stamps.findIndex(s=>!s.tile)){
    clearTimeout(this.stampTimer)
    this.setData({stamps,focusSlot,pressed,used:this.usedTiles(stamps),ready:stamps.every(s=>s.tile),
      feedback:'',bad:{},message:doughMessage})
    if(pressed>=0)this.stampTimer=setTimeout(()=>{if(this.active)this.setData({pressed:-1})},240)
    this.saveDraft(this.data.run,stamps)
  },
  pressMold(e){
    const id=e.currentTarget.dataset.tile
    if(!this.canStamp()||this.data.used[id])return
    const tile=this.data.run.item.tiles.find(t=>t.id===id)
    if(!tile)return
    const stamps=this.data.stamps.slice()
    const i=this.data.focusSlot>=0&&!stamps[this.data.focusSlot].tile?this.data.focusSlot:stamps.findIndex(s=>!s.tile)
    if(i<0)return
    stamps[i]={...stamps[i],tile:id,letter:tile.letter}
    this.changeDough(stamps,i)
  },
  touchDough(e){
    const i=Number(e.currentTarget.dataset.index)
    if(!this.canStamp()||!this.data.stamps[i]||this.data.stamps[i].locked)return
    const stamps=this.data.stamps.slice()
    stamps[i]={...stamps[i],tile:null,letter:''}
    this.changeDough(stamps,-1,i)
  },
  typeRecall(e){this.setData({input:e.detail.value,ready:!!e.detail.value.trim(),feedback:'',message:recallMessage})},
  bake(){
    if(!this.data.ready||this.data.busy||!this.data.run?.item)return
    const value=this.data.recall?this.data.input.trim():this.data.stamps.map(s=>s.tile)
    return this.submit(this.data.recall?'recall':'lay',value)
  },
  async submit(action,value){
    const before=this.data.run
    const payload={item_id:before.item.id,action,value}
    const signature=JSON.stringify([before.id,payload])
    if(this.pending?.signature!==signature)this.pending={signature,key:key()}
    this.setData({busy:true,feedback:''})
    let animating=false
    try{
      const result=await api.coursePreview('POST',`${route}/${before.id}/actions`,{...payload,request_key:this.pending.key})
      if(!this.active||this.data.run?.id!==before.id)return
      this.pending=null
      const correct=result.last.verdict==='correct'
      if(!correct&&this.data.recall){
        this.setData({run:result,feedback:'wrong',message:'先别进烤箱，再检查一下拼写。'})
        this.playEffect('incorrect')
        return
      }
      animating=true
      const bad={}
      if(!correct)result.item.confirmed.forEach((tile,i)=>{if(!tile)bad[i]=true})
      this.setData({bad,feedback:correct?'right':'wrong',message:correct?'出炉啦！小得把饼干装进盒子。':'先别烤，只擦掉标红的字母。',
        ...(correct?{box:this.makeBox(result,true),bakedCount:result.done}:{})})
      this.playEffect(correct?(result.complete?'clear':'correct'):'incorrect')
      this.animationTimer=setTimeout(()=>{
        if(this.active&&this.data.run?.id===before.id){
          this.present(result,false,correct?undefined:'印对的字母留在面团上，重印空白处。')
          this.setData({busy:false})
        }
      },correct?680:400)
    }catch(e){
      if(!this.active)return
      if(e.status&&e.status<500)this.pending=null
      if(['STALE_CARDS','ROUND_COMPLETE'].includes(e.code)){
        try{this.present(await api.coursePreview('GET',`${route}/${before.id}`),true)}catch(_){/* Keep the dough visible. */}
      }
      if(this.active)this.setData({message:e.message||'暂时没能核对拼写，请再试一次。'})
    }finally{if(this.active&&!animating)this.setData({busy:false})}
  },
  stopEffect(){if(this.player){const player=this.player;this.player=null;player.destroy()}},
  toggleSound(){const sound=!this.data.sound;this.setData({sound});if(!sound)this.stopEffect()},
  playEffect(name){
    if(!this.active||!this.visible||!this.data.sound||!this.sounds?.[name]||!wx.createInnerAudioContext)return
    this.stopEffect()
    const player=this.player=wx.createInnerAudioContext(),ended=()=>{if(this.player===player)this.stopEffect()}
    player.onEnded(ended);player.onError(ended)
    player.volume=name==='incorrect'?.81:.58
    player.src=api.resource(this.sounds[name]);player.play()
  },
},{practiceAgain:{guide:'mine'},openRecall:{guide:'mine-recall'},repeatRecall:{guide:'mine-recall'}})
