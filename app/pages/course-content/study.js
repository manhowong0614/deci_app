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
  const cards=new Map(view.cards.map(c=>[c.word_id,c]))
  const ids=[...cards.keys()]
  let saved
  try{if(key)saved=wx.getStorageSync(key)}catch{}
  const same=saved&&Array.isArray(saved.ids)&&ids.length===saved.ids.length&&ids.every((id,i)=>saved.ids[i]===id)
  const valid=values=>[...new Set(values.filter(id=>cards.has(id)))]
  const queue=same&&Array.isArray(saved.queue)?valid(saved.queue):ids.slice()
  const missed=new Set(same&&Array.isArray(saved.missed)?valid(saved.missed):[])
  page.deck={key,cards,ids,queue,missed}
  const state=progress(page.deck)
  return page.data.card?.word_id===state.card?.word_id&&page.studyOwner===key?
    {...state,attempt:page.data.attempt,checked:page.data.checked,correct:page.data.correct,studyHint:page.data.studyHint}:state
}
function save(page){
  const {key,queue,missed,ids}=page.deck
  try{
    if(key&&key===storageKey(page.data.view.book.id))wx.setStorageSync(key,{ids,queue:queue.slice(),missed:[...missed]})
  }catch{wx.showToast?.({title:'本机未能保存进度',icon:'none'})}
  page.setData(progress(page.deck))
}
const methods={
  studyInput(e){
    if(!this.data.checked)this.setData({attempt:e.detail.value,studyHint:''})
  },
  checkStudy(e){
    const {card,attempt,checked,refreshing}=this.data
    if(!card||checked||refreshing)return
    const typed=(e?.detail?.value??attempt).trim()
    if(!typed){this.setData({studyHint:'先写下听到的英文，或点「看答案」。'});return}
    const correct=normalize(typed)===normalize(card.en)
    this.setData({attempt:typed,checked:true,correct,studyHint:correct?'拼写正确':'对照正确拼写，稍后再练一次。'})
  },
  revealStudy(){
    if(this.data.checked||this.data.refreshing)return
    this.setData({checked:true,correct:false,studyHint:'跟读一遍，稍后再试。'})
  },
  nextStudy(){
    if(!this.data.checked||this.data.refreshing)return
    const {queue,missed}=this.deck
    const id=queue.shift()
    if(!this.data.correct){missed.add(id);queue.splice(Math.min(3,queue.length),0,id)}
    save(this)
  },
  restartStudy(){
    if(this.data.remaining||this.data.refreshing)return
    this.deck.queue=this.deck.ids.slice()
    this.deck.missed.clear()
    save(this)
  },
  studyDetail(){
    const id=this.data.card?.word_id
    if(id)studentNav.open(this,'/pages/dictionary/dictionary?id='+id)
  }
}
module.exports={open,methods}
