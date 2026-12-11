const assert=require('node:assert/strict')
const test=require('node:test')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/word-sorting/word-sorting')

async function page(){
  const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
  await p.onLoad()
  assert.equal(p.data.error,'')
  return p
}

test('单词分类屋从全册题池开局，错词留桌，断线重试不重复计入，收齐后能查看和重玩',async()=>{
  let p=await page()
  const category=new Map(Object.entries({animals:'cat duck bird panda tiger horse',
    colours:'red yellow blue green pink purple',numbers:'two three four five six seven eight'})
    .flatMap(([shelf,words])=>words.split(' ').map(word=>[word,shelf])))
  try{
    assert.equal(p.data.run.game,'word-sorting')
    assert.equal(p.data.run.total,9)
    assert.equal(p.data.run.cards.length,9)
    assert(p.data.run.cards.every(w=>!w.zh&&!w.category))
    const id=p.data.run.id
    const cat=p.data.run.cards.find(w=>w.label.toLowerCase()==='cat')
    assert(cat)
    await p.file(tap({shelf:'animals'}))
    assert.match(p.data.notice,/先点/)
    p.pick(tap({card:cat.id}))
    await p.file(tap({shelf:'numbers'}))
    assert.equal(p.data.run.done,0)
    assert.equal(p.data.run.cards.length,9)
    assert.equal(p.data.selected,cat.id)
    assert.match(p.data.notice,/猫/)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.selected,cat.id)

    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(path.endsWith('/actions')){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: placement saved but result lost')}
      }
      return run
    }
    try{
      await p.file(tap({shelf:'animals'}))
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.run.shelves.find(s=>s.id==='animals').items.length,1)
    for(const card of p.data.run.cards.slice()){
      const shelf=category.get(card.label.toLowerCase())
      assert(shelf,card.label)
      p.pick(tap({card:card.id}))
      await p.file(tap({shelf}))
    }
    assert(p.data.run.complete)
    assert.equal(p.data.run.done,9)
    assert.equal(p.data.run.cards.length,0)
    assert(p.data.run.shelves.every(s=>s.items.length===3&&s.items.every(w=>w.zh)))
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert(p.data.run.complete)
    await p.restart()
    assert.equal(p.data.run.done,0)
    assert.notEqual(p.data.run.id,id)
  }finally{p.onUnload()}
})

test('分类屋加载失败会退出加载态，服务恢复后可继续原局',async()=>{
  const p=await page()
  try{
    const id=p.data.run.id
    const original=api.coursePreview
    try{
      api.coursePreview=async()=>{throw new Error('没有连上服务')}
      await p.retry()
      assert.equal(p.data.loading,false)
      assert.equal(p.data.error,'没有连上服务')
    }finally{api.coursePreview=original}
    await p.retry()
    assert.equal(p.data.error,'')
    assert.equal(p.data.run.id,id)
  }finally{p.onUnload()}
})
