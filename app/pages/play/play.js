const focus = require('../../lib/audio-focus')
const match = require('../../lib/match-feedback')
const audioSettings=require('../../lib/game-audio')
const {register,api,confirm,confirmSwitch}=require('../../lib/screen')
const {modes,modeName,modeTip}=require('../../lib/modes')
const {legacyGuide}=require('../../lib/guide-lessons')

function articleParts(round){
  if(!round.article)return []
  const glossary=new Map(round.revealable_words.map(w=>[w.en.toLowerCase(),w]))
  return (round.article.match(/[A-Za-z]+|[^A-Za-z]+/g)||[]).map((text,i)=>({i,text,word:glossary.get(text.toLowerCase())||null}))
}
const {cancelCheck,queueCheck,isCompleteText}=require('../../lib/answer-completion')

function state(round, words){
  const current=round.current
  const kind=current?.kind||round.mode
  const title=modeName(round.mode)
  const flashAudio=kind==='flash' && current?.sense_id && words?.find(w=>w.sense_id===current.sense_id)?.audio_url
  return {flashAudio:flashAudio||null,round,current:current||null,title,kind,modeIcon:modes.some(m=>m.id===round.mode)?round.mode:'flash',guide:modeTip(kind==='article'?'articleQuiz':kind),
    guideLabel:round.mode==='gauntlet'?'本题 · '+modeName(kind):'本关玩法',
    board:round.board||[],left:(round.board||[]).filter(c=>c.side==='en'),right:(round.board||[]).filter(c=>c.side==='zh'),
    order:[],remaining:current?.chunks||[],input:'',answerError:'',first:null,hinted:[],flipped:false}
}
register({
  data:{feedback:'',evidence:[],conclusion:'',history:[],guideCard:null},
  async fetchView(){
    this.visible=true
    this.setData({matchEffect:'',matchIds:[]})
    let round
    if(this.roundId||this.query.id){
      round=await api.get('/rounds/'+encodeURIComponent(this.roundId||this.query.id))
    }else{
      const payload={...this.query}
      if(payload.group!==undefined)payload.group=Number(payload.group)
      try{round=await api.post('/rounds',payload)}
      catch(e){if(e.code!=='ACTIVE_ROUND')throw e
        round=await api.get('/rounds/'+encodeURIComponent(e.round_id))
        // Legacy book rounds do not expose their unit/group, so a new group cannot be assumed to match.
        const matches=round.mode===payload.mode && round.source===payload.source &&
          round.chapter===(payload.chapter||null) && round.dictionary_slug===payload.dictionary_slug && round.module_id===payload.module_id &&
          payload.source!=='book'
        if(matches)wx.showToast({title:'已恢复进行中的挑战',icon:'none'})
        else{
          const finished=round.status==='ready'
          const switchRound=await confirmSwitch(modeName(round.mode),modeName(payload.mode),finished)
          if(!switchRound){this.home();return {round:null}}
          const previous='/rounds/'+encodeURIComponent(round.id)
          await api.post(previous+(finished?'/settle':'/abandon'),{revision:round.revision})
          round=await api.post('/rounds',payload)
        }
      }
    }
    this.roundId=round.id
    wx.setNavigationBarTitle({title:modeName(round.mode)})
    const preview=await api.get(this.path('/preview'))
    const active=round.status==='active'&&this.visible&&!this.disposed
    const guideKey='deci.guide.legacy.'+round.mode
    const guideCard=active&&!wx.getStorageSync(guideKey)?{...legacyGuide(round.mode,modeName(round.mode)),key:guideKey}:null
    if(active&&!guideCard)audioSettings.enter(this)
    return {...state(round,preview.words),guideCard,articleParts:articleParts(round),awaitNext:false,feedback:'',lastWord:null,previewWords:preview.words,receipt:round.reward||null,
      readArticle:!!round.article&&!round.done&&!this.articleClosed}
  },
  guideConfirm(){
    const card=this.data.guideCard
    if(!card||this.disposed)return
    wx.setStorageSync(card.key,true)
    this.setData({guideCard:null})
    if(this.visible)audioSettings.enter(this)
  },
  stopGuideScroll(){},
  guideCancel(){},
  path(suffix){return '/rounds/'+encodeURIComponent(this.roundId)+suffix},
  async change(action,fields){
    try{return await api.post(this.path('/'+action),{revision:this.data.round.revision,...fields})}
    catch(e){
      if(['STALE_REVISION','ROUND_EXPIRED','WRONG_STATE'].includes(e.code)){
        await this.reload();throw new Error('回合状态已更新，请查看当前进度。')
      }
      throw e
    }
  },
  async send(fields){
    const r=this.data.round
    if(r.status!=='active'||this.data.awaitNext)return
    const body=r.board?fields:{item_id:r.current.id,...fields}
    const sequence=this.sequence
    const result=await this.change('answers',body)
    if(this.disposed||sequence!==this.sequence)return
    const history=this.data.history.filter(w=>w.sense_id!==result.word.sense_id)
    const audioWord=this.data.previewWords.find(w=>w.sense_id===result.word.sense_id)
    const lastWord={...result.word,audio_url:audioWord?.audio_url||null}
    if(r.mode==='clear'){
      await match.show(this,result.correct,fields.card_ids,lastWord.audio_url,audioSettings.preferences().game_sound)
      audioSettings.cue(this,result.correct?'correct':'incorrect',r.stage,{effect:false})
      if(this.disposed||sequence!==this.sequence)return
    }else {
      // The preview holds word recordings only. Self-ratings and sentence ordering
      // do not have a graded word to pronounce.
      const wordAnswer=result.correct&&lastWord.audio_url&&!['flash','order'].includes(this.data.kind)
      if(wordAnswer&&audioSettings.preferences().game_sound)match.speak(this,lastWord.audio_url,r.mode==='pair')
      else if(!this.answerVoice||r.mode!=='pair')this.stopAudio()
      audioSettings.cue(this,result.correct?'correct':'incorrect',r.stage)
    }
    history.push(lastWord)
    this.setData({...state(result.round,this.data.previewWords),history,lastWord,matchIds:[],matchEffect:'',feedback:r.mode==='clear'?'':result.feedback,correct:result.correct,
      awaitNext:!r.board,bookmarked:false})
  },
  next(){this.setData({awaitNext:false,feedback:'',lastWord:null})},
  choose(e){return this.send({choice_id:e.currentTarget.dataset.id})},
  selfRate(e){return this.send({self_known:e.currentTarget.dataset.known==='yes'})},
  type(e){
    const {current,input,awaitNext}=this.data
    const value=e.detail.value
    if(this.working||awaitNext||value===input)return
    this.setData({input:value,answerError:''})
    cancelCheck(this)
    const holes=current?.mask?.match(/_/g)?.length
    if(holes&&(isCompleteText(value,holes)||isCompleteText(value,current.mask.length)))queueCheck(this,()=>{
      if(this.visible&&this.data.current?.id===current.id&&this.data.input===value)this.spell()
    })
  },
  async spell(){
    cancelCheck(this)
    if(!this.data.input.trim())return
    try{await this.send({text:this.data.input.trim()})}
    catch(e){if(!this.disposed)this.setData({answerError:e.message})}
  },
  flip(){this.setData({flipped:true})},
  piece(e){
    if(this.working||this.data.awaitNext)return
    const id=e.currentTarget.dataset.id,piece=this.data.remaining.find(p=>p.id===id)
    if(!piece)return
    const remaining=this.data.remaining.filter(p=>p.id!==id)
    this.setData({order:[...this.data.order,piece],remaining,answerError:''})
    if(!remaining.length)return this.checkOrder()
  },
  undo(){const order=this.data.order.slice(),piece=order.pop();if(piece)this.setData({order,remaining:[...this.data.remaining,piece]})},
  async checkOrder(){
    if(this.data.remaining.length)return
    try{await this.send({ordered_ids:this.data.order.map(p=>p.id)})}
    catch(e){if(!this.disposed)this.setData({answerError:e.message})}
  },
  pick(e){
    const card=this.data.board.find(c=>c.id===e.currentTarget.dataset.id)
    if(!card||card.matched)return
    const first=this.data.first
    if(!first||first.side===card.side){this.setData({first:first?.id===card.id?null:card});return}
    return this.send({card_ids:[first.id,card.id]})
  },
  async hint(){const res=await this.change('hint',{});this.setData({...state(res.round,this.data.previewWords),hinted:res.revealed_cards,feedback:'点选高亮的一对词卡。'})},
  async prediction(e){const r=await this.change('prediction',{choice_id:e.currentTarget.dataset.id});this.setData({round:r})},
  inspect(e){const part=this.data.articleParts[e.currentTarget.dataset.i];if(part?.word)this.setData({articleWord:part.word})},
  readDone(){this.articleClosed=true;this.setData({readArticle:false})},
  async bookmark(e){
    const id=e.currentTarget.dataset.id||this.data.lastWord?.sense_id
    if(id){await api.put('/words/'+encodeURIComponent(id)+'/bookmark',{saved:true});wx.showToast({title:'已收藏'})}
  },
  rewardShop(e){const id=e.currentTarget.dataset.id;wx.navigateTo({url:'/pages/shop/shop'+(id?'?offer='+encodeURIComponent(id):'')})},
  async settle(){
    const reward=await this.change('settle',{})
    audioSettings.cue(this,'finish',this.data.round.stage)
    this.setData({receipt:reward,awaitNext:false,round:{...this.data.round,status:'settled',reward}})
  },
  evidence(e){this.setData({evidence:e.detail.value})},
  conclusion(e){this.setData({conclusion:e.currentTarget.dataset.id})},
  async discover(){
    const res=await api.post(this.path('/discovery'),{choice_id:this.data.conclusion,evidence_ids:this.data.evidence})
    this.setData({discoveryFeedback:res.feedback,noteSaved:res.saved_note})
  },
  async abandon(){
    if(await confirm('结束这次挑战？','本局结束后不能继续作答。返回主页可以保留进度。','结束本局')){
      await this.change('abandon',{});this.home()
    }
  },
  home(){wx.switchTab({url:'/pages/home/home'})},
  nextChapter(){getApp().globalData.selectedChapter=this.data.receipt.next_chapter;this.home()},
  async listen(){
    const question=this.data.current
    this.stopAudio()
    focus.acquire(this)
    const version=this.audioVersion
    const bytes=await api.audio(question.audio)
    if(this.audioVersion!==version||this.disposed)return
    const path=wx.env.USER_DATA_PATH+'/deci-'+question.id+'.wav'
    const fs=wx.getFileSystemManager()
    await new Promise((resolve,reject)=>fs.writeFile({filePath:path,data:bytes,success:resolve,fail:()=>reject(new Error('音频保存失败'))}))
    if(this.disposed||this.audioVersion!==version){fs.unlink({filePath:path,fail(){}});return}
    this.audioPath=path;this.player=wx.createInnerAudioContext()
    this.player.onError(()=>wx.showToast({title:'发音暂不可用',icon:'none'}))
    this.player.src=path;this.player.play()
  },
  stopAudio(){
    match.stop(this)
    focus.release(this)
    this.audioVersion=(this.audioVersion||0)+1
    if(this.player){this.player.destroy();this.player=null}
    if(this.audioPath){wx.getFileSystemManager().unlink({filePath:this.audioPath,fail(){}});this.audioPath=null}
  },
  onHide(){cancelCheck(this);this.visible=false;this.sequence++;audioSettings.leave(this);this.stopAudio()},onUnload(){cancelCheck(this);this.visible=false;audioSettings.leave(this);this.stopAudio()}
},["choose", "spell", "pick", "hint", "prediction", "selfRate", "checkOrder", "listen", "bookmark", "abandon", "settle", "discover"])
