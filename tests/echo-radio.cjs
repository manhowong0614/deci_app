// Simulate only device controls; real HTTP actions and reference OSS bytes are used.
const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {tap}=require('./mini-pages.cjs')
let definition,serial=0,allowPrivacy=true
global.Page=config=>{definition=config}
require('../app/gameplay/echo-radio/echo-radio')
const requests=[],errors=[],deleted=[]
const realRequest=wx.request
wx.request=options=>{requests.push(options);return realRequest(options)}
wx.requirePrivacyAuthorize=({success,fail})=>allowPrivacy?success():fail()
wx.authorize=({scope,success})=>{assert.equal(scope,'scope.record');success()}
wx.openSetting=()=>{}
wx.getFileSystemManager=()=>({unlink({filePath}){deleted.push(filePath)}})
const mic={
  onStart(cb){this.started=cb},onStop(cb){this.finished=cb},onError(cb){this.failed=cb},onInterruptionBegin(cb){this.interrupted=cb},
  start(options){assert.equal(options.format,'mp3');this.started()},
  stop(){this.finished({tempFilePath:`temp://radio-${++serial}.mp3`,duration:1500+serial})},
}
wx.getRecorderManager=()=>mic
wx.createInnerAudioContext=()=>({
  onEnded(cb){this.finished=cb},onError(cb){this.failed=cb},destroy(){this.closed=true},
  async play(){try{
    if(!this.src.startsWith('temp://')){
      const response=await fetch(this.src)
      assert.equal(response.status,200)
      assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,4).toString(),'RIFF')
    }
    if(!this.closed)this.finished()
  }catch(error){errors.push(error);if(!this.closed)this.failed()}}
})
const wait=async(check)=>{for(let i=0;i<120;i++){if(check())return;await delay(25)}throw new Error('Radio did not reach the expected state')}
async function page(lesson=1){
  const p={...definition,data:structuredClone(definition.data),setData(state){Object.assign(this.data,state)}}
  await p.onLoad({lesson});assert.equal(p.data.error,'');return p
}

test('回声电台：听范读、录两段、完整回听、选择点亮、不上传文件，换课保留结算',async()=>{
  const p=await page()
  try{
    assert.equal(p.data.units.length,8)
    assert.equal(p.data.run.game,'echo-radio')
    assert.equal(p.data.run.item.text,'What’s your name?')
    assert.equal(p.data.run.correct,null)
    const first=p.data.run.id
    await p.record();assert.equal(p.data.recording,false)
    p.hear();await wait(()=>p.data.run.heard&&!p.data.busy)
    allowPrivacy=false
    await p.record();assert.equal(p.data.micHelp,true);assert.equal(p.data.takes.length,0)
    allowPrivacy=true
    await p.record();assert.equal(p.data.recording,true)
    await p.record();assert.equal(p.data.recording,false);assert.equal(p.data.takes.length,1)
    const a=p.data.takes[0]
    await p.keepTake(tap({take:a.id}));assert.equal(p.data.run.done,0)
    await p.record();await p.record();assert.equal(p.data.takes.length,2)
    const b=p.data.takes[1]
    p.hearTake(tap({take:b.id}));await wait(()=>p.data.takes[1].reviewed&&!p.data.busy)
    p.hearTake(tap({take:a.id}));await wait(()=>p.data.takes[0].reviewed&&!p.data.busy)
    assert.equal(p.data.run.reviewed_takes,2)
    await p.keepTake(tap({take:b.id}))
    assert.equal(p.data.run.complete,true);assert.equal(p.data.run.correct,null)
    assert.equal(p.data.takes.length,0);assert.ok(deleted.includes(a.path)&&deleted.includes(b.path))
    const submitted=requests.filter(o=>o.url.includes('/actions')&&['audition','checked'].includes(o.data.action))
    assert.ok(submitted.length>=3)
    for(const o of submitted){assert.deepEqual(Object.keys(o.data.value).sort(),['clip_id','duration_ms']);assert.ok(!JSON.stringify(o.data).includes('temp://'))}
    p.showChooser();p.pickUnit(tap({unit:8}));await p.pickLesson(tap({lesson:28}))
    assert.equal(p.data.run.lesson_no,28)
    p.hear();await wait(()=>p.data.run.heard&&!p.data.busy)
    await p.record();assert.equal(p.data.recording,true)
    p.onHide();assert.equal(p.data.recording,false);assert.equal(p.data.takes.length,0)
    assert.ok(deleted.includes('temp://radio-3.mp3'))
    p.onShow();p.showChooser();p.pickUnit(tap({unit:1}));await p.pickLesson(tap({lesson:1}))
    assert.equal(p.data.run.id,first);assert.equal(p.data.run.complete,true)
    await p.replay();assert.notEqual(p.data.run.id,first);assert.equal(p.data.run.done,0)
    assert.deepEqual(errors,[])
  }finally{allowPrivacy=true;p.onUnload()}
})
