const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/action-blocks/action-blocks')

async function page(){
  const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
  await p.onLoad()
  assert.equal(p.data.error,'')
  return p
}
function choose(p,label){
  return p.choose(tap({choice:p.data.options.find(o=>o.label===label).id}))
}
test('动作积木：只补半个词组、错选不播放、断线续拼、五种动作与回放',async()=>{
  let p=await page()
  try{
    assert.equal(p.data.run.game,'action-blocks')
    assert.equal(p.data.run.total,5)
    assert.equal(p.data.run.item.clue,'坐下')
    assert.deepEqual(p.data.pucks.map(b=>b.label),['sit','?'])
    const id=p.data.run.id
    await choose(p,'up')
    assert.equal(p.data.run.done,0)
    assert.equal(p.data.stages.length,0)
    assert(p.data.options.find(o=>o.label==='up').missed)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.run.item.clue,'坐下')
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(body?.action==='snap'){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: success committed but response lost')}
      }
      return run
    }
    try{
      await choose(p,'down')
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.stages[0].scene,'sit')
    const frame=p.data.stages[0].frame
    p.replay()
    assert.notEqual(p.data.stages[0].frame,frame)
    p.next()
    for(const [label,scene] of [['the piano','piano'],['rope','rope'],['sweep','sweep'],['red and yellow','mix']]){
      if(scene==='sweep')assert.deepEqual(p.data.pucks.map(b=>b.label),['?','the floor'])
      await choose(p,label)
      assert.equal(p.data.stages[0].scene,scene)
      p.next()
    }
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.program.length,5)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.run.program.length,5)
    await p.restart()
    assert.notEqual(p.data.run.id,id)
    assert.equal(p.data.run.done,0)
  }finally{p.onUnload()}
})
