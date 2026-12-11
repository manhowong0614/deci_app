const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/comic-dialogue/comic-dialogue')

async function page(){
  const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
  await p.onLoad()
  assert.equal(p.data.error,'')
  return p
}
function choose(p,label){
  return p.choose(tap({choice:p.data.options.find(o=>o.label===label).id}))
}
test('漫画配台词：读整句、错句不触发、看句意、接话、断线重试与完结漫画册',async()=>{
  let p=await page()
  try{
    assert.equal(p.data.run.game,'comic-dialogue')
    assert.equal(p.data.run.total,4)
    assert.equal(p.data.panels[0].scene,'gate')
    assert(!p.data.options.some(o=>o.zh))
    const id=p.data.run.id
    const wrong=p.data.options.find(o=>o.label!=='What’s your name?')
    await choose(p,wrong.label)
    assert.equal(p.data.run.done,0)
    assert.match(p.data.notice,/不一样/)
    assert.equal(p.data.reader,'')
    await p.explain()
    assert(p.data.options.every(o=>o.zh))
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert(p.data.options.every(o=>o.zh))
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(body?.action==='caption'){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: answer saved but result lost')}
      }
      return run
    }
    try{
      await choose(p,'What’s your name?')
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.panels[0].response,'My name is Mia.')
    const frame=p.data.panels[0].frame
    p.replay();assert.notEqual(p.data.panels[0].frame,frame)
    p.next()
    assert(!p.data.options.some(o=>o.zh))
    for(const [label,scene] of [['He’s from Canada.','map'],['Good afternoon, Mr Li.','hall'],['Hello, my friend!','books']]){
      await choose(p,label)
      assert.equal(p.data.panels[0].scene,scene)
      assert(p.data.panels[0].response)
      p.next()
    }
    assert(p.data.run.complete)
    assert.equal(p.data.run.album.length,4)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    p.openPanel(tap({scene:'hall'}))
    assert.equal(p.data.panels[0].response,'Good afternoon!')
    assert.equal(p.data.reader,'album')
    p.next();assert.equal(p.data.panels.length,0)
    await p.restart()
    assert.equal(p.data.run.done,0)
    assert.notEqual(p.data.run.id,id)
  }finally{p.onUnload()}
})
