// Independent practice. Only public dictionary IDs are saved, scoped to this
// learner and volume. Reconcile them with the live, reviewed card list on open.
const api=require('../../lib/api')
const studentNav=require('../../lib/student-nav')
const normalize=value=>value.trim().replace(/’/g,"'").replace(/\s+/g,' ').toLowerCase()
const clear={attempt:'',checked:false,correct:false,studyHint:''}
function storageKey(id){
  const owner=api.learner()
  if(owner==='pending')return ''
  return 'deci:study:'+api.base()+':'+(owner||'guest')+':'+id
}
function progress(deck){
  const remaining=deck.queue.length
  return {...clear,card:deck.cards.get(deck.queue[0])||null,remaining,cardCount:deck.cards.size,
    completed:deck.cards.size-remaining,missed:deck.missed.size}
}
function open(page,view){
  const key=storageKey(view.book.id)
  const previous=page.deck
  const revision=view.revision
  const cards=new Map(view.cards.map(c=>[c.word_id,c]))
  const ids=[...cards.keys()]
  let saved
  try{if(key)saved=wx.getStorageSync(key)}catch{}
  // A withdrawn recording or corrected definition can keep the same word ID.
  const valid=values=>Array.isArray(values)&&new Set(values).size===values.length&&values.every(id=>cards.has(id))
  const same=revision&&saved?.revision===revision&&valid(saved.queue)&&valid(saved.missed)
    &&saved.completed===ids.length-saved.queue.length
  const queue=same?saved.queue.slice():ids.slice()
  const missed=new Set(same?saved.missed:[])
  page.deck={key,cards,ids,queue,missed,revision}
  const state=progress(page.deck)
  return key&&revision&&previous?.key===key&&previous.revision===revision&&state.card&&page.data.card?.word_id===state.card.word_id?
    {...state,attempt:page.data.attempt,checked:page.data.checked,correct:page.data.correct,studyHint:page.data.studyHint}:state
}
function save(page){
  const {key,queue,missed,ids,revision}=page.deck
  try{
    if(key&&revision&&key===storageKey(page.data.view.book.id)){
      wx.setStorageSync(key,{revision,queue:queue.slice(),missed:[...missed],completed:ids.length-queue.length})
    }
  }catch{wx.showToast?.({title:'本机未能保存进度',icon:'none'})}
  page.setData(progress(page.deck))
}
function active(page){
  return page.deck&&!page.data.refreshing&&!page.data.refreshError&&page.deck.key===storageKey(page.data.view.book.id)
}
const methods={
  studyInput(e){
    if(active(this)&&!this.data.checked)this.setData({attempt:e.detail.value,studyHint:''})
  },
  checkStudy(e){
    const {card,attempt,checked}=this.data
    if(!card||checked||!active(this))return
    const typed=(e?.detail?.value??attempt).trim()
    if(!typed){this.setData({studyHint:'先写下听到的英文，或点「看答案」。'});return}
    const correct=normalize(typed)===normalize(card.en)
    this.setData({attempt:typed,checked:true,correct,studyHint:correct?'拼写正确':'对照正确拼写，稍后再练一次。'})
  },
  revealStudy(){
    if(!active(this)||!this.data.card||this.data.checked)return
    this.setData({checked:true,correct:false,studyHint:'跟读一遍，稍后再试。'})
  },
  nextStudy(){
    if(!active(this)||!this.data.card||!this.data.checked)return
    const {queue,missed}=this.deck
    const id=queue.shift()
    if(!this.data.correct){missed.add(id);queue.splice(Math.min(3,queue.length),0,id)}
    save(this)
  },
  restartStudy(){
    if(!active(this)||this.data.remaining)return
    this.deck.queue=this.deck.ids.slice()
    this.deck.missed.clear()
    save(this)
  },
  retryMissed(){
    if(!active(this)||this.data.remaining||!this.deck.missed.size)return
    this.deck.queue=[...this.deck.missed]
    save(this)
  },
  studyDetail(){
    const id=this.data.card?.word_id
    if(id&&active(this))studentNav.open(this,'/pages/dictionary/dictionary?id='+encodeURIComponent(id))
  }
}
module.exports={open,methods}
