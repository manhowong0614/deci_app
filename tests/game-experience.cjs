const test=require('node:test'),assert=require('node:assert/strict')
const {experienceFor}=require('../app/lib/game-experience')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {games}=require('../app/lib/training')

test('all games default to red panda Xiaode and H01 presents the Xiaode rescue identity',()=>{
  assert(games.every(game=>game.character==='小得'&&game.characterSpecies==='小熊猫'))
  const game=games.find(game=>game.id==='H01')
  assert.equal(game.name,'小得声波救援')
  const {catalog}=require('../app/lib/game-catalog')
  assert(catalog('H').catalogItems.every(game=>game.animal==='小得'))
  const {guideFor}=require('../app/lib/game-guide')
  assert.match(guideFor({game:'H01'},game).steps[0].text,/小熊猫小得/)
  const current={game:'H01',actual_count:2,items:[]}
  assert.equal(experienceFor(current).animal,'小得')
})
const {menuFor}=require('../app/lib/game-replay')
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
  assert.equal(experienceFor(after,{verdict:'correct'},before).trail.filter(s=>s.justDone).length,1)
  assert.equal(experienceFor(after).trail.some(s=>s.justDone),false)
  assert.match(experienceFor(round(4)).detail,/最后一题/)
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
test('new and returning players start at the question, with help on demand',async()=>{
  const original=api.get
  api.get=async()=>round()
  try{
    const p=await open('/gameplay/session/session?id=r')
    assert.equal(p.data.guideOpen,false);assert.match(p.data.task.title,/把英文拼出来/)
    p.type({detail:{value:'re'}});p.showGuide();assert.equal(p.data.guideOpen,true)
    await p.reload();assert.equal(p.data.guideOpen,true);assert.equal(p.data.text,'re')
    p.beginGame();assert.equal(p.data.guideOpen,false);p.onUnload()
    const again=await open('/gameplay/session/session?id=r2')
    assert.equal(again.data.guideOpen,false)
    again.showGuide();assert.equal(again.data.guideOpen,true)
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

test('an incomplete spelling draft receives an inline message without altering progress',async()=>{
  const {create}=require('../app/lib/game-session')
  const before=round(),p={...create(),data:{round:before,text:'co',face:{mask:'c____'},experience:{done:0}},setData(patch){Object.assign(this.data,patch)}}
  p.answer=async()=>{throw Object.assign(new Error('格式不符'),{code:'INVALID_ACTION'})}
  await p.sendText()
  assert.equal(p.data.text,'co');assert.equal(p.data.experience.done,0)
  assert.match(p.data.experience.detail,/4 个空位/)
})

test('the rabbit answer card promotes the target term but preserves server instructions and the actual item index',()=>{
  const {create}=require('../app/lib/game-session')
  const p=create()
  const current={...round(),game:'R02',current_form_id:'second',items:[
    {form_id:'first',status:'pending_review'},
    {form_id:'second',phase:0,face:{prompt:'写出「related」的一个教材义项。可参考常用释义的长度（3 个字符）。'}}
  ]}
  assert.deepEqual(p.present(current).recall,{position:2,word:'related',instruction:'写出一个教材义项。 可参考常用释义的长度（3 个字符）。'})
  current.items[1].face.prompt='读句子，写下这个词在句中的意思。'
  assert.deepEqual(p.present(current).recall,{position:2,word:'',instruction:current.items[1].face.prompt})
})
test('an early Chinese-card tap only shows an inline hint and never submits or grades',async()=>{
  const {create}=require('../app/lib/game-session')
  const p={...create(),data:{},setData(patch){Object.assign(this.data,patch)}}
  const r={...round(),game:'R01',items:[],board:{cards:[{id:'zh',side:'zh',label:'书'}],cleared_card_ids:[],path_progress:0}}
  p.setData(p.present(r));p.card(tap({id:'zh'}))
  assert.equal(p.pendingAction,undefined);assert.equal(p.data.experience.done,0)
  assert.match(p.data.experience.heading,/先找一张英文卡/)
})
test('an unavailable replay keeps the receipt and offers a return to the same unit',async()=>{
  const original={get:api.get,post:api.post}
  const receipt={game_completed:true,correct:1}
  api.get=async route=>route.endsWith('/units/u')?{games:[]}:{...round(),state:'settled',book_id:'b',unit_id:'u',result:receipt}
  api.post=async()=>{throw Object.assign(new Error('没有下一组'),{code:'EMPTY_POOL'})}
  try{
    const p=await open('/pages/session/session?id=r')
    assert.equal(navigate(),'/gameplay/session/session?id=r')
    await p.next(tap({action:'continue'}))
    assert.equal(navigate(),'/gameplay/session/session?id=r')
    assert.deepEqual(p.data.receipt,receipt);assert.match(p.data.resultNote,/已保留/)
    await p.next(tap({action:p.data.resultMenu.action}))
    assert.equal(navigate(),'/pages/training/training?book=b&unit=u')
    p.onUnload()
  }finally{Object.assign(api,original)}
})

test('next menu chooses another published pool and removes the tier from a fresh continuation',()=>{
  const base={game:'H04',source:'unit',actual_count:1,level:'medium',result:{}}
  const unit={games:[
    {id:'H04',practice:{count:1,pool:1,target:8}},
    {id:'R02',practice:{count:8,pool:16,target:8}},
    {id:'W03',practice:{count:2,pool:2,target:8,cold:true}},
    {id:'W01',practice:{count:0,pool:0,target:8}}
  ]}
  const next=menuFor(base,unit)
  assert.equal(next.action,'switch')
  assert.equal(next.suggestion.id,'R02');assert.equal(next.suggestion.count,8)
  assert.equal(menuFor({...base,result:{next_unit:'u2',incorrect:1}},unit).action,'unit')
  assert.equal(menuFor({...base,result:{incorrect:1}},unit).action,'mistakes')
  assert.equal(menuFor({...base,source:'mistakes',result:{incorrect:1}},unit).action,'switch')
  assert.equal(menuFor({...base,source:'mastery'},unit).action,'map')
  assert.equal(menuFor(base).action,'continue')
  unit.games[0].practice={count:8,pool:12,target:8}
  unit.games[1].practice.pool=16
  const more=menuFor(base,unit)
  assert.equal(more.action,'continue')
  assert.equal(more.suggestion.count,8)
  assert.equal(more.suggestion.id,'R02')
  assert.equal(more.fresh.wholeUnit,true)
})

test('recommended replay uses the same book and unit, and help is optional on every visit',async()=>{
  const original={get:api.get,post:api.post}
  const old={...round(),id:'replay-old',game:'H04',state:'settled',level:'medium',book_id:'b',unit_id:'u',actual_count:1,result:{correct:1,game_completed:true}}
  const newRound={...round(),id:'replay-new',game:'R02',actual_count:2}
  const calls=[]
  api.get=async route=>route.endsWith('/units/u')?{games:[{id:'H04',practice:{count:1,pool:1,target:8}},{id:'R02',practice:{count:2,pool:2,target:8}}]}:route.endsWith('replay-new')?newRound:old
  api.post=async(route,body)=>{calls.push(body);return newRound}
  try{
    const p=await open('/gameplay/session/session?id=replay-old')
    await p.loadNextMenu()
    assert.equal(calls.length,0,'viewing a suggestion never opens a round')
    await p.next(tap({action:'switch'}))
    assert.deepEqual(calls,[{source:'unit',book_id:'b',unit_id:'u',game:'R02'}])
    assert.equal(navigate(),'/gameplay/session/session?id=replay-new&quick=1')
    const first=await open(navigate())
    assert.equal(first.data.guideOpen,false)
    first.onUnload()
    const familiar=await open('/gameplay/session/session?id=replay-new&quick=1')
    assert.equal(familiar.data.guideOpen,false)
    familiar.showGuide();assert.equal(familiar.data.guideOpen,true)
    familiar.onUnload();p.onUnload()
  }finally{Object.assign(api,original)}
})

test('free settlement flag controls follow-up requests and actual progress even when only the receipt includes it',async()=>{
  const original={get:api.get,post:api.post},calls=[]
  const saved={...round(),id:'free-result',book_id:'b',unit_id:'u',state:'settled',actual_count:3,score:{completed:3},result:{free_practice:true,next_unit:'u2',stars:{stars:3},newly_unlocked:true}}
  api.get=async(route,query)=>{
    if(route.endsWith('/units/u')){
      assert.deepEqual(query,{mode:'free'})
      return {games:[{id:'W01',practice:{count:8,pool:12,target:8}}]}
    }
    return saved
  }
  api.post=async(route,body)=>{calls.push(body);return {id:'free-next'}}
  try{
    const p=await open('/gameplay/session/session?id=free-result')
    await p.loadNextMenu()
    assert.equal(p.data.round.free_practice,true)
    assert.equal(p.data.experience.total,3)
    assert.equal(p.data.resultMenu.action,'continue')
    await p.next(tap({action:'continue'}))
    assert.deepEqual(calls,[{source:'free',book_id:'b',unit_id:'u',game:'W01'}])
    p.unit();assert.equal(navigate(),'/pages/training/training?book=b&unit=u&mode=free')
    p.onUnload()
  }finally{Object.assign(api,original)}
})
