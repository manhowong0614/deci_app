const {test}=require('node:test')
const assert=require('node:assert/strict')
const {api}=require('./mini-pages.cjs')

test('lesson warmup shares its in-flight lookup, expires, and retries errors without opening a round',async()=>{
 const old={base:api.base,coursePreview:api.coursePreview},now=Date.now
 const cache=require('../app/lib/practice-catalog')
 const found={lessons:[{lesson_no:1}]},requests=[]
 let tick=100000,base='http://one',unblock
 api.base=()=>base;Date.now=()=>tick
 const slow=new Promise(resolve=>{unblock=resolve})
 api.coursePreview=(...args)=>{requests.push(args);return slow}
 try{
  const warming=cache.warm(),same=cache.lessons()
  assert.equal(same,cache.lessons())
  await Promise.resolve()
  assert.deepEqual(requests,[['GET','/lessons']])
  unblock(found)
  assert.equal(await warming,found)
  assert.equal(await same,found)
  assert.equal(await cache.lessons(),found)
  assert.equal(requests.length,1)
  tick+=60001
  api.coursePreview=async(...args)=>{requests.push(args);throw Error('offline')}
  assert.equal(await cache.warm(),null)
  api.coursePreview=async(...args)=>{requests.push(args);return found}
  assert.equal(await cache.lessons(),found)
  base='http://two'
  assert.equal(await cache.lessons(),found)
  assert.deepEqual(requests,Array.from({length:4},()=>['GET','/lessons']))
 }finally{Object.assign(api,old);Date.now=now}
})
