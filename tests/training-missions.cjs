const test=require('node:test'),assert=require('node:assert/strict')
const {games}=require('../app/lib/training')
const {missions,buildMissions,practicePick}=require('../app/lib/training-missions')
const {menuFor}=require('../app/lib/game-replay')
const {taskFor,soundRange}=require('../app/lib/game-task')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const training={units:[{title:'Unit 1',unit_id:'u',unlocked:true,published:true}]}
const unitBook={book_id:'b',unit_id:'u',words:[],levels:[{id:'medium',word_label:'进阶词',word_count:18}],metrics:{},gates:{}}
const game=(id,counts,level_counts={})=>({id,counts,level_counts,practice:{count:Math.min(8,Math.max(0,...Object.values(counts))),pool:Math.max(0,...Object.values(counts)),target:8}})

test('legacy difficulty counts cannot enable a game without a positive server practice count',()=>{
  const legacy={id:'R01',counts:{easy:20,normal:20,hard:20},level_counts:{low:20,medium:20,high:20}}
  assert.equal(practicePick(legacy),null)
  assert.equal(practicePick({...legacy,practice:{count:0,pool:1,minimum:2,target:8}}),null)
  assert.equal(practicePick({...legacy,practice:{count:3,pool:3,target:8}}).count,3)
})

test('six student goals cover each of the 24 games once and offer one plain instruction each',()=>{
  assert.equal(missions.length,6)
  assert.deepEqual(missions.flatMap(m=>m.games).sort(),games.map(g=>g.id).sort())
  const actions=games.map(g=>taskFor({game:g.id},null,{}).title)
  assert.equal(new Set(actions).size,24)
  assert.match(taskFor({game:'W03'}, {phase:1}, {}).tip,/选项已收起/)
  assert.match(taskFor({game:'W03',cold:true},null,{}).title,/凭记忆/)
})

test('server practice plans determine counts and full rounds beat one-word shortcuts',()=>{
  const cards=buildMissions([
    game('R01',{normal:1,hard:1},{medium:12}),game('R02',{easy:0,normal:1}),game('H02',{normal:1,easy:7}),
    game('W01',{normal:2,easy:2,hard:2}),game('S02',{normal:0}),
    {...game('W03',{normal:0}),cold_counts:{normal:3}}
  ],games)
  assert.equal(cards.starter.id,'listen')
  assert.deepEqual([cards.starter.pick.count,cards.starter.pick.difficulty],[7,undefined])
  assert.equal(cards.missionCards.find(c=>c.id==='meaning').pick.count,1)
  assert.equal(cards.missionCards.find(c=>c.id==='spell').pick.count,2)
  assert.equal(cards.missionCards.find(c=>c.id==='speak').pick,null)
  assert.equal(cards.missionCards.find(c=>c.id==='context').pick,null)
})

test('one tap enters the chosen mission without an options sheet, keeps the book, and uses the real count and word range',async()=>{
  const original={get:api.get,post:api.post},called=[]
  api.get=async route=>route.endsWith('/map')?training:route==='/training/reviews'?{units:[]}:{...unitBook,games:[game('R01',{normal:8},{medium:1}),game('S04',{normal:1},{medium:1}),game('W01',{normal:0},{medium:0})]}
  api.post=async (route,body)=>{called.push({route,body});return {id:'mission-fixture'}}
  try{
    const p=await open('/pages/training/training?book=b&unit=u')
    assert.equal(p.data.gameCatalogOpen,false);assert.equal(p.data.optionsOpen,false)
    await p.mission(tap({id:'spell'}));assert.equal(called.length,0)
    await p.mission(tap({id:'meaning'}));assert.equal(p.data.optionsOpen,false)
    assert.deepEqual(called[0],{route:'/training/rounds',body:{source:'unit',book_id:'b',unit_id:'u',game:'R01'}})
    assert.equal(navigate(),'/gameplay/session/session?id=mission-fixture')
    await p.mission(tap({id:'speak'}));assert.equal(called[1].body.game,'S04');assert.equal(Object.hasOwn(called[1].body,'count'),false)
    p.toggleCatalog();assert.equal(p.data.gameCatalogOpen,true);await p.trainingGame(tap({game:'S04'}));assert.equal(p.data.optionsOpen,false)
    assert.equal(called[2].body.game,'S04');assert.equal(Object.hasOwn(called[2].body,'count'),false)
    p.onUnload()
  }finally{Object.assign(api,original)}
})

test('after a whole-unit sprint, another skill with a real pool outranks a one-word shortcut',()=>{
  const round={game:'H04',source:'unit',word_tier:'all',difficulty:'normal',actual_count:1}
  const menu=menuFor(round,{games:[game('H04',{normal:1}),game('R01',{normal:1}),game('W01',{easy:9})]})
  assert.equal(menu.action,'switch');assert.equal(menu.suggestion.id,'W01');assert.match(menu.label,/8 词/)
  assert.equal(menuFor({...round,result:{next_unit:'u2'}},{games:[]}).action,'unit')
  assert.equal(menuFor({...round,result:{incorrect:1}},{games:[]}).action,'mistakes')
})

