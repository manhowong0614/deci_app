const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api}=require('./mini-pages.cjs')
let definition,serial=0,allowPrivacy=false
global.Page=config=>{definition=config}
require('../app/gameplay/conversation-relay/conversation-relay')
const deleted=[],sent=[]
const request=wx.request
wx.request=options=>{sent.push(options);return request(options)}
wx.requirePrivacyAuthorize=({success,fail})=>allowPrivacy?success():fail()
wx.authorize=({scope,success})=>{assert.equal(scope,'scope.record');success()}
wx.openSetting=()=>{}
wx.getFileSystemManager=()=>({unlink({filePath}){deleted.push(filePath)}})
const mic={
  onStart(cb){this.started=cb},onStop(cb){this.finished=cb},onError(cb){this.failed=cb},onInterruptionBegin(cb){this.interrupted=cb},
  start(options){assert.equal(options.format,'mp3');this.started()},
  stop(){this.finished({tempFilePath:`temp://relay-${++serial}.mp3`,duration:1480+serial})},
}
wx.getRecorderManager=()=>mic
wx.createInnerAudioContext=()=>({
  onEnded(cb){this.ended=cb},onError(cb){this.failed=cb},destroy(){this.closed=true},
  async play(){
    if(!this.src.startsWith('temp://')){
      const response=await fetch(this.src,{headers:{Range:'bytes=0-15'}})
      assert([200,206].includes(response.status))
      assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,4).toString(),'RIFF')
    }
    if(!this.closed)this.ended()
  },
})
async function waitFor(check){
  for(let i=0;i<270;i++){if(check())return;await delay(25)}
  throw new Error('等待接力状态超时')
}
async function page(){
  const p={...definition,data:structuredClone(definition.data),setData(state){Object.assign(this.data,state)}}
  await p.onLoad()
  assert.equal(p.data.error,'')
  return p
}

test('对话接力：听开场再录音，授权拒绝、回听、断线重试交棒都不上传音频',async()=>{
  let p=await page()
  try{
    assert.equal(p.data.run.game,'conversation-relay')
    assert.equal(p.data.run.total,3)
    assert.equal(p.data.run.item.opener,'What’s your name?')
    assert.match(p.data.run.item.tip,/不用报真名/)
    const runId=p.data.run.id
    await p.record()
    assert.equal(p.data.recording,false)
    p.hear();await waitFor(()=>p.data.run.heard&&!p.data.busy)
    await p.record()
    assert.equal(p.data.micHelp,true)
    assert.equal(p.data.hasClip,false)
    allowPrivacy=true
    await p.record()
    assert.equal(p.data.recording,true)
    p.onHide()
    assert.equal(p.data.hasClip,false)
    assert(deleted.includes('temp://relay-1.mp3'))
    p.onUnload();p=await page()
    assert.equal(p.data.run.id,runId)
    assert(p.data.run.heard)
    await p.record();await p.record()
    assert(p.data.hasClip)
    await p.handOff()
    assert.equal(p.data.run.done,0)
    p.hearSelf();await waitFor(()=>p.data.reviewed&&!p.data.busy)
    const original=api.coursePreview
    let lastKey
    api.coursePreview=async(method,path,body)=>{
      const run=await original(method,path,body)
      if(body?.action==='checked'){
        if(lastKey)assert.equal(lastKey,body.request_key)
        else{lastKey=body.request_key;throw new Error('test: reply lost after handoff')}
      }
      return run
    }
    try{
      await p.handOff()
      assert.equal(p.data.pending,true)
      await p.send()
    }finally{api.coursePreview=original}
    assert.equal(p.data.run.done,1)
    assert.equal(p.data.reply.response,'Nice to meet you!')
    assert(p.data.run.correct===null)
    assert(!p.data.hasClip)
    assert(deleted.includes('temp://relay-2.mp3'))
    p.next()
    for(const line of ['He’s from Canada.','Hello, my friend!']){
      assert.equal(p.data.run.item.opener,line)
      p.hear();await waitFor(()=>p.data.run.heard&&!p.data.busy)
      await p.record();await p.record()
      p.hearSelf();await waitFor(()=>p.data.reviewed&&!p.data.busy)
      await p.handOff()
      assert(p.data.reply.response)
      p.next()
    }
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.topics.length,3)
    assert.equal(p.data.run.correct,null)
    for(const o of sent.filter(o=>['audition','checked'].includes(o.data?.action))){
      assert.deepEqual(Object.keys(o.data.value).sort(),['clip_id','duration_ms'])
      assert(!JSON.stringify(o.data).includes('temp://'))
    }
    for(let i=1;i<=serial;i++)assert(deleted.includes(`temp://relay-${i}.mp3`))
    await p.restart()
    assert.equal(p.data.run.done,0)
    assert.notEqual(p.data.run.id,runId)
  }finally{allowPrivacy=false;p.onUnload()}
})
