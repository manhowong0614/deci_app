// Cursors are local to a learner, textbook and selected range. Word IDs survive reordering.
const api=require('../lib/api')
function key(book){
  const user=api.learner()
  return user==='pending'?null:'deci.phonics.study.'+api.base()+'.'+(user||'guest')+'.'+book.id
}
function read(k){
  try{return k?wx.getStorageSync(k):null}catch{return null}
}
function save(k,data){
  if(!k)return
  try{wx.setStorageSync(k,data)}catch{wx.showToast?.({title:'本机空间不足，暂时无法保存位置',icon:'none'})}
}
function range(scope){
  const base=key(scope.book)
  return base&&[base,scope.unit.no??'all',scope.rule.key||'all'].join('.')
}
function filters(book){
  const saved=read(key(book))
  return [Math.max(0,book.units.findIndex(u=>u.no===saved?.unit)),
    Math.max(0,book.rules.findIndex(r=>r.key===saved?.rule))]
}
function remember(scope){
  save(key(scope.book),{unit:scope.unit.no,rule:scope.rule.key})
}
function resume(scope,fallback=0){
  const k=range(scope)
  const saved=scope.cursor?.key===k?scope.cursor.id:read(k)
  return scope.items.find(w=>w.id===saved)?.index??fallback
}
function visit(scope,item){
  if(!scope||!item)return
  const k=range(scope)
  scope.cursor={key:k,id:item.id}
  save(k,item.id)
}
function practiceKey(scope,mode){
  if(!scope)return null
  const prefix=range(scope)
  return prefix&&prefix+'.'+mode
}
function attempt(scope,mode){
  if(!scope)return null
  const k=practiceKey(scope,mode)
  const saved=scope.attempts?.[mode]?.key===k?scope.attempts[mode].value:read(k)
  if(!saved||typeof saved.answers!=='string'||!/^[01]*$/.test(saved.answers))return null
  const n=saved.answers.length
  // Ignore stale results if the textbook has changed since this attempt.
  if(n>=scope.items.length||!Array.isArray(saved.ids)||saved.ids.length!==n+1||
    saved.ids.some((id,i)=>scope.items[i]?.id!==id))return null
  return saved
}
function checkpoint(scope,mode,answers,missed=false){
  if(!scope)return
  const k=practiceKey(scope,mode)
  const value=(!answers.length&&!missed)||answers.length===scope.items.length?null:
    {answers,missed,ids:scope.items.slice(0,answers.length+1).map(w=>w.id)}
  if(!scope.attempts)scope.attempts={}
  scope.attempts[mode]={key:k,value}
  save(k,value)
}
module.exports={filters,remember,resume,visit,attempt,checkpoint}