test('server whole-unit plan launches without a level and blocked boards offer another game',async()=>{
  const original={get:api.get,post:api.post},called=[]
  const selectable={...game('H04',{normal:0}),practice:{pool:4,count:4,target:8,minimum:1,cold:false}}
  const blocked={...game('R01',{normal:1}),practice:{pool:1,count:0,target:8,minimum:2,cold:false}}
  api.get=async route=>route.endsWith('/map')?training:route==='/training/reviews'?{units:[]}:{...unitBook,games:[selectable,blocked]}
  api.post=async (route,body)=>{called.push({route,body});return {id:'whole-unit'}}
  try{
    const p=await open('/pages/training/training?book=b&unit=u')
    await p.trainingGame(tap({game:'R01'}))
    assert.equal(p.data.optionsOpen,true)
    assert.match(p.data.practiceNotice,/至少需要 2 个/)
    assert.equal(p.data.alternatives[0].label,'4 词短练')
    assert.deepEqual(called,[])
    await p.trainingGame(tap({game:'H04'}))
    assert.equal(p.data.optionsOpen,false)
    assert.deepEqual(called[0],{route:'/training/rounds',body:{source:'unit',book_id:'b',unit_id:'u',game:'H04'}})
    assert.equal(navigate(),'/gameplay/session/session?id=whole-unit')
    p.onUnload()
  }finally{Object.assign(api,original)}
})

test('timeline labels use the real duration and do not pretend to be an acoustic waveform',()=>{
  assert.deepEqual(soundRange([1200,1800],3000),{left:40,width:20,label:'1.2 秒 – 1.8 秒',duration:'3 秒'})
  assert.equal(soundRange([0,10320],10320).label,'0 秒 – 10.32 秒')
})

test('a published locked unit opens only through the free training entry',async()=>{
  const original={get:api.get,post:api.post},called=[]
  const node={title:'Unit 2',unit_id:'u2',unlocked:false,published:true}
  const entry={...game('H04',{normal:0}),practice:{pool:4,count:4,target:8,minimum:1,cold:false}}
  api.get=async (route,query)=>{
    if(route.endsWith('/map'))return {units:[...training.units,node],current_unit:'u'}
    if(route==='/training/reviews')return {units:[]}
    assert.equal(query?.mode,'free')
    return {...unitBook,unit_id:'u2',free_practice:true,games:[entry]}
  }
  api.post=async (route,body)=>{called.push(body);return {id:'free-locked'}}
  try{
    const map=await open('/pages/training/training?book=b&unit=u2')
    assert.equal(map.data.view,'map')
    assert.match(map.data.notice,/前置单元/)
    const free=await open('/pages/training/training?book=b&unit=u2&mode=free')
    assert.equal(free.data.view,'unit')
    assert.equal(free.data.free,true)
    assert.deepEqual(free.data.gates,[])
    await free.trainingGame(tap({game:'H04'}))
    assert.deepEqual(called,[{source:'free',book_id:'b',unit_id:'u2',game:'H04'}])
    assert.equal(navigate(),'/gameplay/session/session?id=free-locked')
    map.onUnload()
    free.onUnload()
  }finally{Object.assign(api,original)}
})

test('the focused free unit resumes only its matching active round and retains unit selection',async()=>{
  const original={get:api.get,post:api.post},called=[]
  const active={unit_id:'u2',round_id:'unfinished',state:'active'}
  api.get=async (route,query)=>route.endsWith('/map')?{units:[...training.units,{title:'Unit 2',unit_id:'u2',published:true}],free_active:active}:({...unitBook,unit_id:route.endsWith('/u2')?'u2':'u',games:[game('R01',{normal:8})]})
  api.post=async (route,body)=>{called.push(body);return {id:'other-unit'}}
  try{
    const p=await open('/pages/training/training?book=b&unit=u2&mode=free')
    assert.equal(p.data.unitIndex,1);assert.equal(p.data.gameCatalogOpen,false)
    p.resume();assert.equal(navigate(),'/gameplay/session/session?id=unfinished');assert.equal(called.length,0)
    await p.pickUnit({detail:{value:'0'}})
    assert.equal(p.data.unitIndex,0);assert.equal(p.data.node.unit_id,'u')
    await p.mission(tap({id:p.data.starter.id}))
    assert.deepEqual(called,[{source:'free',book_id:'b',unit_id:'u',game:'R01'}])
    p.onUnload()
  }finally{Object.assign(api,original)}
})
