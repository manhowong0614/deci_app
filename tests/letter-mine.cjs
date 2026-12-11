// WeChat page events simulated against the running local API and OSS media.
const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {tap}=require('./mini-pages.cjs')
let definition
const heard=[],errors=[]
global.Page=config=>{definition=config}
require('../app/gameplay/letter-mine/letter-mine')
wx.createInnerAudioContext=()=>({onEnded(cb){this.ended=cb},onError(cb){this.failed=cb},destroy(){this.closed=true},
  async play(){try{
    heard.push(this.src)
    const response=await fetch(this.src)
    assert.equal(response.status,200)
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,4).toString(),'RIFF')
    if(!this.closed)this.ended()
  }catch(error){errors.push(error);if(!this.closed)this.failed()}}})
const wait=async(check)=>{for(let i=0;i<140;i++){if(check())return;await delay(25)}throw new Error('Cookie bakery did not reach the expected state')}
async function page(){
  const p={...definition,data:structuredClone(definition.data),setData(state){Object.assign(this.data,state)}}
  await p.onLoad();assert.equal(p.data.error,'');return p
}
const tile=(p,letter)=>p.data.run.item.tiles.find(x=>x.letter===letter&&!p.data.used[x.id])
const tapLetter=(p,letter)=>p.pressMold(tap({tile:tile(p,letter).id}))

test('单词饼干屋：盖字模、擦掉、续印、只重印错字、饼干入盒、独立复练',async()=>{
  const p=await page()
  try{
    const id=p.data.run.id
    assert.equal(p.data.run.total,5)
    assert.equal(p.data.stamps.length,4)
    assert.equal(p.data.run.item.clue,'名字')
    assert.ok(!('answer' in p.data.run.item))
    assert.equal(p.data.box.filter(x=>x.word).length,0)
    await p.bake();assert.equal(p.data.run.done,0)
    p.touchDough(tap({index:1}));tapLetter(p,'a')
    assert.equal(p.data.stamps[1].letter,'a')
    assert.equal(p.data.pressed,1)
    tapLetter(p,'n');tapLetter(p,'o');tapLetter(p,'e')
    p.touchDough(tap({index:3}));assert.equal(p.data.ready,false)
    tapLetter(p,'e');assert.equal(p.data.ready,true)
    const saved=await page()
    try{
      assert.equal(saved.data.run.id,id)
      assert.equal(saved.data.stamps.map(t=>t.letter).join(''),'naoe')
    }finally{saved.onUnload()}
    await p.bake();await wait(()=>!p.data.busy)
    assert.equal(p.data.run.done,0)
    assert.equal(p.data.run.repairs,1)
    assert.deepEqual(p.data.stamps.map(t=>[t.letter,t.locked]),[['n',true],['a',true],['',false],['e',true]])
    assert.equal(p.data.run.last.verdict,'incorrect')
    assert.equal(p.data.bakedCount,0)
    p.touchDough(tap({index:0}));assert.equal(p.data.stamps[0].letter,'n')
    tapLetter(p,'m')
    await p.bake()
    assert.equal(p.data.feedback,'right')
    assert.equal(p.data.box[0].word,'name')
    assert.equal(p.data.box[0].fresh,true)
    assert.equal(p.data.bakedCount,1)
    await wait(()=>!p.data.busy)
    assert.equal(p.data.run.done,1)
    for(const word of ['what','your','nice','meet']){
      for(const letter of word)tapLetter(p,letter)
      await p.bake();await wait(()=>!p.data.busy)
    }
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.first_try,4)
    assert.equal(p.data.run.repairs,1)
    assert.deepEqual(p.data.box.map(x=>x.word),['name','what','your','nice','meet'])
    assert.ok(heard.some(url=>url.endsWith('/fx-incorrect')))
    assert.ok(heard.some(url=>url.endsWith('/fx-clear')))
    await p.openRecall()
    assert.equal(p.data.run.game,'letter-mine-recall')
    assert.ok(!p.data.run.item.tiles)
    p.typeRecall({detail:{value:'nam'}})
    await p.bake();assert.equal(p.data.run.done,0)
    for(const value of ['name','what','your','nice','meet']){
      p.typeRecall({detail:{value}})
      await p.bake();await wait(()=>!p.data.busy)
    }
    assert.equal(p.data.run.complete,true)
    assert.equal(p.data.run.first_try,4)
    assert.equal(p.data.run.repairs,1)
    await p.practiceAgain()
    assert.equal(p.data.run.game,'letter-mine')
    assert.equal(p.data.run.done,0)
    assert.notEqual(p.data.run.id,id)
    assert.deepEqual(errors,[])
  }finally{p.onUnload()}
})
