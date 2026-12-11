const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap,navigate}=require('./mini-pages.cjs')
let def
global.Page=x=>{def=x}
require('../app/gameplay/course-practice/course-practice')
const errors=[]
wx.createInnerAudioContext=()=>({
  onEnded(callback){this.finish=callback},onError(callback){this.fail=callback},destroy(){this.dead=true},
  async play(){try{
    if(!this.src.startsWith('temp://')){
      const response=await fetch(this.src)
      assert.equal(response.status,200)
      assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,4).toString(),'RIFF')
    }
    if(!this.dead)this.finish()
  }catch(e){errors.push(e);if(!this.dead)this.fail()}}
})
wx.authorize=({success})=>success()
wx.getRecorderManager=()=>({
  onStop(callback){this.finish=callback},onError(){},offStop(){},offError(){},start(){},
  stop(){this.finish({tempFilePath:'temp://test-speaking.mp3',duration:1600})}
})

const wait=async(check)=>{for(let i=0;i<100;i++){if(check())return;await delay(30)}throw new Error('Practice did not reach the expected state')}
function page(){return {...def,data:structuredClone(def.data),setData(patch){Object.assign(this.data,patch)}}}

test('Unit 1 六类可进入；拼写、听辨、词组、组句和跟读完成流程使用真实 HTTP',async()=>{
  const p=page()
  p.onLoad({lesson:1})
  try{
    await wait(()=>!p.data.loading)
    assert.deepEqual(p.data.modeCards.map(c=>c.count),[6,6,6,1,1,1])
    await p.openMode(tap({mode:'recognize'}))
    assert.equal(navigate(),'/gameplay/word-match/word-match?lesson=1')
    await p.openMode(tap({mode:'spell'}))
    const spellId=p.data.run.id
    p.typeAnswer({detail:{value:'wrong'}})
    await p.spell()
    assert.equal(p.data.feedback.verdict,'incorrect')
    p.next()
    assert.equal(p.data.run.done,1)
    p.backToCourse()
    await p.openMode(tap({mode:'spell'}))
    assert.equal(p.data.run.id,spellId)
    assert.equal(p.data.run.done,1)
    p.backToCourse()
    await p.openMode(tap({mode:'listen'}))
    const correct=p.data.run.item.options.find(c=>c.label==='你好（问候语）')
    await assert.rejects(api.coursePreview('POST',`/practice/rounds/${p.data.run.id}/actions`,{
      request_key:'listen-before-audio-test-001',item_id:p.data.run.item.id,action:'answer',value:correct.id}),
    e=>e.code==='AUDIO_NOT_PLAYED')
    p.hear()
    await wait(()=>p.data.run.heard&&!p.data.saving)
    await p.choose(tap({id:correct.id}))
    assert.equal(p.data.feedback.verdict,'correct')
    p.backToCourse()
    await p.openMode(tap({mode:'phrase'}))
    await p.choose(tap({id:p.data.run.item.options.find(c=>c.label==='your name').id}))
    assert.equal(p.data.feedback.verdict,'correct')
    p.next();assert.equal(p.data.run.complete,true)
    p.backToCourse()
    await p.openMode(tap({mode:'sentence'}))
    for(const value of ['What’s','your','name?'])p.addChunk(tap({id:p.data.run.item.options.find(c=>c.label===value).id}))
    await p.sentence()
    assert.equal(p.data.feedback.verdict,'correct')
    p.next();assert.equal(p.data.run.complete,true)
    p.backToCourse()
    await p.openMode(tap({mode:'speak'}))
    p.hear(); await wait(()=>p.data.run.heard&&!p.data.saving)
    await p.record();assert.equal(p.data.recording,true)
    await p.record();assert.equal(p.data.clipReady,true)
    p.hearClip();await wait(()=>p.data.clipChecked)
    await p.finishSpeaking();assert.equal(p.data.feedback.verdict,'completed')
    p.next();assert.equal(p.data.run.correct,null)
    assert.equal(p.data.run.complete,true)
    assert.deepEqual(errors,[])
  }finally{p.onUnload()}
})
