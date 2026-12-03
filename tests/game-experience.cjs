const test=require('node:test'),assert=require('node:assert/strict')
const {experienceFor}=require('../app/lib/game-experience')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {games}=require('../app/lib/training')
function round(done=0){return {id:'r',game:'W01',source:'unit',scoring:'first',state:'active',actual_count:5,score:{completed:done},current_form_id:'f',items:[{form_id:'f',phase:0,face:{prompt:'拼写'},first:done?'correct':null,completed:!!done}]}}
test('all games provide distinct feedback while progress and milestones use server completions only',()=>{
  const cheers=new Set()
  for(const game of games){const exp=experienceFor({...round(1),game:game.id},{verdict:'correct'},round());assert(exp.heading);cheers.add(exp.heading);assert.equal(exp.done,1)}
  assert.equal(cheers.size,24)
  const before=round(2),after=round(3)
  assert(experienceFor(after,{verdict:'correct'},before).milestone)
  assert.equal(experienceFor(after,{verdict:'correct'},after).milestone,'')
  assert.equal(experienceFor(after).milestone,'')
  assert.equal(experienceFor(after).trail.filter(s=>s.done).length,3)
  assert.equal(experienceFor({...after,game:'S02',scoring:'completion'},{verdict:'completed'}).heading.includes('正确'),false)
  assert.equal(experienceFor(after,{verdict:'pending_review'}).tone,'calm')
})
test('correcting a first mistake creates an effort reflection without changing the first-answer result',()=>{
  const first={...round(0),items:[{form_id:'f',completed:false,first:'incorrect'}]}
  const corrected={...round(1),items:[{form_id:'f',completed:true,first:'incorrect'}]}
  const exp=experienceFor(corrected,{verdict:'correct'},first)
  assert.equal(exp.corrected,1);assert.match(exp.heading,/纠正/);assert.match(exp.reflection,/再想一次/)
  assert.equal(corrected.items[0].first,'incorrect')
  assert.equal(experienceFor(first,{verdict:'incorrect'}).done,0)
})
test('returning players get a short briefing and can always expand the full guide',async()=>{
  const original=api.get
  api.get=async()=>round()
  try{
    const p=await open('/gameplay/session/session?id=r')
    assert.equal(p.data.guideOpen,true);assert.equal(p.data.guideCompact,false)
    p.beginGame();p.onUnload()
    const again=await open('/gameplay/session/session?id=r2')
    assert.equal(again.data.guideOpen,true);assert.equal(again.data.guideCompact,true)
    again.expandGuide();assert.equal(again.data.guideCompact,false)
    again.beginGame();again.showGuide();assert.equal(again.data.guideCompact,false)
    again.onUnload()
  }finally{api.get=original}
})
test('a wrong answer keeps editable inputs; the next question starts with a clear draft',async()=>{
  const original={get:api.get,post:api.post}
  let current=round()
  api.get=async()=>current
  api.post=async()=>({round:current,feedback:{verdict:'incorrect'}})
  try{
    const p=await open('/gameplay/session/session?id=r');p.beginGame()
    p.type({detail:{value:'recieve'}})
    await p.sendText();assert.equal(p.data.text,'recieve')
    assert.equal(p.data.experience.tone,'retry');assert.equal(p.data.sending,false)
    current={...round(1),current_form_id:'next',items:[{form_id:'next',phase:0,face:{prompt:'下一题'}}]}
    await p.sendText();assert.equal(p.data.text,'')
    p.onUnload()
  }finally{Object.assign(api,original)}
})
test('an early Chinese-card tap only shows an inline hint and never submits or grades',async()=>{
  const {create}=require('../app/lib/game-session')
  const p={...create(),data:{},setData(patch){Object.assign(this.data,patch)}}
  const r={...round(),game:'R01',items:[],board:{cards:[{id:'zh',side:'zh',label:'书'}],cleared_card_ids:[],path_progress:0}}
  p.setData(p.present(r));p.card(tap({id:'zh'}))
  assert.equal(p.pendingAction,undefined);assert.equal(p.data.experience.done,0)
  assert.match(p.data.experience.heading,/先找一张英文卡/)
})
test('a completed pool returns to the same unit and old links forward to the scene package',async()=>{
  const original={get:api.get,post:api.post}
  api.get=async()=>({...round(),book_id:'b',unit_id:'u'})
  api.post=async()=>{throw Object.assign(new Error('没有下一组'),{code:'EMPTY_POOL'})}
  try{
    const p=await open('/pages/session/session?id=r')
    assert.equal(navigate(),'/gameplay/session/session?id=r')
    await p.next(tap({action:'continue'}))
    assert.equal(navigate(),'/pages/training/training?book=b&unit=u')
    p.onUnload()
  }finally{Object.assign(api,original)}
})
