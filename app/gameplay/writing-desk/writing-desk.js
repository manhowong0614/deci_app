const studentNav=require('../../lib/student-nav')
const api = require('../../lib/api')
const courseBooks = require('../../lib/course-books')
const {image} = require('../../lib/image-assets')
const {cancelCheck,queueCheck,isCompleteText} = require('../../lib/answer-completion')
const {games} = require('../../lib/writing-games')
const {games:textbook} = require('../../lib/textbook-games')
const recorder = require('../shared/local-recorder')
const score = require('../shared/game-score')
const courseMission = require('../shared/course-mission')
const courseMatch = require('../shared/course-match')
const courseResult = require('../shared/course-result')
const {openRecall,practiceCards}=require('../shared/recall')
const auth = require('../../lib/auth-sheet')
const {guidedPage} = require('../shared/game-guide')

const bookPreference = 'deci.writing.book'

const page={
  data: {config:null, books:[], bookIndex:0, bookTitle:'', items:[], question:null, index:0, typed:'',
    level:1,totalLevels:1,passed:false,correctCount:0,
    feedback:null, review:[], complete:false, loading:true, busy:false, error:'', submitError:'',
    picked:[], marks:{}, selected:'', playing:false, heard:{}, recording:false,
    starting:false, take:false, heardTake:false, stock:{}, remaining:null, errorCode:'',
    playingIndex:null, questionTransition:null, missionFeedback:'', missionVerdict:''},

  ...courseMission,
  ...courseMatch,
  ...require('../shared/game-tools').methods,
  ...courseResult.methods,
  openRecall,

  skipEntryGuide(options){return options.direct==='1'&&options.mission==='1'},

  onLoad(options) {
    const mode = options.game
    const validMode=Object.prototype.hasOwnProperty.call(games,mode)||Object.prototype.hasOwnProperty.call(textbook,mode)
    if((options.mission==='1'||options.desk)&&validMode){
      this.mode=mode
      this.mission={book:options.book,lesson_id:courseBooks.lessonFromQuery(options.lesson),unit_id:courseBooks.lessonFromQuery(options.unit),
        mode:options.attempt||'formal',replace:options.replace==='1',desk:options.desk,direct:options.direct==='1'}
      this.setData({mode,mission:true,matchMission:mode==='match',desk:!!options.desk,direct:options.direct==='1',canDesk:!['radio','relay','picture-reporter','postcard'].includes(mode),config:{...(games[mode]||textbook[mode]),cover:image(`/assets/game-covers/${mode}.jpg`),multiline:['sentence-repair','postcard'].includes(mode)}})
      this.initMatchControls()
      this.initialLoad=this.loadMission()
      return this.initialLoad
    }
    if(mode==='match'){
      const book=options.book?`&book=${encodeURIComponent(options.book)}`:''
      wx.redirectTo({url:`/gameplay/word-match/word-match?mode=textbook${book}`,
        fail:()=>this.setData({loading:false,error:'单词消消乐暂时打不开，请回自由选练重试。'})})
      return
    }
    const config = games[mode] || textbook[mode]
    if (!validMode) {
      this.setData({loading:false, error:'请从自由选练选择一种写作玩法。'})
      return
    }
    this.mode = mode
    this.preferredBook = options.book || wx.getStorageSync(bookPreference)
    this.setData({mode,config:{...config,cover:image(`/assets/game-covers/${mode}.jpg`)}})
    this.initMatchControls()
    if(config.textbook)this.refreshStock()
    this.initialLoad = this.loadBooks()
    return this.initialLoad
  },

  inviteDesk(){
    if(!this.mission||this.mission.desk||!this.data.canDesk)return
    wx.navigateTo({url:'/pages/course-games/course-games?'+api.query({mode:'pk',book:this.mission.book,lesson:this.mission.lesson_id,game:this.mode})})
  },

  onShow() {
    this.matchHidden=false
    if(this.data.question&&!this.data.complete)score.start(this)
    if(this.mission){this.startMissionClock();return this.data.missionRound?this.syncMission():this.initialLoad}
    const id = this.pendingPracticeBook
    this.pendingPracticeBook = null
    if (id && id !== this.data.books[this.data.bookIndex]?.id) {
      this.preferredBook = id
      this.initialLoad = this.loadBooks()
    }
    if(this.returningFromPlus){
      this.returningFromPlus=false
      return api.get('/free-practice/limits').then(state=>{
        if(!this.closed&&(state.plus||state.games[this.mode]>0))this.setData({errorCode:'PLAY_AVAILABLE',error:'现在可以继续练习。'})
      }).catch(()=>{})
    }
    return this.initialLoad
  },

  onUnload() {
    this.stopMissionClock()
    this.closed = true
    this.disposed = true
    this.hideMatchControls()
    clearTimeout(this.questionTransitionTimer)
    this.resetMedia()
  },

  onHide() {
    this.stopMissionClock()
    this.hideMatchControls()
    clearTimeout(this.questionTransitionTimer)
    if(this.data.questionTransition)this.setData({questionTransition:null})
    cancelCheck(this)
    this.stopAudio()
    if(this.data.recording || this.data.starting){
      recorder.discard(this)
      this.setData({recording:false,starting:false})
    }
  },

  async loadBooks() {
    this.setData({loading:true, error:''})
    try {
      const {items, default:defaultBook} = await api.writingBooks()
      if (this.closed) return
      if (!items.length) throw new Error('暂时没有可用的教材。')
      const preferred = items.findIndex(book => book.id === this.preferredBook)
      const index = preferred >= 0 ? preferred : Math.max(0, items.findIndex(book => book.id === defaultBook))
      wx.setStorageSync(bookPreference, items[index].id)
      this.setData({books:items, bookIndex:index, bookTitle:items[index].title})
      await this.startRound()
    } catch (error) {
      if (!this.closed) this.setData({loading:false, error:error.message})
    }
  },

  openBookPicker() {
    if (this.data.busy || this.data.loading || this.data.recording || this.data.starting) return
    const current = this.data.books[this.data.bookIndex]
    if (current) courseBooks.openPracticePicker('writing', current.id, id => {this.pendingPracticeBook = id})
  },

  retry() {
    if(this.mission)return ['MISSION_SWITCH','CHAPTER_LOCKED'].includes(this.data.errorCode)?this.backToMission():this.loadMission()
    if (!this.mode || this.data.loading || this.data.busy) return
    return this.data.books.length ? this.startRound() : this.loadBooks()
  },

  onAuthSuccess(){if(!this.mission)this.refreshStock();return this.retry()},
  plusPage(){this.returningFromPlus=true;studentNav.membership(this)},
  async refreshStock(){
    try{const stock=await api.get('/shop/tools');if(!this.closed)this.setData({stock})}catch(_){/* Guests can play basic games. */}
  },

  async startRound(level,{replay=false}={}) {
    score.stopVoice(this)
    const book = this.data.books[this.data.bookIndex]
    const levelKey=`deci.practice.level:${api.base()}:${book.id}:${this.mode}`
    if(replay){
      this.stopAudio()
      this.setData({busy:true,submitError:''})
    }else{
      this.resetMedia()
      this.setData({loading:true,error:'',errorCode:'',question:null,items:[]})
    }
    try {
      const run = this.data.config.textbook ? api.textbookRound : api.writingRound
      const requestedLevel=level||wx.getStorageSync(levelKey)||1
      const result=this.data.config.limited
        ? await api.post('/free-practice/rounds',{game:this.mode,book:book.id,level:requestedLevel})
        : await run(this.mode,book.id,requestedLevel)
      const {items} = result
      if (!items.length) throw new Error('这本教材的题量暂时不足。')
      if (!this.closed){
        wx.setStorageSync(levelKey,result.level)
        if(replay)this.resetMedia()
        this.setData({...this.inputState(),busy:false,submitError:'',index:0,feedback:null,review:[],recallCards:[],
          recallDone:false,complete:false,passed:false,correctCount:0,items,question:this.displayQuestion(items[0]),
          loading:false,level:result.level,totalLevels:result.total_levels,remaining:result.remaining??null},
          ()=>{score.start(this);wx.pageScrollTo?.({scrollTop:0,duration:0})})
      }
    } catch (error) {
      if(this.closed)return
      if(replay){
        this.setData({busy:false})
        wx.showToast({title:error.message||'重玩失败，本局已保留',icon:'none'})
      }else this.setData({loading:false,error:error.message,errorCode:error.code||''})
    }
  },
  nextLevel(){
    const {complete,passed,level,totalLevels,loading}=this.data
    if(complete&&passed&&level<totalLevels&&!loading)return this.startRound(level+1)
  },

  type(event) {
    const typed=event.detail.value
    if(this.data.busy||this.data.feedback||this.mission&&!this.missionInput()||typed===this.data.typed)return
    this.setData({typed,submitError:'',checkFailed:false})
    this.checkWhenReady()
  },

  inputState() {
    return {gameTip:'',typed:'',picked:[],marks:{},selected:'',playing:false,heard:{},recording:false,
      starting:false,take:false,heardTake:false,checkFailed:false,toolHint:'',hiddenChip:null,retried:false,showAnswer:false}
  },

  displayQuestion(question){
    if(!question)return null
    const {answer_length:length,kind,chips=[],clips=[],stems=[]}=question
    const slots=kind==='typed'&&length>=1&&length<=12
      ?length:kind==='order'?chips.length:0
    const options=chips.map(chip=>/[\u3400-\u9fff]/.test(chip.label)?{...chip,hasHan:true}:chip)
    return {...question,chips:options,chipCount:chips.length,clipCount:clips.length,stemCount:stems.length,
      slotCount:slots,slots:Array.from({length:slots},(_,index)=>index)}
  },

  waitForQuestion(){
    clearTimeout(this.questionTransitionTimer)
    this.questionTransitionTimer=setTimeout(()=>{
      if(this.closed||this.matchHidden)return
      this.setData({questionTransition:null},()=>{
        const question=this.data.question
        if(!question&&this.mission.desk||question&&!question.clips?.length&&question.kind!=='speak')this.missionReady()
      })
    },this.data.motion==='quiet'?360:850)
  },

  revealAnswer(){this.setData({showAnswer:true,submitError:''})},

  async useTool(event){
    const id=event.currentTarget.dataset.id
    const {question,feedback,stock,busy}=this.data
    if(!question||busy||!stock[id]||(id==='answer_retry'?!feedback?.retry_proof:!!feedback))return
    cancelCheck(this)
    this.setData({busy:true,submitError:''})
    try{
      const body={ticket:question.ticket}
      if(id==='answer_retry')body.proof=feedback.retry_proof
      const result=await api.post('/shop/tools/'+id,body)
      if(this.closed||this.data.question?.ticket!==question.ticket)return
      const patch={stock:{...this.data.stock,[id]:result.count}}
      if(id==='answer_retry')Object.assign(patch,{feedback:null,typed:'',picked:[],marks:{},selected:'',retried:true})
      else if(id==='choice_hint')patch.hiddenChip=result.hint
      else patch.toolHint=id==='spell_lens'?'开头字母 · '+result.hint:'第一块词片 · '+result.hint
      this.setData(patch)
    }catch(error){if(!this.closed)this.setData({submitError:error.message})}
    finally{if(!this.closed){this.setData({busy:false});this.checkWhenReady()}}
  },

  stopAudio() {
    const player = this.player
    this.player = null
    if(player){player.stop();player.destroy();score.release(this)}
    if(!this.closed) this.setData({playing:false,playingIndex:null})
  },

  resetMedia() {
    cancelCheck(this)
    this.stopAudio()
    recorder.discard(this)
    recorder.removeClip(this.clip)
    this.clip = ''
  },

  requiredAudio() {
    const {question,heard} = this.data
    return !(question?.clips?.length) || question.clips.every((_,i)=>heard[i])
  },

  play(event) {
    const index = Number(event.currentTarget.dataset.index)
    const {question,recording,starting,take} = this.data
    const own = index<0
    if(recording||starting||!question||own&&!take||question.kind==='speak'&&!question.modelFirst&&!take) return
    const url = own ? this.clip : question.clips?.[index]
    if(!url) return
    if(!wx.createInnerAudioContext){this.setData({submitError:'当前环境无法播放录音。'});return}
    score.stopVoice(this)
    this.stopAudio()
    score.silence(this)
    const player=this.player=wx.createInnerAudioContext()
    player.onEnded(()=>{
      if(player!==this.player) return
      this.stopAudio()
      if(own) this.setData({heardTake:true})
      else this.setData({heard:{...this.data.heard,[index]:true}})
      if(this.mission){
        if(question.kind==='speak'){
          if(this.missionInput()&&this.answerValue())this.missionText()
        }
        if((!own&&this.requiredAudio()||own&&!question.modelFirst)&&!this.data.question?.deadline)this.missionReady()
      }else this.checkWhenReady()
    })
    player.onError(()=>{
      if(player!==this.player) return
      this.stopAudio()
      this.setData({submitError:'音频没有播放成功，请再试一次。'})
    })
    this.setData({playing:true,playingIndex:index,submitError:''})
    player.src=own?url:api.resource(url);player.play()
  },

  async record() {
    if(this.data.recording){recorder.stop(this);return}
    const {question,starting,feedback} = this.data
    if(starting||feedback||question?.kind!=='speak'||question.modelFirst&&!this.requiredAudio()) return
    score.stopVoice(this)
    this.stopAudio()
    score.silence(this)
    this.setData({starting:true,submitError:''})
    try{
      await new Promise((success,fail)=>wx.authorize({scope:'scope.record',success,fail}))
      if(this.closed || !this.data.starting || this.data.question?.ticket!==question.ticket) return
      recorder.start(this,{
        startedCallback:()=>{this.setData({starting:false,recording:true});if(this.mission)this.missionReady()},
        finish:clip=>{
          score.release(this)
          if(this.closed || this.data.question?.ticket!==question.ticket){recorder.removeClip(clip?.tempFilePath);return}
          this.setData({starting:false,recording:false})
          if(!clip?.tempFilePath || clip.duration<500){recorder.removeClip(clip?.tempFilePath);this.setData({submitError:'这段录音太短，请读完一句再停。'});return}
          recorder.removeClip(this.clip)
          this.clip=clip.tempFilePath
          this.setData({take:true,heardTake:false})
        },
        fail:()=>{score.release(this);this.setData({starting:false,recording:false,submitError:'录音没有成功，请再试一次。'})},
      })
    }catch(_){score.release(this);if(!this.closed)this.setData({starting:false,submitError:'请允许麦克风权限后再录。'})}
  },

  chooseChip(event) {
    if(this.mission)return this.missionChip(event)
    const id = String(event.currentTarget.dataset.id)
    const {question,picked,feedback,busy} = this.data
    if(!question||feedback||busy||id===this.data.hiddenChip) return
    const chip=question.chips?.find(item=>item.id===id)
    if(!chip) return
    if(question.kind==='choice') this.setData({selected:id})
    if(question.kind==='order'){
      const partial = picked.some(item=>item.id===id) ? picked.filter(item=>item.id!==id) : [...picked,chip]
      this.setData({picked:partial,marks:Object.fromEntries(partial.map(item=>[item.id,true])),gameTip:''})
    }
    if(question.kind==='mark'){
      const next = picked.length===1 && Number(id)>=Number(picked[0].id) ? [picked[0],chip] : [chip]
      const marks = next.length===2 ? question.chips.filter(item=>Number(item.id)>=Number(next[0].id)&&Number(item.id)<=Number(id)) : next
      this.setData({picked:next,marks:Object.fromEntries(marks.map(item=>[item.id,true]))})
    }
    return this.checkWhenReady()
  },

  answerValue() {
    const {question,typed,picked,selected,take,heardTake,recording,starting,playing} = this.data
    if(!question || playing || recording || starting || !this.requiredAudio()) return null
    if(question.kind==='choice') return selected || null
    if(question.kind==='order') return picked.length===question.chips.length ? picked.map(item=>item.label) : null
    if(question.kind==='mark') return picked.length===2 ? picked.map(item=>item.id) : null
    if(question.kind==='speak') return take&&heardTake?'compared':null
    return typed.trim()||null
  },

  finishTyping(){return this.checkWhenReady(true)},

  checkWhenReady(finished=false) {
    cancelCheck(this)
    const {question,typed,feedback,busy}=this.data
    if(this.closed||feedback||busy||!this.answerValue())return
    if(finished||(question.kind&&question.kind!=='typed'))return this.submit()
    if(this.mode==='postcard')return
    if(isCompleteText(typed,question.answer_length))queueCheck(this,()=>{
      if(this.data.question?.ticket===question.ticket&&this.data.typed===typed)this.submit()
    })
  },

  async submit() {
    if(this.mode==='postcard'&&(this.data.typed.match(/[A-Za-z]+(?:[-'’][A-Za-z]+)*/g)||[]).length<3){
      this.setData({submitError:'请先写满三个英文单词。'})
      return
    }
    if(this.mission)return this.missionText()
    const {question, busy, feedback,config} = this.data
    const answer=this.answerValue()
    if (this.closed || !question || !answer || feedback || busy) return
    cancelCheck(this)
    this.setData({busy:true,submitError:'',checkFailed:false})
    try {
      const check=config.textbook?api.textbookCheck:api.writingCheck
      const result = await check(question.ticket, answer, config.limited)
      const response=question.kind==='choice'?question.chips.find(chip=>chip.id===answer).label:
        question.kind==='mark'?question.chips.slice(Number(answer[0]),Number(answer[1])+1).map(chip=>chip.label).join(' '):
        Array.isArray(answer)?answer.join(' '):question.kind==='speak'?'已回听对照':answer
      if (!this.closed){
        this.setData({feedback:result,response,
          showAnswer:!result.retry_proof||!this.data.stock.answer_retry||this.data.retried})
        const correct=result.verdict==='correct'
        this.playMatchSound(correct?'correct':result.verdict==='compare'?'clear':'incorrect',correct&&result.audio_url)
      }
    } catch (error) {
      if (!this.closed) this.setData({submitError:error.message,checkFailed:true})
    } finally {
      if (!this.closed) this.setData({busy:false})
    }
  },

  next() {
    const {index, items, feedback, review, response} = this.data
    if (!feedback || this.data.busy) return
    const nextIndex = index + 1
    const history = [...review, {...feedback, typed:response, number:nextIndex}]
    const correctCount=history.filter(item=>item.verdict==='correct'||item.verdict==='compare').length
    this.resetMedia()
    this.setData({review:history, index:nextIndex, question:this.displayQuestion(items[nextIndex]),
      recallCards:nextIndex===items.length?practiceCards(history):[],
      ...this.inputState(), submitError:'', feedback:null, complete:nextIndex === items.length,
      correctCount, passed:correctCount*5>=items.length*4},()=>wx.pageScrollTo?.({scrollTop:0,duration:0}))
    if(nextIndex===items.length){score.leave(this);if(this.data.passed)this.playMatchSound('clap')}
  },
}
auth.attach(page)
guidedPage(query=>query.game==='match'&&query.mission!=='1'&&!query.desk?null:query.game,page,{})
