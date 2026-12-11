const practiceCatalog=require('../../lib/practice-catalog')
const api=require('../../lib/api')
const {guidedPage,changedLesson}=require('../shared/game-guide')
const root='/rounds'
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const key=()=>`lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const textTime=seconds=>`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`
const errorKey=/^[\w-]{16,96}$/

guidedPage('match',{
  data:{loading:true,error:'',top:24,bar:44,round:null,lesson:null,lessonNo:1,openLessons:[],selected:'',marked:{},pending:false,wordsOpen:false,
    sound:true,percent:0,time:'00:00',celebrationOpen:false,notice:'先点一张英文卡，再找它的中文意思。'},
  onLoad(query={}){
    this.open=true
    const screen=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()
    const capsule=wx.getMenuButtonBoundingClientRect?.()
    const top=screen.statusBarHeight||0
    const bar=capsule?.height?Math.max(40,(capsule.top-top)*2+capsule.height):44
    this.setData({top,bar,night:wx.getStorageSync('deci.ui.appearance')?.light==='night'})
    this.storageRoot='deci.course.match:'+api.base()
    const n=Number(query.lesson)
    return this.load(Number.isInteger(n)&&n>=1&&n<=28?n:1)
  },
  onShow(){this.visible=true;this.tickTimer();this.music()},
  onHide(){this.visible=false;clearInterval(this.timer);this.timer=null;this.stopAudio();this.setData({wordsOpen:false})},
  onUnload(){this.open=false;this.onHide();for(const audio of Object.values(this.channels||{}))audio.destroy()},
  tickTimer(){
    if(this.timer||!this.open)return
    this.timer=setInterval(()=>{
      const r=this.data.round
      if(!r||r.complete)return
      this.setData({time:textTime(r.elapsed+Math.max(0,Math.floor((Date.now()-this.syncedAt)/1000)))})
    },1000)
  },
  sync(round){
    if(!this.open)return
    this.syncedAt=Date.now()
    const justCompleted=round.complete&&(!this.data.round?.complete||this.data.round.id!==round.id)
    this.setData({round,time:textTime(round.elapsed),percent:round.total?Math.round(round.matched*100/round.total):0,celebrationOpen:justCompleted?true:round.complete?this.data.celebrationOpen:false})
  },
  reviewResult(){this.setData({celebrationOpen:false})},
  restartCelebration(){return this.repeat()},
  async load(no=this.data.lessonNo){
    if(this.loading||this.data.pending)return
    this.loading=true
    if(no!==this.data.lessonNo)this.startKey=null
    this.storageKey=`${this.storageRoot}:lesson:${no}`
    this.setData({loading:true,error:'',round:null,lesson:null,lessonNo:no,wordsOpen:false,marked:{},selected:''})
    try{
      const [lesson,catalog]=await Promise.all([api.coursePreview('GET',`/lesson?lesson=${no}`),practiceCatalog.lessons()])
      if(!this.open)return
      this.setData({lesson,openLessons:catalog.lessons.filter(row=>row.unit_no===lesson.unit_no&&row.match_pairs>0)})
      if(!lesson.pair_count)throw new Error('这课的消消乐暂未开放。')
      this.prepareCues(lesson.sounds)
      const saved=wx.getStorageSync(this.storageKey)||(no===1&&wx.getStorageSync(this.storageRoot))
      if(typeof saved==='string'&&errorKey.test(saved)){
        try{
          const round=await api.coursePreview('GET',`${root}/${saved}`)
          if(round.lesson_no===no){this.sync(round);this.music();return}
        }
        catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      await this.newRound()
    }catch(e){if(this.open)this.setData({error:e.message||'教材试练暂时不可用。'})}
    finally{this.loading=false;if(this.open)this.setData({loading:false})}
  },
  async newRound(){
    this.startKey=this.startKey||key()
    const round=await api.coursePreview('POST',root,{start_key:this.startKey,lesson_no:this.data.lessonNo})
    if(!this.open)return
    wx.setStorageSync(this.storageKey,round.id)
    this.startKey=null
    this.setData({selected:'',marked:{},wordsOpen:false,notice:'找出一个英文和它的中文意思。'})
    this.sync(round)
    this.music()
  },
  retry(){return this.load()},
  pickLesson(e){
    const no=Number(e.currentTarget.dataset.lesson)
    if(no===this.data.lessonNo||this.data.pending||this.loading||!this.data.openLessons.some(l=>l.lesson_no===no))return
    this.stopAudio()
    return this.load(no)
  },
  async repeat(){
    if(this.data.pending||this.loading)return
    this.stopAudio()
    this.setData({pending:true,error:''})
    try{await this.newRound()}
    catch(e){if(this.open)this.setData({notice:e.message})}
    finally{if(this.open)this.setData({pending:false})}
  },
  async move(ids){
    if(!this.data.round||this.data.pending||this.data.round.complete)return
    const before=this.data.round.id
    clearTimeout(this.speechDelay)
    const marked={}
    ids.forEach(id=>{marked[id]='picked'})
    this.setData({pending:true,marked})
    try{
      const data=await api.coursePreview('POST',`${root}/${before}/actions`,{request_key:key(),kind:'match',ids})
      if(!this.open||this.data.round.id!==before)return
      ids.forEach(id=>{marked[id]=data.verdict==='correct'?'correct':'wrong'})
      this.setData({marked:{...marked},notice:data.verdict==='correct'?'配对成功！':'不是这一对，再找找。'})
      if(data.round.complete)this.stopAudio()
      this.cue(data.round.complete?'clear':data.verdict)
      if(!data.round.complete&&data.verdict==='correct'&&this.data.sound){
        const word=this.data.lesson.words.flatMap(w=>w.forms).find(f=>f.en===data.matched_word)
        if(word?.audio_url)this.speechDelay=setTimeout(()=>this.play(word.audio_url,true),275)
      }
      await delay(data.verdict==='correct'?250:380)
      if(this.open&&this.data.round.id===before){
        this.sync(data.round)
        this.setData({marked:{}})
      }
    }catch(e){
      if(!this.open)return
      this.setData({marked:{},notice:e.message||'暂时没收到结果，请再试一次。'})
      try{this.sync(await api.coursePreview('GET',`${root}/${before}`))}catch(_){/* Keep the last known board. */}
    }finally{
      if(this.open)this.setData({selected:'',pending:false})
    }
  },
  tapCard(event){
    const r=this.data.round,id=event.currentTarget.dataset.id
    if(!r||r.complete||this.data.pending||this.data.wordsOpen)return
    const next=r.cards.find(c=>c.id===id&&!c.cleared)
    if(!next)return
    this.music()
    const old=r.cards.find(c=>c.id===this.data.selected&&!c.cleared)
    if(old?.id===id){this.setData({selected:''});return}
    if(!old||old.side===next.side){this.setData({selected:id});return}
    return this.move([old.id,id])
  },
  hint(){if(this.data.lesson?.words?.length)this.setData({wordsOpen:true,selected:''})},
  closeWords(){this.setData({wordsOpen:false})},
  keepWordsOpen(){},
  toggleSound(){
    const sound=!this.data.sound
    this.setData({sound})
    if(sound)this.music()
    else this.stopAudio()
  },
  stopAudio(){
    clearTimeout(this.speechDelay)
    clearTimeout(this.duckTimer)
    for(const audio of Object.values(this.channels||{}))audio.stop()
    this.musicRunning=false
  },
  channel(name){
    if(!wx.createInnerAudioContext)return null
    this.channels=this.channels||{}
    if(!this.channels[name]){
      const audio=wx.createInnerAudioContext()
      audio.onError(()=>{
        if(name==='music')this.musicRunning=false
        if(this.open&&name==='voice'&&!this.quietAudio)this.setData({notice:'暂时无法播放这段读音。'})
      })
      this.channels[name]=audio
    }
    return this.channels[name]
  },
  prepareCues(sounds){
    for(const name of ['correct','incorrect','clear']){
      if(!sounds?.[name])continue
      const audio=this.channel(name)
      if(!audio)continue
      audio.loop=false
      audio.volume=name==='incorrect'?.95:.65
      audio.src=api.resource(sounds[name])
    }
  },
  playAudio(channel,path,options={}){
    if(!this.open||!this.visible||!path||!wx.createInnerAudioContext)return false
    const audio=this.channel(channel)
    audio.stop()
    audio.loop=!!options.loop
    audio.volume=options.volume??.6
    audio.src=api.resource(path)
    audio.play()
    return true
  },
  music(){
    if(!this.data.sound||this.musicRunning||!this.data.round||this.data.round.complete)return
    this.musicRunning=this.playAudio('music',this.data.lesson?.sounds?.music,{loop:true,volume:.18})
  },
  cue(name){
    if(!this.data.sound||!this.open||!this.visible)return
    const audio=this.channels?.[name]
    if(!audio?.src)return
    if(name==='incorrect'){
      this.channels.voice?.stop()
      this.channels.correct?.stop()
      const music=this.channels.music
      if(music&&this.musicRunning){
        music.volume=.035
        clearTimeout(this.duckTimer)
        this.duckTimer=setTimeout(()=>{if(this.open&&this.visible&&this.data.sound)music.volume=.18},570)
      }
    }
    if(audio.currentTime>0)audio.seek?.(0)
    audio.play()
  },
  play(path,quiet=false){
    this.quietAudio=quiet
    this.playAudio('voice',path,{volume:.85})
  },
  wordAudio(e){this.play(e.currentTarget.dataset.audio)},
  goBack(){if(getCurrentPages().length>1)wx.navigateBack();else this.home()},
  home(){wx.switchTab({url:'/pages/home/home'})},
},{repeat:true,pickLesson:{when:changedLesson}})
