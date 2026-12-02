const focus = require('../../lib/audio-focus')
const match = require('../../lib/match-feedback')
const {register,api,confirm}=require('../../lib/screen')
const {games,ability,url,path,sessionPath,start}=require('../../lib/training')
const names=Object.fromEntries(games.map(g=>[g.id,g]))
const nextNames={continue:'继续练本单元',choose_game:'换个玩法',review:'继续今日复测',next_unit:'进入下一单元',unit:'返回本单元',map:'回教材地图'}
const reasons={already_claimed:'这些项目的今日奖励已领取',no_independent:'本局没有独立作答',daily_cap:'今日普通奖励达到上限',awarded:'本局奖励已入账'}
function solution(item,board){
  if(!item?.solution)return ''
  const f=item.face,s=item.solution
  const lookup=(opts,id)=>opts?.find(o=>o.id===id)?.label||''
  if(board)return lookup(board.choices,s)
  if(item.game==='G07')return [lookup(f.meanings,s[0]),lookup(f.evidence,s[1])].join(' · ')
  if(item.game==='G08')return s[0].map(id=>lookup(f.chunks,id)).join(' ')
  if(Array.isArray(s))return s.join(' / ')
  return lookup(f.choices,s)
}
function display(round,selectedId,words,recordings){
  const items=round.items, board=round.boards?.find(b=>items.some(i=>i.status!=='resolved' && b.targets.includes(i.word_id)))
  const targets=board?board.targets.map(id=>items.find(i=>i.word_id===id)):[]
  const locked=targets.find(i=>['retry','reveal'].includes(i.status))
  const item=board?locked||targets.find(i=>i.form_id===selectedId && i.status==='open'):items.find(i=>i.status!=='resolved')
  const paired=new Map(targets.filter(i=>i.status==='resolved').map(i=>[i.solution,i.face.prompt]))
  const choices=(board?.choices||[]).filter(opt=>round.game==='G02'||!paired.has(opt.id))
    .map(opt=>({...opt,paired:paired.get(opt.id)||''}))
  const result=round.result
  const game=names[round.game]
  const blanks=Array.from(item?.face.mask||'').flatMap((c,i)=>c==='_'?[i]:[])
  return {wordAudio:item?.game==='G05'?recordings?.[item.word_id]||null:null,round,item:item||null,board:!!board,targets:targets.filter(i=>round.game==='G02'||i.status!=='resolved'),choices,locked:!!locked,game,guide:(names[item?.game]||game).guide,
    blanks,targetId:item?.form_id||null,canHint:item?.game==="G03" && round.game!=="G09" && item.status==="open" && !item.hint && (blanks.length>1 || (!item.face.mask && round.difficulty==="hard")),solution:solution(item,board),order:[],remaining:item?.face.chunks||[],text:'',choice:'',meaning:'',evidence:'',
    receipt:result||null,nextLabel:result?nextNames[result.primary_action]:'',reason:result?reasons[result.reason]:'',
    growth:result?.growth_words.map(id=>words[id]||id).join('、')||'',
    mistakes:result?.mistakes.map(m=>(words[m.word_id]||m.word_id)+' · '+ability[m.ability]).join('、')||'',
    missing:result?.missing_abilities.map(a=>ability[a]).join('、')||'',
    recommended:names[result?.recommended_game]?.name||''}
}
register({
  data:{feedback:'',answerKey:''},
  async fetchView(){
    this.setData({matchEffect:'',matchIds:[]})
    const r=await api.get(sessionPath(this.query.id))
    if(!this.words){
      const unit=await api.get(path(r.book_id,r.unit_id))
      this.recordings=Object.fromEntries(unit.words.map(w=>[w.id,w.audio_url||null]))
      this.words=Object.fromEntries(unit.words.map(w=>[w.id,w.headword]))
      this.preview=r.items.map(i=>unit.words.find(w=>w.id===i.word_id)).filter(Boolean).map(w=>({en:w.headword,zh:w.gloss_zh,audio_url:w.audio_url||null}))
    }
    if(r.state==='pending'){
      try{r.result=await api.post(sessionPath(r.id,'/settle'));r.state='settled'}
      catch(e){return {...display(r,null,this.words,this.recordings),settleError:e.message,preview:this.preview}}
    }
    const current=display(r,this.data.item?.form_id,this.words,this.recordings)
    const resumeItem=r.items.find(i=>i.status==='retry'||i.status==='reveal')
    return {...current,feedback:resumeItem?(resumeItem.status==='retry'?'首答未通过，可以再试一次。':resumeItem.feedback):'',answerKey:'',preview:this.preview}
  },
  setRound(r,id){this.setData({...display(r,id,this.words,this.recordings),matchIds:[],matchEffect:''})},
  selectTarget(e){
    const id=e.currentTarget.dataset.id
    if(this.working||this.data.locked)return
    this.setRound(this.data.round,this.data.item?.form_id===id?null:id)
  },
  async action(kind,fields={},beforeUpdate){
    const item=this.data.item
    if(!item)return
    const sequence=this.sequence
    try{
      const res=await api.post(sessionPath(this.query.id,'/actions'),{action:kind,form_id:item.form_id,...fields})
      if(sequence!==this.sequence||this.disposed)return
      if(beforeUpdate)await beforeUpdate(res.feedback.correct)
      if(sequence!==this.sequence||this.disposed)return
      this.setRound(res.round,item.form_id)
      return res
    }catch(e){
      if(e.network||['WRONG_STATE','AUDIO_NOT_PLAYED','SESSION_EXPIRED'].includes(e.code)){
        const saved=await api.get(sessionPath(this.query.id))
        if(sequence!==this.sequence||this.disposed)return
        const latest=saved.items.find(i=>i.form_id===item.form_id)
        if(latest?.status!==item.status||saved.state!=='active'||latest?.played!==item.played||latest?.hint!==item.hint){
          if(beforeUpdate && latest && latest.status!==item.status && ['retry','reveal','resolved'].includes(latest.status)){
            await beforeUpdate(latest.status==='resolved')
            if(sequence!==this.sequence||this.disposed)return
          }
          this.setRound(saved,item.form_id)
          this.setData({feedback:latest?.feedback||'已恢复服务端保存的作答进度。',answerKey:solution(latest,saved.boards.find(b=>b.targets.includes(item.word_id)))})
          if(saved.state==='pending')await this.settlePending()
          return
        }
        throw new Error(e.network?'答案尚未确认，请重试。':e.message)
      }
      throw e
    }
  },
  async submit(fields){
    const item=this.data.item
    if(!item||!['open','retry'].includes(item.status))return
    const clear=this.data.round.game==='G01'
    const animate=clear?correct=>match.show(this,correct,[item.form_id,fields.choice_id],this.recordings[item.word_id]):null
    const res=await this.action('answer',{...fields,attempt:item.status==='retry'?2:1},animate)
    if(!res)return
    if(!clear)this.stopAudio()
    const accepted=res.round.items.find(i=>i.form_id===item.form_id)
    const board=res.round.boards.find(b=>b.targets.includes(item.word_id))
    this.setData({feedback:res.feedback.correct?(accepted.feedback||'答对了！'):accepted.status==='retry'?'首答未通过，可以纠错一次，也可以查看答案。':accepted.feedback,
      answerKey:solution(accepted,board)})
    if(res.round.state==='pending')await this.settlePending()
  },
  choose(e){return this.submit({choice_id:e.currentTarget.dataset.id})},
  chooseLocal(e){const {field,id}=e.currentTarget.dataset;if(id)this.setData({[field]:id})},
  type(e){this.setData({text:e.detail.value})},
  sendText(){
    const text=this.data.text.trim(), blanks=this.data.blanks
    if(!text||Array.from(text).length>80||(blanks.length&&(!/^[a-z]+$/i.test(text)||text.length!==blanks.length))){
      wx.showToast({title:blanks.length?'请填全 '+blanks.length+' 个空位字母':'请输入 1 至 80 个字符',icon:'none'});return
    }
    return this.submit({text})
  },
  async hint(){
    const {text,blanks}=this.data
    const filled=blanks.length?blanks.slice(0,text.length):Array.from(text).flatMap((c,i)=>/[a-z]/i.test(c)?[i]:[])
    if(blanks.length&&filled.length===blanks.length)return
    const res=await this.action('hint',{filled_positions:filled})
    if(res)this.setData({text})
  },
  piece(e){
    const id=e.currentTarget.dataset.id, all=this.data.item.face.chunks
    const order=this.data.order.some(c=>c.id===id)?this.data.order.filter(c=>c.id!==id):[...this.data.order,all.find(c=>c.id===id)]
    this.setData({order,remaining:all.filter(c=>!order.some(o=>o.id===c.id))})
  },
  sendOrder(){if(!this.data.remaining.length)return this.submit({ordered_ids:this.data.order.map(c=>c.id)})},
  sendSegment(){if(this.data.choice)return this.submit({choice_id:this.data.choice})},
  sendEvidence(){if(this.data.meaning&&this.data.evidence)return this.submit({meaning_id:this.data.meaning,evidence_id:this.data.evidence})},
  async reveal(){
    const old=this.data.item
    const res=await this.action('reveal')
    if(!res)return
    const item=res.round.items.find(i=>i.form_id===old.form_id)
    this.setData({feedback:item.feedback,answerKey:solution(item,res.round.boards.find(b=>b.targets.includes(item.word_id)))})
    if(res.round.state==='pending')await this.settlePending()
  },
  listen(){
    if(this.audio){this.stopAudio();return}
    const item=this.data.item,src=item.face.audio_url
    const url=api.resource(src)
    focus.acquire(this)
    const audio=this.audio=wx.createInnerAudioContext()
    audio.onPlay(async()=>{
      if(this.audio!==audio||this.data.item?.form_id!==item.form_id)return
      this.setData({playing:true})
      if(item.played)return
      try{await this.action('played')}
      catch(e){this.stopAudio();wx.showToast({title:e.message,icon:'none'})}
    })
    audio.onError(()=>{if(this.audio!==audio)return;this.stopAudio();wx.showToast({title:'录音播放失败，请重试',icon:'none'})})
    audio.onEnded(()=>{if(this.audio===audio)this.stopAudio()})
    audio.src=url
    audio.play()
  },
  stopAudio(){match.stop(this);focus.release(this);const audio=this.audio;this.audio=null;if(audio)audio.destroy();if(!this.disposed)this.setData({playing:false})},
  finish(){return this.settlePending()},
  async settlePending(){
    try{
      const result=await api.post(sessionPath(this.query.id,'/settle'))
      this.setRound({...this.data.round,state:'settled',result})
    }catch(e){
      if(!e.network)throw e
      const saved=await api.get(sessionPath(this.query.id))
      this.setRound(saved)
      if(saved.state!=='settled')throw new Error('结算尚未确认，请重试。')
    }
  },
  async abandon(){
    if(!await confirm('放弃本局？','已确认的独立首答会保留。返回主页可以保留整局进度。','放弃本局'))return
    await api.post(sessionPath(this.query.id,'/abandon'));this.home()
  },
  home(){wx.switchTab({url:'/pages/home/home'})},
  async next(e){
    const r=this.data.round,action=e.currentTarget.dataset.action||r.result.primary_action
    if(['continue','repeat','mistakes'].includes(action)){
      const next=await start({source:action,previous_id:r.id})
      if(next)wx.redirectTo({url:url('session',{id:next.id})})
      return
    }
    const params=action==='review'?{view:'reviews'}:{book:r.book_id,unit:action==='map'?null:action==='next_unit'?r.result.next_unit:r.unit_id,
      game:['unit','choose_game'].includes(action)?r.result.recommended_game:null}
    wx.redirectTo({url:url('training',params)})
  },
  onHide(){this.sequence++;this.stopAudio()},onUnload(){this.stopAudio()}
},['choose','sendText','hint','sendSegment','sendEvidence','sendOrder','reveal','finish','abandon','next'])
