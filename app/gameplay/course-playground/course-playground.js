const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const catalog=require('../../lib/course-playground')
const recorder=require('../shared/local-recorder')
const route='/practice/rounds'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`playground-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const empty=()=>({typed:'',letters:[],start:-1,end:-1,mark:[],picks:['',''],stamp:'',stamps:[],size:'',detail:''})

guidedPage(query=>catalog.keys.includes(query.game)?query.game:null,{
 data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,cfg:null,quiet:false,
   playing:'',recording:false,micStarting:false,hasClip:false,modelReady:false,compared:false,micHelp:false,
   stations:['A','B','C'],win:null,...empty()},
 onLoad(query={}){
   this.active=true;this.visible=true;this.epoch=0
   this.game=catalog.keys.includes(query.game)?query.game:''
   if(!this.game){this.setData({loading:false,error:'没有找到这款游戏。'});return}
   const cfg=catalog.games[this.game]
   this.setData({cfg,quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
   wx.setNavigationBarTitle?.({title:cfg.title})
   this.slot=`deci.course.${this.game}:${api.base()}`
   return this.load(false)
 },
 onShow(){this.visible=true},
 onHide(){
   this.visible=false;this.epoch++
   this.stopAudio();recorder.discard(this);this.clearClip()
   if(this.data.pending&&['draft','heard','compare'].includes(this.job?.action)&&this.game==='picture-reporter'){
     this.job=null;this.setData({pending:false,notice:''})
   }
   if(this.active)this.setData({recording:false,micStarting:false})
 },
 onUnload(){this.active=false;this.onHide()},
 retry(){return this.load(false)},
 restart(){return this.load(true)},
 async load(fresh){
   if(!this.game||this.data.busy||this.data.recording||this.data.micStarting)return
   this.stopAudio();this.clearClip();this.job=null
   this.setData({busy:true,loading:true,error:'',pending:false,notice:'',win:null})
   try{
     const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
     let run
     if(typeof saved==='string'&&idPattern.test(saved)){
       try{const previous=await api.coursePreview('GET',`${route}/${saved}`);if(previous.game===this.game)run=previous}
       catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
     }
     if(!run){
       this.startKey=this.startKey||key()
       run=await api.coursePreview('POST',route,{game:this.game,mode:this.data.cfg.mode,lesson_no:1,start_key:this.startKey})
       this.startKey=null
     }
     if(!this.active)return
     if(run.game!==this.game||(!run.complete&&!run.item))throw new Error('这一轮没有收到题卡。')
     wx.setStorageSync(this.slot,run.id)
     this.present(run,true)
   }catch(e){if(this.active)this.setData({error:e.message||'游戏暂时没打开。'})}
   finally{if(this.active)this.setData({busy:false,loading:false})}
 },
 present(run,reset=false){
   const cfg=this.data.cfg
   if(reset)this.clearClip()
   const own=this.clip&&run.item?.take===this.clip.value.clip_id
   this.setData({...(reset?empty():{}),run,pending:false,limit:false,
     hasClip:!!this.clip,modelReady:!!(own&&run.item.model_heard),compared:!!(own&&run.item.compared),
     notice:reset?'':run.last?.verdict==='miss'?cfg.miss:''})
 },
 locked(){
   const d=this.data
   return !this.active||!this.visible||!d.run?.item||d.busy||d.limit||d.recording||d.micStarting||!!d.playing||!!this.job||!!d.win
 },
 submit(action,value){
   if(this.locked())return
   const {id,item}=this.data.run
   this.job={id,item_id:item.id,action,value,request_key:key()}
   return this.send()
 },
 async send(){
   if(!this.job||this.data.busy||!this.visible)return
   const {id,...body}=this.job
   this.setData({busy:true,pending:false,notice:''})
   try{
     const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
     this.job=null
     if(!this.active)return
     const advanced=run.item?.id!==body.item_id
     const {stamps,size,detail,run:before,cfg}=this.data
     const words=(before?.item?.tokens||[]).map((word,i)=>({...word,lit:body.action==='spot'&&i>=body.value[0]&&i<=body.value[1]}))
     const win=advanced&&run.last?.verdict==='done'&&before?.item?.id===body.item_id
       ?{title:cfg.win,line:run.last.line,meaning:run.last.meaning,stamps,size,detail,words,
         station:body.action==='scout'?this.data.stations[body.value]:''}:null
     this.present(run,advanced)
     if(win)this.setData({win})
   }catch(e){
     if(!this.active)return
     if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND','AUDIO_NOT_PLAYED','CLIP_NOT_REVIEWED'].includes(e.code)){
       this.job=null;this.setData({busy:false});return await this.retry()
     }
     if(e.code==='ROUND_LIMIT'){
       this.job=null;this.setData({limit:true,notice:'这一轮操作次数已用完，可以再开一轮。'})
     }else if(this.game==='picture-reporter'&&!this.clip&&body.action!=='seal'){
       this.job=null;this.setData({notice:'这段录音已清除，可以重新播报。'})
     }else this.setData({pending:true,notice:'刚才没收到回执，可以重试这一步。'})
   }finally{if(this.active)this.setData({busy:false})}
 },
 next(){this.setData({win:null,notice:''})},
 stopAudio(){
   clearTimeout(this.timer)
   if(this.player){const player=this.player;this.player=null;player.destroy()}
   if(this.active&&this.data.playing)this.setData({playing:''})
 },
 play(src,label,onDone){
   if(this.locked())return
   try{
     const player=this.player=wx.createInnerAudioContext()
     const item=this.data.run.item.id
     const live=()=>this.active&&this.visible&&this.data.run?.item?.id===item&&this.player===player
     const fail=()=>{if(live()){this.stopAudio();this.setData({notice:'声音没有播完，可以再听一次。'})}}
     player.onError(fail)
     player.onEnded(()=>{if(live()){this.stopAudio();onDone()}})
     this.timer=setTimeout(fail,18000)
     this.setData({playing:label,notice:''})
     player.src=src;player.play()
   }catch(_){this.stopAudio();this.setData({notice:'这里暂时无法播放音频。'})}
 },
 hearStation(e){
   const i=e.currentTarget.dataset.i,item=this.data.run?.item
   if(!item?.clips?.[i])return
   this.play(api.resource(item.clips[i]),this.data.stations[i],()=>{if(!item.played.includes(i))this.submit('heard',i)})
 },
 vote(e){return this.submit('scout',e.currentTarget.dataset.i)},
 type(e){
   if(this.locked())return this.data.typed
   const typed=e.detail.value.replace(/[^a-z]/gi,'').toLowerCase().slice(0,this.data.run.item.slots)
   this.setData({typed,letters:typed.split(''),notice:''});return typed
 },
 unlock(){const typed=this.data.typed;if(typed.length===this.data.run?.item?.slots)return this.submit('unlock',typed)},
 reveal(){return this.submit('initial',null)},
 markWord(e){
   if(this.locked())return
   const i=e.currentTarget.dataset.i
   let {start,end}=this.data
   if(start<0||end>=0){start=i;end=-1}else{end=Math.max(start,i);start=Math.min(start,i)}
   const mark=this.data.run.item.tokens.map((_,n)=>n>=start&&n<=(end<0?start:end))
   this.setData({mark,start,end,notice:''})
 },
 spot(){if(this.data.end>=0)return this.submit('spot',[this.data.start,this.data.end])},
 setPaint(e){
   if(this.locked())return
   const {group,id}=e.currentTarget.dataset,groups=this.data.run.item.groups
   const picks=this.data.picks.slice()
   picks[group]=id
   const stamp=groups[0].options.find(o=>o.id===picks[0])?.icon||''
   const n=/^\d+$/.test(picks[1])?Number(picks[1]):1
   const size=['small','big'].includes(picks[1])?picks[1]:''
   const detail=groups[1].options.find(o=>o.id===picks[1])?.label||''
   this.setData({picks,stamp,stamps:stamp?Array.from({length:n},(_,id)=>({id,icon:stamp})):[],size,detail,notice:''})
 },
 paint(){if(this.data.picks.every(Boolean))return this.submit('paint',this.data.picks)},
 clearClip(){
   if(this.clip)recorder.removeClip(this.clip.path)
   this.clip=null
   if(this.active)this.setData({hasClip:false,modelReady:false,compared:false})
 },
 async record(){
   if(this.data.recording){recorder.stop(this);return}
   if(this.locked())return
   const epoch=++this.epoch,item=this.data.run.item.id
   const live=()=>this.active&&this.visible&&this.epoch===epoch&&this.data.run?.item?.id===item
   this.setData({micStarting:true,micHelp:false,notice:''})
   try{
     if(wx.requirePrivacyAuthorize)await new Promise((ok,no)=>wx.requirePrivacyAuthorize({success:ok,fail:no}))
     if(!live())return
     if(wx.authorize)await new Promise((ok,no)=>wx.authorize({scope:'scope.record',success:ok,fail:no}))
   }catch(_){if(live())this.setData({notice:'允许麦克风权限后，就可以开始播报。',micStarting:false,micHelp:!!wx.openSetting});return}
   if(!live())return
   const fail=e=>{if(live())this.setData({notice:e.message||'没有录成功。',recording:false,micStarting:false})}
   try{
     recorder.start(this,{
       startedCallback:()=>{if(live())this.setData({recording:true,micStarting:false})},
       finish:clip=>{
         if(!live()){recorder.removeClip(clip?.tempFilePath);return}
         this.setData({recording:false,micStarting:false})
         if(!clip?.tempFilePath||!Number.isFinite(clip.duration)||clip.duration<500||clip.duration>12000){
           recorder.removeClip(clip?.tempFilePath);this.setData({notice:'录音太短或没录完整，再说一次吧。'});return
         }
         this.clearClip();this.clip={path:clip.tempFilePath,value:{clip_id:key(),duration_ms:Math.round(clip.duration)}}
         this.setData({hasClip:true});this.submit('draft',this.clip.value)
       },fail,
     })
   }catch(e){fail(e)}
 },
 settings(){wx.openSetting?.({fail:()=>{if(this.active)this.setData({notice:'可在微信设置中打开麦克风权限。'})}})},
 hearModel(){
   const {item}=this.data.run||{},clip=this.clip
   if(clip&&item?.take===clip.value.clip_id&&item.audio_url){
     this.play(api.resource(item.audio_url),'model',()=>{if(this.clip===clip&&!this.data.modelReady)this.submit('heard',clip.value)})
   }
 },
 hearOwn(){
   const clip=this.clip
   if(clip&&this.data.modelReady)this.play(clip.path,'self',()=>{if(this.clip===clip&&!this.data.compared)this.submit('compare',clip.value)})
 },
 seal(){if(this.data.compared&&this.clip)return this.submit('seal',this.clip.value)},
})
