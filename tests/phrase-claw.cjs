const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/phrase-claw/phrase-claw')

function factory(){
  return {...definition,data:structuredClone(definition.data),setData(state){Object.assign(this.data,state)}}
}
async function page(){
  wx.setStorageSync('deci.ui.appearance',{motion:'quiet'})
  const p=factory()
  await p.onLoad()
  assert.equal(p.data.error,'')
  assert.equal(p.data.run.game,'phrase-claw')
  return p
}
const choose=(p,label)=>p.choose(tap({choice:p.data.item.options.find(row=>row.label===label).id}))

test('抓抓乐：三颗扭蛋、抓错重来、断线重试不重复入袋，抓满 5 个可复习和重开',async()=>{
  let p=await page()
  try{
    const id=p.data.run.id
    assert.equal(p.data.item.clue,'你的名字')
    assert.equal(p.data.item.options.length,3)
    await choose(p,'my name')
    assert.equal(p.data.result,'miss')
    assert.equal(p.data.prize.clue,'我的名字')
    assert.equal(p.data.run.done,0)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.result,'miss')
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,data)=>{
      const run=await original(method,path,data)
      if(method==='POST'&&path.endsWith('/actions')){
        if(lastKey)assert.equal(data.request_key,lastKey)
        else{lastKey=data.request_key;throw new Error('test: response lost after commit')}
      }
      return run
    }
    try{
      await choose(p,'your name')
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.item.clue,'你的名字')
    assert.equal(p.data.result,'caught')
    assert.equal(p.data.run.stash.length,1)
    p.next()
    for(const label of ['my name','from Canada','good afternoon','my friend']){
      await choose(p,label)
      assert.equal(p.data.result,'caught')
      p.next()
    }
    assert.equal(p.data.item,null)
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.stash.length,5)
    assert.equal(p.data.run.misses,1)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.run.stash.length,5)
    await p.restart()
    assert.notEqual(p.data.run.id,id)
    assert.equal(p.data.run.done,0)
  }finally{p.onUnload()}
})

test('服务暂不可用时呈现可重试状态，恢复后打开抓抓机',async()=>{
  const p=factory(), original=api.coursePreview
  api.coursePreview=async()=>{throw new Error('无法连接学习服务')}
  try{
    await p.onLoad()
    assert.equal(p.data.loading,false)
    assert.match(p.data.error,/无法连接学习服务/)
  }finally{api.coursePreview=original}
  try{
    await p.retry()
    assert.equal(p.data.error,'')
    assert(p.data.item)
  }finally{p.onUnload()}
})
