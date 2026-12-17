const {test}=require('node:test')
const assert=require('node:assert/strict')
const {selectCard}=require('../app/lib/match-selection')
const mission=require('../app/gameplay/shared/course-mission')
const {playMatchSound,stopMatchSound}=require('../app/gameplay/shared/course-match')
const api=require('../app/lib/api')
const {matchCards,practiceCards,openRecall,normalize}=require('../app/gameplay/shared/recall')

const cards=[
  {id:'e',side:'en'},{id:'z',side:'zh'},{id:'z2',side:'zh'},
  {id:'gone',side:'en',removed:true},{id:'cleared',side:'zh',cleared:true}
]

test('中英文都能先选，同侧换卡，再点取消，已消除的卡不能提交',()=>{
  for(const [a,b] of [['e','z'],['z','e']]){
    assert.equal(selectCard(cards,'',a).selected,a)
    assert.deepEqual(selectCard(cards,a,b).parts,['e','z'])
    assert.equal(selectCard(cards,a,a).selected,'')
  }
  assert.equal(selectCard(cards,'z','z2').selected,'z2')
  for(const id of ['gone','cleared','missing'])assert.equal(selectCard(cards,'e',id),null)
})

function roundPage(){
  return {...mission,mission:{book:'test'},data:{
    question:{kind:'pair',cards,deadline:100},missionRemaining:30,
    missionRound:{id:'run',revision:2,status:'active'}
  },setData(patch){Object.assign(this.data,patch)}}
}

test('断网后较早发起的进度同步不能抹掉待重试的答案，连点只提交一次',async t=>{
  const page=roundPage()
  let respond
  t.mock.method(api,'get',()=>new Promise(resolve=>{respond=resolve}))
  const post=t.mock.method(api,'post',async()=>{throw new Error('网络中断')})
  const apply=t.mock.method(page,'applyMission',()=>{})
  const sync=page.syncMission()
  const tap=id=>page.missionCard({currentTarget:{dataset:{id}}})
  tap('z')
  await Promise.all([tap('e'),tap('e')])
  assert.equal(post.mock.callCount(),1)
  assert.deepEqual(page.missionPending,{action:'answer',revision:2,parts:['e','z']})
  respond({run:{...page.data.missionRound}})
  await sync
  assert.equal(page.data.checkFailed,true)
  assert.equal(apply.mock.callCount(),0)
  post.mock.mockImplementation(async()=>({round:{id:'run',revision:3}}))
  await page.retryMissionAction()
  assert.equal(post.mock.calls[0].arguments[1],post.mock.calls[1].arguments[1])
  assert.equal(page.data.checkFailed,false)
  assert.equal(apply.mock.callCount(),1)
})

test('远程音效失败后使用本地提示音，停止后不再播放',t=>{
  const plays=[]
  const audio={play(){plays.push(this.src)},onError(fn){this.fail=fn},destroy(){}}
  const original=global.wx
  t.after(()=>{global.wx=original})
  global.wx={createInnerAudioContext:()=>audio}
  const page={data:{matchSound:true},playMatchSound,stopMatchSound}
  page.playMatchSound('incorrect')
  audio.fail()
  page.playMatchSound('correct')
  page.stopMatchSound()
  audio.fail()
  assert.deepEqual(plays.slice(1),['/assets/retry.wav','/assets/match.wav'])
})

test('回忆练习按实际配错的词取题，保留本局英文形式并去重',()=>{
  const words=[{en:'hello/hi',forms:[{en:'hello'},{en:'hi'}],zh:'你好'},{en:'cat',zh:'猫'}]
  const board=[{side:'en',id:'a',label:'hi'},{side:'en',id:'b',label:'cat'},{side:'zh',id:'c',label:'猫'}]
  assert.deepEqual(matchCards(words,board,new Set(['a'])),[{line:'hi',meaning:'你好'}])
  assert.equal(matchCards(words,board,new Set()).length,2)
  const wrong={verdict:'review',reference:'cat',clue:'猫',typed:'dog'}
  assert.deepEqual(practiceCards([wrong,wrong,{...wrong,reference:'dog',verdict:'correct'},
    {...wrong,reference:'bird',verdict:'compare'}]),[{line:'cat',meaning:'猫'}])
  assert.equal(normalize('  I’m   here. '),normalize("I'm here."))
  assert.notEqual(normalize('Hello.',true),normalize('hello.',true))
})

test('只重练写错、提示和翻答案的内容，不改首答成绩',t=>{
  const originalWx=global.wx,originalPage=global.Page
  t.after(()=>{global.wx=originalWx;global.Page=originalPage})
  let page
  global.Page=config=>{page={...config,setData(patch){Object.assign(this.data,patch)}}}
  require('../app/gameplay/recall/recall')
  const source={data:{correctCount:3,recallCards:['red','blue','green','black'].map(line=>({line,meaning:line+' 的中文'}))},
    setData(patch){Object.assign(this.data,patch)}}
  global.wx={navigateTo(options){
    const events={...options.events}
    page.getOpenerEventChannel=()=>({on:(key,fn)=>{events[key]=fn},emit:(key,data)=>events[key](data)})
    page.onLoad()
    options.success({eventChannel:page.getOpenerEventChannel()})
    options.complete()
  }}
  openRecall.call(source)
  const write=value=>{page.type({detail:{value}});page.check();page.check();page.next()}
  write(' Red ')
  page.hint()
  write('blue')
  page.reveal()
  page.next()
  write('back')
  assert.equal(page.data.independent,1)
  assert.deepEqual(source.data.recallCards.map(row=>row.line),['blue','green','black'])
  page.repeat()
  for(const word of ['blue','green','black'])write(word)
  assert.equal(page.data.independent,3)
  assert.equal(source.data.recallDone,true)
  assert.equal(source.data.recallCards.length,0)
  assert.equal(source.data.correctCount,3)
})

test('认词通过后，未完成的拼写必练优先于普通练习，未结束的对局优先恢复',t=>{
  const original=global.Page
  t.after(()=>{global.Page=original})
  let page
  global.Page=config=>{page=config}
  require('../app/pages/course-games/course-games')
  const mission={ready:true,groups:[
    {required:true,passed:true,games:[{id:'match',practice_left:2}]},
    {required:true,remaining:2,direct_remaining:2,games:[{id:'word-vault'}]}
  ]}
  assert.equal(page.withFilters(mission,{}).results[0].id,'word-vault')
  mission.run={game:'match',status:'active',mode:'practice'}
  assert.equal(page.withFilters(mission,{}).results[0].id,'match')
})
