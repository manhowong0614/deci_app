const api=require('../lib/api')
const {entries,courses}=require('./catalog')
const textbook=require('./textbook')
const progressKey=require('../lib/phonics-progress-key')
const records=new Map()
const path='/me/phonics'
const valid=(w,book)=>book?book.ids.has(w):typeof w==='string'&&Object.prototype.hasOwnProperty.call(entries,w)
function record(id,book){
  const key=progressKey(id,book?.id)
  if(!records.has(key)){
    let saved
    try{saved=wx.getStorageSync(key)}catch{}
    records.set(key,{key,id,path:book?path+'/'+encodeURIComponent(book.id):path,
      words:new Set(Array.isArray(saved)?saved.filter(w=>valid(w,book)):[]),remote:null,localError:false})
  }
  const r=records.get(key)
  if(book&&r.book?.ids!==book.ids){
    r.book={id:book.id,ids:book.ids}
    r.words=new Set([...r.words].filter(w=>valid(w,book)))
    r.remote=null
  }
  return r
}
function save(r){
  try{wx.setStorageSync(r.key,[...r.words]);r.localError=false}
  catch{r.localError=true}
}
function addWords(r,words){
  const before=r.words.size
  for(const word of words)if(valid(word,r.book))r.words.add(word)
  if(before!==r.words.size||r.localError)save(r)
}
function dirty(r){return !r.remote||[...r.words].some(w=>!r.remote.has(w))}
function snapshot(r,scope){
  const rows=scope?textbook.rows(scope,r.words):courses.map(course=>{
    const count=course.words.filter(w=>r.words.has(w)).length
    return {...course,count,examples:course.words.join(' · '),status:count===course.words.length?'已练完':count?count+' / '+course.words.length:'未开始'}
  })
  const extra=r.id&&[...record(null,r.book).words].some(w=>!r.words.has(w))
  const pending=!r.id&&api.learner()==='pending'
  const note=r.localError?'本机存储空间不足':pending?'本机记录 · 点此重试同步':!r.id?'进度保存在本机':r.syncing?'正在同步…':
    dirty(r)?'暂存本机，点击重试':extra?'合并本机访客记录':'进度已同步'
  const seen=scope?scope.items.filter(w=>r.words.has(w.id)).length:r.words.size
  const total=scope?scope.items.length:Object.keys(entries).length
  return {rows,seen,total,count:rows.filter(x=>x.count).length,percent:Math.round(seen*100/total),
    note,merge:!!extra,guest:!r.id&&!pending,unsynced:!!r.id&&dirty(r)}
}
function notify(page){
  if(page.visible&&page.progressRecord&&page.showProgress)page.showProgress(snapshot(page.progressRecord,page.scope))
}
async function reconcile(r){
  if(r.syncing)return r.syncing
  if(!r.id||api.learner()!==r.id||Date.now()<r.retryAfter)return
  const work=async()=>{
    while(dirty(r)){
      const sent=r.remote?[...r.words]:null
      const state=sent?await api.put(r.path,{learner_id:r.id,words:sent}):await api.get(r.path)
      if(state.learner_id!==r.id||api.learner()!==r.id||!Array.isArray(state.words))return
      r.remote=new Set(state.words.filter(w=>valid(w,r.book)))
      r.retryAfter=0
      addWords(r,r.remote)
      // A successful union contains everything submitted. Do not loop on a bad response.
      if(sent&&sent.some(word=>!r.remote.has(word)))break
    }
  }
  // Avoid a request for every tap while offline. Manual retry bypasses the delay.
  r.syncing=work().catch(()=>{r.retryAfter=Date.now()+30000}).finally(()=>{r.syncing=null})
  return r.syncing
}
async function attach(page,{refresh=false,merge=false,retry=false}={}){
  const version=page.progressVersion=(page.progressVersion||0)+1
  const book=page.scope?.book
  let id=api.learner()
  if(id==='pending'){
    page.progressRecord=null
    const queued=page.pendingWords=new Set()
    if(page.visible&&page.showProgress){
      page.showProgress({...snapshot({words:new Set(),id:null},page.scope),note:'正在读取学习记录…'})
    }
    try{
      const me=await api.get('/me')
      id=me.learner_id===api.learner()?me.learner_id:null
    }catch{id=null}
    // A word can finish playing before identity resolves, even if the page then closes.
    if(queued.size)addWords(record(id,book),queued)
    if(version!==page.progressVersion)return
    page.pendingWords=null
  }
  const r=page.progressRecord=record(id,book)
  if(retry||merge)r.retryAfter=0
  if(r.localError)save(r)
  if(merge&&id){
    const guest=record(null,book)
    addWords(r,guest.words)
    if(!r.localError){guest.words.clear();save(guest)}
  }
  if(r.id&&(refresh||dirty(r)||r.syncing)){
    if(refresh&&!r.syncing)r.remote=null
    const done=reconcile(r)
    notify(page)
    await done
  }
  notify(page)
}
function mark(page,word){
  if(page.scope)word=page.scope.byWord.get(word)?.id
  if(!valid(word,page.scope?.book))return
  const r=page.progressRecord
  if(!r){(page.pendingWords||(page.pendingWords=new Set())).add(word);return}
  if(r.words.has(word))return
  addWords(r,[word])
  if(r.id)reconcile(r).then(()=>notify(page))
  notify(page)
}
module.exports={attach,mark,snapshot}
