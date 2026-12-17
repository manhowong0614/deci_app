const score=require('../shared/game-score')
const practiceCatalog=require('../../lib/practice-catalog')
const courseBooks=require('../../lib/course-books')
const api=require('../../lib/api')
const {selectCard}=require('../../lib/match-selection')
const {openRecall,matchCards}=require('../shared/recall')
const auth=require('../../lib/auth-sheet')
const {image}=require('../../lib/image-assets')
const personal=require('../../lib/personal')
const studentNav=require('../../lib/student-nav')
const {guidedPage,changedLesson}=require('../shared/game-guide')
const root='/rounds'
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const key=()=>`lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const textTime=seconds=>`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`
const errorKey=/^[\w-]{16,96}$/
const bookPreference='deci.match.book'
const gardenPage='/pages/garden/garden'
const gardenPractice='/garden/practice'
const clapArt=image('/assets/atlas/xiaode-clap.png')
const localCues={correct:'/assets/match.wav',incorrect:'/assets/retry.wav',clear:'/assets/match.wav',clap:'/assets/match.wav'}

function compassHighlight(round,ids){
  const active=ids.length===2&&ids.every(id=>round.cards.some(card=>card.id===id&&!card.cleared))
  return {compassActive:active,compassMarked:active?Object.fromEntries(ids.map(id=>[id,true])):{}}
}

const matchPage={
  openRecall,
  data:{loading:true,error:'',top:54,bar:44,navReserve:104,round:null,lesson:null,lessonNo:1,openLessons:[],selected:'',marked:{},pending:false,wordsOpen:false,
    sound:true,percent:0,time:'00:00',celebrationOpen:false,
    clapArt:clapArt&&clapArt+'?x-oss-process=image/resize,w_680',clapArtReady:false,clapArtFailed:false,
    notice:'找出意思相同的两张词卡',
    textbook:false,books:[],bookIndex:0,compassCount:0,compassState:'loading',compassActive:false,compassMarked:{}},
  prepareGuide(size){
    this.studentNavLayout=studentNav.readGeometry(size)
    const {status,body,reserve}=this.studentNavLayout
    this.setData({top:status,bar:body,navReserve:reserve})
  },
  onResize(event){this.prepareGuide(event?.size)},
  onLoad(query={}){
    this.open=true
    const appearance=wx.getStorageSync('deci.ui.appearance')
    this.setData({night:appearance?.light==='night',celebrationQuiet:appearance?.motion==='quiet',sound:personal.cache().game_sound||personal.cache().background_music})
    this.storageRoot='deci.course.match:'+api.base()
    if(query.mode==='garden'){
      this.setData({textbook:true,gardenPractice:true})
      return this.loadGarden()
    }
    if(query.mode==='textbook'){
      this.setData({textbook:true})
      return this.loadTextbook(query.book || wx.getStorageSync(bookPreference))
    }
    const n=Number(query.lesson)
    return this.load(Number.isInteger(n)&&n>=1&&n<=28?n:1)
  },
  onShow(){
    this.visible=true
    this.tickTimer()
    const id=this.pendingPracticeBook
    this.pendingPracticeBook=null
    if(id&&id!==this.data.books[this.data.bookIndex]?.id)return this.loadTextbook(id)
    this.music()
    if(this.data.textbook&&!this.data.gardenPractice&&this.data.round&&!this.data.pending)return this.refreshCompass()
  },
  onHide(){this.visible=false;clearInterval(this.timer);this.timer=null;this.stopAudio();this.setData({wordsOpen:false})},
  onUnload(){this.open=false;this.disposed=true;this.onHide();for(const audio of Object.values(this.channels||{}))audio.destroy()},
  tickTimer(){
    if(this.timer||!this.open)return
    this.timer=setInterval(()=>{
      const r=this.data.round
      if(!r||r.complete)return
      this.setData({time:textTime(r.elapsed+Math.max(0,Math.floor((Date.now()-this.syncedAt)/1000)))})
    },1000)
  },
  sync(round,playCelebration=false){
    if(!this.open)return
    this.syncedAt=Date.now()
    if(this.data.round?.id!==round.id)this.missedCards=new Set()
    const justCompleted=round.complete&&(!this.data.round?.complete||this.data.round.id!==round.id)
    if(this.data.textbook&&!this.data.gardenPractice)wx.setStorageSync(this.storageKey,round.token)
    this.setData({round,time:textTime(round.elapsed),percent:round.total?Math.round(round.matched*100/round.total):0,
      recallCards:round.complete?matchCards(this.data.lesson.words,round.cards,this.missedCards):[],
      hasMisses:this.missedCards.size>0,recallDone:false,
      celebrationOpen:justCompleted?true:round.complete?this.data.celebrationOpen:false,
      ...compassHighlight(round,Object.keys(this.data.compassMarked))},()=>{
      if(justCompleted&&playCelebration&&this.data.celebrationOpen&&this.data.round?.id===round.id)
        this.cue(this.channels?.clap?.src?'clap':'clear')
    })
  },
  clapImageReady(){if(!this.data.clapArtReady)this.setData({clapArtReady:true})},
  clapImageFailed(){if(!this.data.clapArtFailed)this.setData({clapArtFailed:true})},
  reviewResult(){this.setData({celebrationOpen:false})},
  async loadGarden(){
    if(this.loading||this.data.pending)return
    this.loading=true
    this.stopAudio()
    this.setData({loading:true,error:'',round:null,lesson:null,gardenReward:null,wordsOpen:false,selected:'',marked:{},celebrationOpen:false})
    try{
      const result=await api.get(gardenPractice)
      this.showTextbookBoard(result)
    }catch(error){
      if(this.open){
        this.setData({error:error.message})
        if(error.code==='LOGIN_REQUIRED')this.openSignin()
      }
    }finally{this.loading=false;if(this.open)this.setData({loading:false})}
  },
  async loadTextbook(preferred=this.data.books[this.data.bookIndex]?.id){
    if(this.loading||this.data.pending)return
    this.loading=true
    this.stopAudio()
    this.setData({loading:true,error:'',round:null,lesson:null,wordsOpen:false,marked:{},selected:'',celebrationOpen:false})
    try{
      const result=await api.matchBooks()
      if(!this.open)return
      if(!result.items.length)throw new Error('暂时没有可用的教材。')
      const selected=result.items.findIndex(book=>book.id===preferred)
      const fallback=result.items.findIndex(book=>book.id===result.default)
      this.setData({books:result.items,bookIndex:selected>=0?selected:Math.max(0,fallback)})
      const book=this.data.books[this.data.bookIndex].id
      wx.setStorageSync(bookPreference,book)
      this.storageKey=`${this.storageRoot}:book:${book}`
      const saved=wx.getStorageSync(this.storageKey)
      if(typeof saved==='string'&&saved){
        try{
          const restored=await api.updateMatchBoard(saved)
          if(restored.lesson.book_id===book){this.showTextbookBoard(restored);return}
        }catch(error){if(error.code!=='GAME_EXPIRED'&&error.code!=='GAME_INPUT')throw error}
      }
      await this.newRound()
    }catch(error){if(this.open)this.setData({error:error.message})}
    finally{this.loading=false;if(this.open)this.setData({loading:false})}
  },
  openBookPicker(){
    if(this.loading||this.data.pending)return
    const current=this.data.books[this.data.bookIndex]
    if(current)courseBooks.openPracticePicker('match',current.id,id=>{this.pendingPracticeBook=id})
  },
  showTextbookBoard(result){
    if(!this.open)return
    this.prepareCues(result.lesson.sounds)
    this.setData({lesson:result.lesson,selected:'',marked:{},wordsOpen:false,compassState:'loading',
      compassActive:false,compassMarked:{},notice:'找出意思相同的两张词卡'})
    this.sync(result.round)
    if(!this.data.gardenPractice){
      if(result.round.complete)this.saveRecall(result.round.token)
      else this.refreshCompass()
    }
    this.music()
  },
  async refreshCompass(){
    const round=this.data.round
    if(!round||round.complete)return
    const request=this.compassRequest=(this.compassRequest||0)+1
    const current=()=>this.open&&this.compassRequest===request&&this.data.round?.id===round.id
    try{
      const stock=await api.get('/shop/tools',{round_id:round.id})
      if(current())this.setData({compassState:'ready',compassCount:stock.match_hint,
        ...compassHighlight(this.data.round,stock.match_active||[])})
    }catch(error){
      if(current())this.setData({compassState:error.status===401?'guest':'error',compassCount:0,compassActive:false,compassMarked:{}})
    }
  },
  onAuthSuccess(){return this.data.gardenPractice?this.loadGarden():this.refreshCompass()},
  saveRecall(ticket){api.post('/free-practice/match-completed',{ticket}).catch(()=>{})},
  async useCompass(){
    const {round,pending,compassCount,compassActive,compassState}=this.data
    if(!round||round.complete||pending||compassActive||compassState==='loading')return
    if(compassState==='guest'){this.openSignin();return}
    if(compassState==='error')return this.refreshCompass()
    if(!compassCount){studentNav.open(this,'/pages/mall/detail?view=item&id=match_hint&from=match');return}
    this.compassRequest++
    this.setData({pending:true,wordsOpen:false,selected:''})
    try{
      const result=await api.post('/shop/tools/match_hint',{ticket:round.token})
      if(this.open&&this.data.round?.id===round.id){
        this.setData({compassCount:result.count,notice:'配对罗盘标出了这一对词卡。',
          ...compassHighlight(this.data.round,result.hint)})
      }
    }catch(error){
      if(this.open){
        this.setData({notice:error.message})
        if(error.code==='NO_STOCK'||error.status===401)this.refreshCompass()
      }
    }
    finally{if(this.open)this.setData({pending:false})}
  },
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
    if(this.data.textbook){
      this.showTextbookBoard(await api.newMatchBoard(this.data.books[this.data.bookIndex].id))
      return
    }
    this.startKey=this.startKey||key()
    const round=await api.coursePreview('POST',root,{start_key:this.startKey,lesson_no:this.data.lessonNo})
    if(!this.open)return
    wx.setStorageSync(this.storageKey,round.id)
    this.startKey=null
    this.setData({selected:'',marked:{},wordsOpen:false,notice:'找出意思相同的两张词卡'})
    this.sync(round)
    this.music()
  },
  retry(){return this.data.gardenPractice?this.loadGarden():this.data.textbook?this.loadTextbook():this.load()},
  pickLesson(e){
    const no=Number(e.currentTarget.dataset.lesson)
    if(no===this.data.lessonNo||this.data.pending||this.loading||!this.data.openLessons.some(l=>l.lesson_no===no))return
    this.stopAudio()
    return this.load(no)
  },
  repeat(){return this.nextRound()},
  toggleMatchSound(){return this.toggleSound()},
  gameHint(){return this.hint()},
  async replayGame(){
    const round=this.data.round
    if(!round||round.complete||this.data.pending||this.loading||this.replayConfirming)return
    this.replayConfirming=true
    try{
      if(await require('../../lib/screen').confirm('重玩本局？','本局会重新计时，已消除的词卡将恢复。','重玩')&&
         this.open&&round.id===this.data.round?.id&&!this.data.round.complete)return await this.nextRound()
    }finally{this.replayConfirming=false}
  },
  async nextRound(){
    if(this.data.pending||this.loading)return
    if(this.data.gardenPractice)return this.loadGarden()
    this.stopAudio()
    this.setData({pending:true,error:''})
    try{
      const round=this.data.round
      if(this.data.textbook&&round){
        const action=round.complete?(round.number===round.total_rounds?'restart_book':'next'):'replay'
        try{this.showTextbookBoard(await api.continueMatchBoard(round.token,action))}
        catch(error){
          if(error.code!=='GAME_EXPIRED')throw error
          await this.newRound()
          if(this.open)wx.showToast({title:'已从第 1 局重新开始',icon:'none'})
        }
      }else await this.newRound()
    }
    catch(e){
      if(!this.open)return
      const notice=e.message||'暂时无法开始下一局，请重试。'
      this.setData({notice})
      if(this.data.round?.complete)wx.showToast({title:notice,icon:'none'})
    }
    finally{if(this.open)this.setData({pending:false})}
  },
  showRoundRules(){
    const count=this.data.books[this.data.bookIndex]?.pair_count
    require('../../lib/learning-dialog').show({title:'分局规则',content:`这册有 ${count} 对可用词汇。15 对以内同局呈现，超过 15 对按教材课次分局。卡片随机排列，同一轮各局用词互不重复。`,showCancel:false})
  },
  async move(ids){
    if(!this.data.round||this.data.pending||this.data.round.complete)return
    const before=this.data.round.id
    clearTimeout(this.speechDelay)
    const marked={}
    ids.forEach(id=>{marked[id]='picked'})
    this.setData({pending:true,marked})
    try{
      const data=this.data.gardenPractice ? await api.post(gardenPractice,{token:this.data.round.token,ids}) :
        this.data.textbook ? await api.updateMatchBoard(this.data.round.token,ids) :
        await api.coursePreview('POST',`${root}/${before}/actions`,{request_key:key(),kind:'match',ids})
      if(!this.open||this.data.round.id!==before)return
      if(data.verdict==='incorrect')this.missedCards.add(ids[0])
      ids.forEach(id=>{marked[id]=data.verdict==='correct'?'correct':'wrong'})
      this.setData({marked:{...marked},notice:data.verdict==='correct'?'配对成功！':'还不对，换一张试试'})
      if(data.round.complete)this.stopAudio()
      if(!data.round.complete)this.cue(data.verdict)
      if(!data.round.complete&&data.verdict==='correct'&&this.data.sound){
        const word=this.data.lesson.words.flatMap(w=>w.forms).find(f=>f.en===data.matched_word)
        if(word?.audio_url)this.speechDelay=setTimeout(()=>this.play(word.audio_url,true),275)
      }
      await delay(data.verdict==='correct'?250:380)
      if(this.open&&this.data.round.id===before){
        if(data.garden)this.setData({gardenReward:data.garden})
        this.sync(data.round,true)
        this.setData({marked:{}})
        if(this.data.textbook&&!this.data.gardenPractice&&data.round.complete)this.saveRecall(data.round.token)
      }
    }catch(e){
      if(!this.open)return
      this.setData({marked:{},notice:e.message||'暂时没收到结果，请再试一次。'})
      if(this.data.gardenPractice){
        if(e.code==='LOGIN_REQUIRED')this.openSignin()
        if(e.code==='GAME_EXPIRED')this.setData({error:e.message})
      }else if(!this.data.textbook){
        try{this.sync(await api.coursePreview('GET',`${root}/${before}`))}catch(_){/* Keep the last known board. */}
      }
    }finally{
      if(this.open)this.setData({selected:'',pending:false})
    }
  },
  tapCard(event){
    const r=this.data.round,id=event.currentTarget.dataset.id
    if(!r||r.complete||this.data.pending||this.data.wordsOpen)return
    const move=selectCard(r.cards,this.data.selected,id)
    if(!move)return
    this.music()
    if(move.parts)return this.move(move.parts)
    this.setData({selected:move.selected,notice:move.prompt||'找出意思相同的两张词卡'})
  },
  hint(){if(!this.data.pending&&this.data.lesson?.words?.length)this.setData({wordsOpen:true,selected:'',notice:'找出意思相同的两张词卡'})},
  closeWords(){this.setData({wordsOpen:false})},
  keepWordsOpen(){},
  toggleSound(){
    const sound=!this.data.sound
    this.setData({sound})
    if(sound){
      this.musicFailed=false
      this.enableCues=true
      this.music()
    }else{
      clearTimeout(this.speechDelay)
      for(const [id,player] of Object.entries(this.channels||{}))if(id!=='voice')player.stop()
      score.close(this)
    }
  },
  stopAudio(){
    clearTimeout(this.speechDelay)
    clearTimeout(this.duckTimer)
    for(const audio of Object.values(this.channels||{}))audio.stop()
    score.leave(this)
  },
  channel(name){
    if(!wx.createInnerAudioContext)return null
    this.channels=this.channels||{}
    if(!this.channels[name]){
      const audio=wx.createInnerAudioContext()
      audio.onError(()=>{
        if(!this.open)return
        if(name==='voice')score.release(this)
        if(localCues[name]&&!this.localEffects[name]){
          this.localEffects[name]=true
          audio.src=localCues[name]
        }
        if(this.visible&&name==='voice'&&!this.quietAudio)
          wx.showToast({title:'读音暂时无法播放，请重试',icon:'none'})
      })
      if(name==='voice')audio.onEnded?.(()=>score.release(this))
      this.channels[name]=audio
    }
    return this.channels[name]
  },
  prepareCues(sounds){
    this.localEffects=this.localEffects||{}
    this.musicFailed=false
    for(const name of ['correct','incorrect','clear','clap']){
      if(!score.track('match',name)&&!sounds?.[name])continue
      const audio=this.channel(name)
      if(!audio)continue
      audio.loop=false
      audio.volume=name==='incorrect' ? .32 : name==='clap' ? .46 : .38
      audio.src=this.localEffects[name]?localCues[name]:score.track('match',name)||api.resource(sounds[name])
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
    if(this.data.round)score.start(this)
  },
  cue(name){
    if(!this.data.sound||(!this.enableCues&&!personal.cache().game_sound)||!this.open||!this.visible||this.voiceBusy)return
    const audio=this.channels?.[name]
    if(!audio?.src)return
    for(const [id,player] of Object.entries(this.channels))if(id!=='voice')player.stop()
    audio.play()
  },
  play(path,quiet=false){
    if(!this.visible||!this.open||!path)return
    this.quietAudio=quiet
    for(const [id,player] of Object.entries(this.channels||{}))if(id!=='voice')player.stop()
    score.silence(this)
    if(!this.playAudio('voice',path,{volume:.85}))score.release(this)
  },
  wordAudio(e){this.play(e.currentTarget.dataset.audio)},
  returnGarden(){
    if(this.data.pending)return
    const previous=typeof getCurrentPages==='function'?getCurrentPages().slice(-2,-1)[0]:null
    if(previous?.route==='pages/garden/garden'){
      studentNav.leave(this,gardenPage)
    }else wx.redirectTo({url:gardenPage})
  },
  goBack(){return studentNav.back(this)},
  home(){wx.switchTab({url:'/pages/home/home'})},
}
auth.attach(matchPage)
guidedPage('match',matchPage,{repeat:true,pickLesson:{when:changedLesson}})
