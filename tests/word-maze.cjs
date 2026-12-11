const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/word-maze/word-maze')
function factory(){
  return {...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
}
async function page(){
  const p=factory()
  await p.onLoad()
  assert.equal(p.data.error,'')
  assert.equal(p.data.run.game,'word-maze')
  return p
}
const move=(p,road)=>p.move(tap({road:road.id}))

test('词义迷宫：错路不走、路牌受相邻格约束、断线不重复走、续局、宝箱和重开',async()=>{
  let p=await page()
  try{
    const id=p.data.run.id
    assert.equal(p.data.run.total,5)
    assert.equal(p.data.playerTop,0)
    assert.match(p.data.run.fork.clue,/你好/)
    assert.deepEqual(p.data.run.fork.roads.map(r=>r.col),[0,2])
    const correct=p.data.run.fork.roads.find(r=>/hello/i.test(r.label))
    const wrong=p.data.run.fork.roads.find(r=>r.id!==correct.id)
    await move(p,wrong)
    assert.equal(p.data.run.misses,1)
    assert.equal(p.data.playerTop,0)
    assert.match(p.data.notice,/原地/)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert(p.data.rows[1].cells.some(c=>c.missed&&c.roadId===wrong.id))
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(method==='POST'&&path.endsWith('/actions')){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: move committed, response lost')}
      }
      return run
    }
    try{
      await move(p,correct)
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.run.path[1],correct.col)
    assert(p.data.playerTop>0)
    assert(p.data.rows[1].cells[correct.col].tile==='visited')
    assert.notEqual(p.data.playerLeft,'50%')
    p.onUnload();p=await page()
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.run.id,id)
    while(p.data.run.fork){
      const from=p.data.run.path.at(-1)
      assert(p.data.run.fork.roads.every(r=>Math.abs(r.col-from)<=1))
      await p.hint()
      await move(p,p.data.run.fork.roads.find(r=>r.id===p.data.run.fork.hint))
    }
    assert.equal(p.data.run.done,5)
    assert.equal(p.data.run.visited.length,5)
    assert.equal(p.data.playerLeft,'50%')
    p.openChest();assert(p.data.chestOpen)
    await p.restart()
    assert.notEqual(p.data.run.id,id)
    assert.equal(p.data.run.done,0)
    assert.equal(p.data.chestOpen,false)
  }finally{p.onUnload()}
})

test('启动失败时给出可重试界面',async()=>{
  const p=factory(),original=api.coursePreview
  api.coursePreview=async()=>{throw new Error('无法连接学习服务')}
  try{
    await p.onLoad()
    assert.equal(p.data.loading,false)
    assert.match(p.data.error,/无法连接/)
  }finally{api.coursePreview=original}
  try{
    await p.retry()
    assert(p.data.run.fork)
    assert.equal(p.data.error,'')
  }finally{p.onUnload()}
})
