const assert=require('node:assert/strict')
const test=require('node:test')
const {createHash}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/sound-fireworks/sound-fireworks')
const sounds=[]
let failUrl=''
wx.createInnerAudioContext=()=>({
  onEnded(fn){this.ended=fn},onError(fn){this.failed=fn},destroy(){this.destroyed=true},
  async play(){
    sounds.push(this.src)
    if(this.src===failUrl){this.failed();return}
    const reply=await fetch(this.src,{headers:{Range:'bytes=0-15'}})
    const bytes=Buffer.from(await reply.arrayBuffer())
    assert([200,206].includes(reply.status))
    assert.equal(bytes.subarray(0,4).toString(),'RIFF')
    if(!this.destroyed)this.ended()
  },
})
async function waitFor(check){
  for(let i=0;i<280;i++){if(check())return;await delay(25)}
  throw new Error('等待烟花听力状态超时')
}
async function page(){
  const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
  await p.onLoad()
  assert.equal(p.data.error,'')
  assert.equal(p.data.run.game,'sound-fireworks')
  return p
}

async function loadMeanings(){
  const bank=new Map()
  const lessons=await Promise.all([1,2,3,4].map(i=>api.coursePreview('GET',`/lesson?lesson=${i}`)))
  for(const lesson of lessons)for(const word of lesson.words)for(const form of word.forms){
    const normalized=form.en.normalize('NFKC').replace(/’/g,"'").toLowerCase().trim().replace(/\s+/g,' ')
    const key=createHash('sha256').update(normalized).digest('hex').slice(0,18)
    if(form.audio_url)bank.set(form.audio_url,word.zh)
    bank.set('/deci/v1/course-preview/media/practice-voice-'+key, word.zh)
  }
  return bank
}

test('声音烟花：真实音频、播放失败不开锁、顺序、重听、半组续玩和回执重放',async()=>{
  const bank=await loadMeanings()
  let p=await page()
  try{
    assert.equal(p.data.run.total,4)
    assert.equal(p.data.run.item.audio_origin,'synthetic_demo')
    const choose=label=>{
      const choice=p.data.choices.find(o=>o.label===label)
      assert(choice,`缺少选项 ${label}`)
      return p.choose(tap({choice:choice.id}))
    }
    const decoded=urls=>urls.map(url=>{assert(bank.has(url),url);return bank.get(url)})
    const urls=p.data.run.item.audio_urls
    const labels=decoded(urls)
    const id=p.data.run.id
    assert.notEqual(urls[0],urls[1])
    await choose(labels[0])
    assert.equal(p.data.run.heard,false)
    failUrl=api.resource(urls[1])
    p.listen()
    await waitFor(()=>!p.data.playing&&!p.data.busy&&p.data.notice.includes('没有播完'))
    assert.equal(p.data.run.heard,false)
    failUrl=''
    p.listen()
    await waitFor(()=>p.data.run.heard&&!p.data.busy)
    assert.deepEqual(sounds.slice(-2),urls.map(api.resource))
    await choose(labels[1])
    assert.equal(p.data.run.misses,1)
    assert.equal(p.data.step,1)
    await choose(labels[0])
    assert.equal(p.data.step,2)
    p.listen();await waitFor(()=>!p.data.playing&&!p.data.busy)
    assert.equal(p.data.step,2)
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,id)
    assert.equal(p.data.step,2)
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(body?.action==='ignite'){
        if(lastKey)assert.equal(body.request_key,lastKey)
        else{lastKey=body.request_key;throw new Error('test: result committed, response lost')}
      }
      return run
    }
    try{
      await choose(labels[1])
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.deepEqual(p.data.show.map(word=>word.zh),labels)
    const lastBurst=p.data.channels[0].id
    p.replayBurst()
    assert.notEqual(p.data.channels[0].id,lastBurst)
    p.next()
    while(!p.data.run.complete){
      const pair=decoded(p.data.run.item.audio_urls)
      p.listen();await waitFor(()=>p.data.run.heard&&!p.data.busy)
      await choose(pair[0]);await choose(pair[1])
      assert.deepEqual(p.data.show.map(word=>word.zh),pair)
      p.next()
    }
    assert.equal(p.data.history.length,4)
    assert.equal(p.data.run.misses,1)
    await p.restart()
    assert.equal(p.data.run.done,0)
    assert.notEqual(p.data.run.id,id)
  }finally{failUrl='';p.onUnload()}
})
