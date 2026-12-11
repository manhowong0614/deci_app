// Real HTTP + OSS playback payload with a lightweight WeChat environment substitute.
const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/sound-courier/sound-courier')
const played=[],errors=[]
let visiblePage
wx.createInnerAudioContext=()=>({
  onEnded(cb){this.ended=cb},onError(cb){this.failed=cb},destroy(){this.closed=true},
  async play(){try{
    played.push(this.src)
    const response=await fetch(this.src)
    assert.equal(response.status,200)
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,4).toString(),'RIFF')
    if(!this.closed)this.ended()
  }catch(error){errors.push(error);if(!this.closed)this.failed()}}
})
wx.createSelectorQuery=()=>({
  selectAll(){return this},fields(_,cb){this.result=cb;return this},
  exec(){this.result(visiblePage.data.mailboxes.map(({id},i)=>({dataset:{id},left:40+i*65,right:100+i*65,top:220,bottom:280})))}
})
const wait=async(check)=>{for(let i=0;i<140;i++){if(check())return;await delay(25)}throw new Error('Courier did not reach the expected state')}
async function page(no){
  const p={...definition,data:structuredClone(definition.data),setData(values){Object.assign(this.data,values)}}
  await p.onLoad({lesson:no});assert.equal(p.data.error,'');visiblePage=p;return p
}

test('声音快递：听完开锁、错投退回、拖拽与点击送达、恢复原局、结算、换课与重玩',async()=>{
  const app=require('../app/app.json')
  const games=require('../app/lib/published-games')
  assert.ok(app.subPackages.find(p=>p.root==='gameplay').pages.includes('sound-courier/sound-courier'))
  assert.ok(games.courier.route.endsWith('/sound-courier/sound-courier'))
  const p=await page(1)
  try{
    const first=p.data.run
    assert.equal(first.total,6)
    assert.equal(first.game,'sound-courier')
    assert.equal(p.data.units.length,8)
    assert.ok(!['text','answer','expected','matched_word'].some(key=>key in first.item))
    await p.pickMailbox(tap({id:first.item.options[0].id}))
    assert.equal(p.data.run.done,0)
    assert.equal(p.data.run.heard,false)
    p.hear()
    await wait(()=>p.data.run.heard&&!p.data.busy)
    const wrong=p.data.mailboxes.find(i=>i.label!=='你好（问候语）')
    await p.pickMailbox(tap({id:wrong.id}))
    assert.equal(p.data.feedback,'wrong')
    assert.equal(p.data.run.item.id,first.item.id)
    assert.deepEqual(p.data.run.last,{verdict:'incorrect'})
    assert.equal(p.data.run.misdeliveries,1)
    assert.equal(p.data.run.done,0)
    p.hear()
    await wait(()=>!p.data.playing)
    assert.equal(p.data.run.item.id,first.item.id)
    const resume=await page(1)
    try{
      assert.equal(resume.data.run.id,first.id)
      assert.equal(resume.data.run.misdeliveries,1)
    }finally{resume.onUnload()}
    visiblePage=p
    const touch=(x,y)=>({clientX:x,clientY:y})
    const target=p.data.mailboxes.findIndex(i=>i.label==='你好（问候语）')
    p.startDrag({touches:[touch(80,120)]})
    p.moveDrag({touches:[touch(69+target*65,250)]})
    assert.equal(p.data.dragging,true)
    p.endDrag({changedTouches:[touch(69+target*65,250)]})
    await wait(()=>p.data.run.done===1&&!p.data.busy)
    assert.equal(p.data.dragging,false)
    assert.equal(p.data.run.first_try,0)
    assert.equal(p.data.run.heard,false)
    for(const label of ['什么','你的；你们的','名字','令人愉快的，令人高兴的','见到，看到']){
      p.hear();await wait(()=>p.data.run.heard&&!p.data.busy)
      const box=p.data.mailboxes.find(i=>i.label===label)
      assert.ok(box,label)
      await p.pickMailbox(tap({id:box.id}));await wait(()=>!p.data.busy)
    }
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.first_try,5)
    assert.equal(p.data.run.done,6)
    assert.equal(p.data.run.misdeliveries,1)
    assert.ok(played.some(x=>x.endsWith('/fx-incorrect')))
    assert.ok(played.some(x=>x.endsWith('/fx-correct')))
    assert.ok(played.some(x=>x.endsWith('/fx-clear')))
    assert.deepEqual(errors,[])
    p.showChooser();p.pickUnit(tap({unit:8}));await p.pickLesson(tap({lesson:28}))
    assert.equal(p.data.run.lesson_no,28)
    p.hear();await wait(()=>p.data.run.heard&&!p.data.busy)
    p.showChooser();p.pickUnit(tap({unit:1}));await p.pickLesson(tap({lesson:1}))
    assert.equal(p.data.run.id,first.id)
    assert.equal(p.data.run.complete,true)
    await p.replay()
    assert.notEqual(p.data.run.id,first.id)
    assert.equal(p.data.run.done,0)
  }finally{p.onUnload()}
})
