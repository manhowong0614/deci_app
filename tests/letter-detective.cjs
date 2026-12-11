const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/letter-detective/letter-detective')

function factory(){
  return {...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
}
async function page(){
  const p=factory()
  await p.onLoad()
  assert.equal(p.data.error,'')
  assert.equal(p.data.run.game,'letter-detective')
  return p
}
const inspect=(p,index)=>p.inspect(tap({index}))
const replace=(p,letter)=>p.replace(tap({choice:p.data.choices.find(c=>c.letter===letter).id}))

test('字母侦探：圈错字、换字、退出恢复到修复步骤、重复回执和前后对照',async()=>{
  let p=await page()
  try{
    const id=p.data.run.id
    assert.equal(p.data.run.total,5)
    assert.equal(p.data.run.item.clue,'名字')
    assert.deepEqual(p.data.tiles.map(tile=>tile.letter),['n','e','m','e'])
    await inspect(p,0)
    assert.match(p.data.notice,/这格是对的/)
    await p.hint()
    assert.equal(p.data.tiles.find(tile=>tile.hint).index,1)
    await inspect(p,1)
    assert.equal(p.data.run.item.marked,1)
    await replace(p,'o')
    assert.equal(p.data.run.done,0)
    assert.match(p.data.notice,/还圈着/)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.run.item.marked,1)
    assert.equal(p.data.choices.length,3)
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(body?.action==='repair'){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: case committed, response lost')}
      }
      return run
    }
    try{
      await replace(p,'a')
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.repaired.broken,'neme')
    assert.equal(p.data.repaired.word,'name')
    p.next()
    for(const [idx,word] of [[0,'what'],[3,'from'],[4,'morning'],[2,'friend']]){
      await inspect(p,idx);await replace(p,word[idx])
      assert.equal(p.data.repaired.word,word)
      p.next()
    }
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.casebook.length,5)
    await p.restart()
    assert.equal(p.data.run.done,0)
    assert.notEqual(p.data.run.id,id)
  }finally{p.onUnload()}
})

test('服务不可用时退出加载状态并支持重新打开',async()=>{
  const p=factory(),original=api.coursePreview
  api.coursePreview=async()=>{throw new Error('无法连接学习服务')}
  try{
    await p.onLoad()
    assert.equal(p.data.loading,false)
    assert.match(p.data.error,/无法连接/)
  }finally{api.coursePreview=original}
  try{
    await p.retry()
    assert.equal(p.data.error,'')
    assert(p.data.run.item)
  }finally{p.onUnload()}
})
