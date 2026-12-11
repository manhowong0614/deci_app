const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/sentence-camera/sentence-camera')
function factory(){
  return {...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
}
async function page(){
  const p=factory()
  await p.onLoad()
  assert.equal(p.data.error,'')
  assert.equal(p.data.run.game,'sentence-camera')
  return p
}
const place=(p,word)=>p.place(tap({tile:p.data.options.find(o=>o.label===word).id}))

test('魔法相机：错词保留进度、退出续拼、提示下一块、自动拍摄、回放并保存相册',async()=>{
  let p=await page()
  try{
    const id=p.data.run.id
    assert.equal(p.data.run.item.clue,'你叫什么名字？')
    assert.equal(p.data.options.length,3)
    await place(p,'What’s')
    await place(p,'name?')
    assert.equal(p.data.mode,'compose')
    assert.deepEqual(p.data.slots.map(s=>s.label),['What’s','',''])
    assert.match(p.data.notice,/再选一次/)
    await p.hint()
    assert.equal(p.data.options.find(o=>o.hinted).label,'your')
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.slots[0].label,'What’s')
    assert.equal(p.data.options.find(o=>o.hinted).label,'your')
    await place(p,'your')
    assert(!p.data.options.some(o=>o.hinted))
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(method==='POST'&&path.endsWith('/actions')){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: shutter response lost')}
      }
      return run
    }
    try{
      await place(p,'name?')
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.album.length,1)
    assert.equal(p.data.mode,'capture')
    assert.equal(p.data.frames[0].id,'name')
    const frame=p.data.frames[0].frame
    p.replay()
    assert.notEqual(p.data.frames[0].frame,frame)
    p.next()
    assert.equal(p.data.options.length,4)
    p.openAlbum()
    p.openPhoto(tap({photo:'name'}))
    assert.equal(p.data.mode,'review')
    p.openAlbum();p.next()
    for(const [id,words] of [
      ['canada',['He’s','from','Canada.']],['afternoon',['Good','afternoon,','Mr','Li.']],['friend',['Hello,','my','friend!']],
    ]){
      for(const word of words)await place(p,word)
      assert.equal(p.data.mode,'capture')
      assert.equal(p.data.frames[0].id,id)
      p.next()
    }
    assert.equal(p.data.mode,'album')
    assert.equal(p.data.album.length,4)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.deepEqual(p.data.album.map(photo=>photo.id),['name','canada','afternoon','friend'])
    await p.restart()
    assert.notEqual(p.data.run.id,id)
    assert.equal(p.data.run.done,0)
  }finally{p.onUnload()}
})

test('开局连接失败显示重试状态',async()=>{
  const p=factory(), original=api.coursePreview
  api.coursePreview=async()=>{throw new Error('无法连接学习服务')}
  try{
    await p.onLoad()
    assert.equal(p.data.loading,false)
    assert.match(p.data.error,/无法连接学习服务/)
  }finally{api.coursePreview=original;p.onUnload()}
})
