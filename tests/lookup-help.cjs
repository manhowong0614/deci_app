
const test=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const {games}=require('../app/lib/published-games')
const {guide}=require('../app/lib/game-help')
const {image}=require('../app/lib/image-assets')
const {readFileSync}=require('node:fs')
const path=require('node:path')

function load(t,route){
  const previous={Page:global.Page,wx:global.wx}
  const file=require.resolve('../app/'+route)
  let definition
  global.wx={getStorageSync:()=>null,hideKeyboard(){},showToast(){}}
  global.Page=config=>{definition=config}
  delete require.cache[file]
  require(file)
  t.after(()=>{delete require.cache[file];Object.assign(global,previous)})
  return ()=>({...definition,route,data:structuredClone(definition.data),
    setData(values,done){Object.assign(this.data,values);done?.()}})
}

test('搜词首屏和清空不读全库，首字母查词，浏览模式用游标且不请求总数',async t=>{
  const page=load(t,'pages/dictionary/dictionary')()
  const read=t.mock.method(api,'get',async(path,params)=>({
    items:[{word_id:params.cursor?2:1}],next_cursor:params.cursor?null:'1',editions:81
  }))
  page.onLoad({view:'words'})
  await page.onShow()
  assert.equal(page.data.lookupStart,true)
  assert.equal(page.data.initials.join(''),'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
  assert.equal(read.mock.callCount(),0)
  await page.byInitial({currentTarget:{dataset:{letter:'A'}}})
  assert.equal(read.mock.calls[0].arguments[1].q,'a')
  assert.equal(page.data.lookupStart,false)
  await page.clearSearch()
  assert.equal(page.data.lookupStart,true)
  assert.equal(read.mock.callCount(),1)
  await page.browseAll()
  await page.more()
  assert.deepEqual(read.mock.calls.slice(1).map(call=>call.arguments[1]),[
    {q:'',include_total:0,limit:30,book_slug:undefined,cursor:undefined},
    {q:'',include_total:0,limit:30,book_slug:undefined,cursor:'1'}
  ])
  assert.equal(page.data.rows.length,2)
  assert.equal(page.data.total,null)
  page.onUnload()
})

test('输入清空后即使上一条请求晚到也停留在首字母页',async t=>{
  const page=load(t,'pages/dictionary/dictionary')()
  let resolve
  t.mock.method(api,'get',()=>new Promise(r=>{resolve=r}))
  page.onLoad({view:'words'})
  await page.onShow()
  const search=page.runLookup('cat')
  await page.clearSearch()
  resolve({items:[{headword:'cat'}],next_cursor:'x',total:1})
  await search
  assert.deepEqual([page.data.lookupStart,page.data.rows.length,page.data.cursor],[true,0,null])
  page.onUnload()
})

test('列表不单设说明按钮，29 款游戏均提供对应规则与封面',t=>{
  const page=load(t,'pages/course-games/course-games')()
  assert.equal(games.length,29)
  assert.equal(page.data.results.length,29)
  assert.equal(page.openGameHelp,undefined)
  for(const game of games){
    const card=guide(game.id)
    assert.equal(card.title,game.name)
    assert.equal(card.cover,game.cover)
    assert.ok(card.rules.length>=2)
    for(const icon of card.icons)assert.ok(image('/assets/lobby/'+icon+'.svg'),icon)
  }
})

test('29 款游戏直达开局后随时查看说明，确认和返回均保留同一题和作答状态',async t=>{
  const instance=load(t,'gameplay/writing-desk/writing-desk')
  for(const game of games){
    const page=instance()
    let rounds=0
    page.loadMission=()=>{
      rounds++
      page.setData({loading:false,missionRound:{id:'same',game:game.id},question:{id:7},typed:'ap',picked:['a'],selected:'w3',missionRemaining:12})
    }
    await page.onLoad({game:game.id,direct:'1',mission:'1',book:'b1'})
    assert.equal(page.data.gameHelpEnabled,true,game.name)
    for(const close of ['guideConfirm','guideCancel','studentBack']){
      const original=structuredClone(page.data)
      const done=page.openGameHelp()
      assert.deepEqual(page.data.guideCard.rules,guide(game.id).rules)
      assert.equal(page.data.guideCard.timed,true)
      assert.equal(page.data.guideCard.confirm,'继续游戏')
      page[close]()
      await done
      assert.deepEqual(page.data,original)
    }
    assert.equal(rounds,1)
    page.onUnload()
  }
})

test('独立消消乐初次说明照常开局，局中查看说明不再开局或取消选择',async t=>{
  const page=load(t,'gameplay/word-match/word-match')()
  let rounds=0
  page.loadTextbook=()=>{rounds++;page.setData({loading:false,round:{id:'abc'},selected:'one'})}
  const loaded=page.onLoad({mode:'textbook'})
  assert.equal(page.data.guideCard.confirm,'开始游戏')
  page.guideConfirm()
  await loaded
  const done=page.openGameHelp()
  assert.equal(page.data.guideCard.review,true)
  page.guideCancel()
  await done
  assert.equal(rounds,1)
  assert.equal(page.data.selected,'one')
  assert.equal(page.data.guideCard,null)
  page.onUnload()
})

test('对局使用统一文字工具栏，列表与导航栏没有重复说明入口',()=>{
  const read=f=>readFileSync(path.join(__dirname,'../app/'+f+'.wxml'),'utf8')
  assert.doesNotMatch(read('pages/course-games/course-games'),/openGameHelp|游戏说明|cg-guide/)
  assert.doesNotMatch(read('templates/student-nav'),/game-help-button/)
  for(const f of ['gameplay/writing-desk/writing-desk','gameplay/word-match/word-match']){
    assert.match(read(f),/shared\/game-tools.wxml/)
    assert.doesNotMatch(read(f),/game-help-button/)
  }
  const toolbar=read('gameplay/shared/game-tools')
  for(const name of ['toggleMatchSound','gameHint','replayGame','openGameHelp'])assert.ok(toolbar.includes('bindtap="'+name+'"'))
  assert.match(toolbar,/>玩法说明<\/button>/)
  assert.match(read('gameplay/writing-desk/writing-desk'),/!guideCard\|\|guideCard\.review/)
})

test('29 款游戏的音效、题目提示、取消及确认重玩都走实际页面事件',async t=>{
  const instance=load(t,'gameplay/writing-desk/writing-desk')
  let approved=false
  wx.showModal=options=>options.success({confirm:approved})
  const post=t.mock.method(api,'post',async (path,body,params)=>{
    assert.equal(path,'/course-route/b/mission/rounds')
    assert.equal(params.compact,1)
    assert.equal(body.restart_id,'active')
    assert.equal(body.restart_revision,4)
    return {run:{id:'fresh',revision:0,game:body.game,mode:'formal',status:'active',lesson:{id:'l'},
      item:{id:'new-question',kind:'choice',deadline:300},now:200,total:4,done:0}}
  })
  for(const game of games){
    const page=instance()
    page.loadMission=()=>page.setData({loading:false,missionRound:{id:'active',revision:4,status:'active',game:game.id},
      question:{id:'old',kind:game.id==='match'?'pair':'choice',ticket:'old'},typed:'ca',index:2})
    await page.onLoad({game:game.id,mission:'1',direct:'1',book:'b',lesson:'l'})
    const before=post.mock.callCount()
    const sound=page.data.matchSound
    page.toggleMatchSound()
    assert.equal(page.data.matchSound,!sound)
    page.toggleMatchSound()
    assert.equal(page.data.matchSound,sound)
    page.gameHint()
    assert.ok(page.data.gameTip.length>5,game.name)
    page.studentBack()
    assert.equal(page.data.gameTip,'')
    approved=false
    await page.replayGame()
    assert.equal(page.data.typed,'ca')
    assert.equal(post.mock.callCount(),before)
    approved=true
    await Promise.all([page.replayGame(),page.replayGame()])
    assert.equal(post.mock.callCount(),before+1,game.name)
    assert.equal(page.data.missionRound.id,'fresh')
    assert.equal(page.data.question.ticket,'new-question')
    assert.equal(page.data.typed,'')
    page.onUnload()
  }
})

test('自由练习重玩失败仍保留答题，成功后才重置题目和提示',async t=>{
  const page=load(t,'gameplay/writing-desk/writing-desk')()
  wx.showModal=o=>o.success({confirm:true})
  wx.setStorageSync=()=>{}
  page.refreshStock=()=>{}
  page.loadBooks=()=>page.setData({loading:false,books:[{id:'b'}],level:2,
    question:{ticket:'first',kind:'typed'},typed:'ca',index:3})
  const loaded=page.onLoad({game:'word-vault'})
  page.guideConfirm()
  await loaded
  let fail=true
  t.mock.method(api,'textbookRound',async (game,book,level)=>{
    assert.deepEqual([game,book,level],['word-vault','b',2])
    if(fail)throw new Error('取题失败')
    return {level,total_levels:3,items:[{ticket:'second',kind:'typed'}]}
  })
  page.gameHint()
  await page.replayGame()
  assert.equal(page.data.question.ticket,'first')
  assert.equal(page.data.typed,'ca')
  assert.ok(page.data.gameTip)
  assert.equal(page.data.busy,false)
  fail=false
  await page.replayGame()
  assert.equal(page.data.question.ticket,'second')
  assert.deepEqual([page.data.gameTip,page.data.typed,page.data.index],['','',0])
  page.onUnload()
})

