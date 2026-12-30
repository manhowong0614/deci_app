const {test}=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const study=require('../app/pages/course-content/study')
function practice(t){
  const before=global.wx
  const store=new Map()
  global.wx={getStorageSync:k=>store.get(k),setStorageSync:(k,v)=>store.set(k,v)}
  t.after(()=>{global.wx=before})
  let learner='student-one'
  t.mock.method(api,'learner',()=>learner)
  t.mock.method(api,'base',()=>'server')
  const page={...study.methods,data:{},setData(patch){Object.assign(this.data,patch)}}
  const open=(revision='a')=>{
    const view={book:{id:'volume'},revision,cards:[{word_id:1,en:'watch'},{word_id:2,en:'park'}]}
    page.setData({view,...study.open(page,view)})
  }
  const submit=word=>{page.checkStudy({detail:{value:word}});page.nextStudy()}
  open()
  return {page,store,submit,open,login:id=>{learner=id}}
}

test('misses are repeated, resumable, and can be practised separately',t=>{
  const {page,submit,open,store}=practice(t)
  page.revealStudy()
  page.nextStudy()
  page.nextStudy()
  open()
  assert.equal(page.data.card.word_id,2)
  submit('Park')
  submit('watch')
  open()
  assert.equal(page.data.remaining,0)
  assert.equal(page.data.missed,1)
  page.retryMissed()
  assert.equal(page.data.remaining,1)
  assert.equal(page.data.card.word_id,1)
  submit('watch')
  page.restartStudy()
  assert.equal(page.data.remaining,2)
  assert.equal(page.data.missed,0)
  assert.doesNotMatch(JSON.stringify([...store.values()]),/park|watch/)
})

test('changed evidence clears progress and checked answers even when IDs match',t=>{
  const {page,submit,open}=practice(t)
  page.revealStudy()
  open()
  assert.equal(page.data.checked,true)
  open('b')
  assert.equal(page.data.checked,false)
  submit('watch')
  submit('park')
  open('c')
  assert.equal(page.data.remaining,2)
})

test('unknown IDs, stale sessions and failed refreshes cannot finish or overwrite a deck',t=>{
  const {page,submit,open,store,login}=practice(t)
  submit('watch')
  const saved=store.get(page.deck.key)
  saved.queue=[999]
  open()
  assert.equal(page.data.remaining,2)
  saved.queue=[]
  open()
  assert.equal(page.data.remaining,2)
  page.setData({refreshError:'withdrawn'})
  submit('watch')
  assert.equal(page.data.remaining,2)
  page.setData({refreshError:''})
  page.revealStudy()
  login('student-two')
  page.nextStudy()
  open()
  assert.equal(page.data.remaining,2)
  assert.equal(page.data.checked,false)
  login('pending')
  open()
  submit('watch')
  assert.equal(store.size,1)
})
