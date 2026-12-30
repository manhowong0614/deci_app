const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {randomUUID}=require('node:crypto')
const {setTimeout:pause}=require('node:timers/promises')
const api=require('../app/lib/api')
const books=require('../app/lib/course-books')
const {methods,presentResult}=require('../app/gameplay/shared/course-result')

test('未发布时游客和学生可看全目录，待审不能选为闯关教材，自学只打开词卡',async t=>{
  const before={wx:global.wx,Page:global.Page}
  const editions=['人教版','冀教版','北师大版','外研社版','沪外教版','沪教版','译林版','重庆大学版']
  const items=editions.flatMap((edition,n)=>Array.from({length:7},(_,i)=>({
    id:'volume-'+n+'-'+i,stage:'高中',edition,volume:'第'+(i+1)+'册',self_study:true,catalog_only:true
  })))
  let def,destination,guest=true
  global.wx={getStorageSync:()=>null,navigateTo:({url})=>{destination=url}}
  global.Page=value=>{def=value}
  const file=require.resolve('../app/pages/course-route/course-route')
  delete require.cache[file]
  require(file)
  t.after(()=>{delete require.cache[file];Object.assign(global,before);books.rememberGuest(null)})
  t.mock.method(api,'get',async path=>{
    assert.equal(path,'/course-route-books')
    if(guest)throw Object.assign(new Error(),{code:'LOGIN_REQUIRED'})
    return {items,selected:null}
  })
  t.mock.method(api,'coursePreview',async()=>({books:items,course:null}))
  const post=t.mock.method(api,'post',()=>assert.fail('不得写入闯关教材'))
  const event=id=>({currentTarget:{dataset:{id}}})
  for(const loggedIn of [false,true]){
    guest=!loggedIn
    const p={...def,route:'pages/course-route/course-route',data:structuredClone(def.data),
      setData(patch,cb){Object.assign(this.data,patch);cb?.()}}
    p.onLoad({view:'map',picker:guest?'1':''})
    await p.onShow()
    assert.equal(p.data.pageError,'')
    assert.equal(p.data.guestMap,guest)
    assert.equal(p.data.course,null)
    assert.ok(p.data.bookMenu&&p.directPicker)
    assert.deepEqual(p.data.groupOptions.map(x=>x.name),editions)
    p.group(event('沪教版'))
    assert.equal(p.data.volumeCards.length,7)
    assert.ok(p.data.volumeCards.every(c=>c.statusText==='待审核'&&!c.selfStudy&&!c.cover))
    const id=p.data.volumeCards[0].id
    await p.selectBook(event(id))
    assert.equal(destination,undefined)
    items.find(b=>b.id===id).catalog_only=false
    await p.onShow()
    assert.equal(p.data.group,'沪教版')
    assert.equal(p.data.volumeCards[0].selfStudy,true)
    await p.selectBook(event(id))
    assert.equal(destination,books.contentPage({book:id}))
    assert.equal(books.guestSelection(),null)
    assert.equal(post.mock.callCount(),0)
    items.find(b=>b.id===id).catalog_only=true
    destination=undefined
  }
  assert.deepEqual((await books.shelf({catalogue:1})).items,[])
})

test('地图和游戏列表返回前台时跟随最新教材，切换后清理旧关卡，取消选书保留节点',async t=>{
  const before={wx:global.wx,Page:global.Page}
  const items=[
    {id:'senior',stage:'高中',edition:'人教版',title:'高中必修第一册',unit_labels:{1:'Welcome Unit'}},
    {id:'junior',stage:'初中',edition:'北师大版',title:'七年级上册',unit_labels:{1:'Starter'}}
  ]
  let selected='senior',definition
  let destination
  global.wx={getStorageSync:()=>null,navigateTo:({url})=>{destination=url}}
  global.Page=config=>{definition=config}
  t.after(()=>{Object.assign(global,before);books.rememberGuest(null)})
  t.mock.method(api,'get',async path=>{
    if(path==='/course-route-books')return {items,selected}
    const [, ,id,action]=path.split('/')
    const book=items.find(row=>row.id===id)
    const lesson={id:id+'-1',unit_id:id+'-unit',lesson_no:1,unit_no:1}
    if(action==='mission')return {book:id,lesson,groups:[]}
    return {book,units:[{id:lesson.unit_id,number:1,title:id,status:'current',total:1,lessons:[lesson]}],
      next:lesson,total:1,done:0,balance:0}
  })
  t.mock.method(api,'post',async(path,{book_id})=>{selected=book_id;return {selected}})
  function load(name){
    const file=require.resolve('../app/pages/'+name+'/'+name)
    delete require.cache[file]
    require(file)
    delete require.cache[file]
    const page={...definition,route:'pages/'+name+'/'+name,data:structuredClone(definition.data),
      setData(patch,cb){Object.assign(this.data,patch);cb?.()}}
    page.onLoad({view:'map',book:'senior'})
    return page
  }
  const map=load('course-route'),lobby=load('course-games')
  const event=dataset=>({currentTarget:{dataset}})
  await map.onShow();await lobby.onShow()
  assert.equal(map.data.units[0].label,'Welcome Unit')
  assert.equal(lobby.data.results.length,29)
  map.toggleBooks();map.choose(event({id:'初中'}));map.closeBookMenu()
  map.selectModule(event({i:0}))
  assert.equal(map.data.selectedUnit.id,'senior-unit')
  await map.startNext()
  assert.equal(destination,'/pages/course-games/course-games?book=senior')
  selected='junior'
  await map.onShow();await lobby.onShow()
  assert.equal(map.data.course.book.id,'junior')
  assert.equal(map.data.units[0].label,'Starter')
  assert.equal(map.data.selectedUnit,null)
  assert.equal(map.data.missionOpen,false)
  assert.equal(map.data.missionView,null)
  assert.equal(lobby.data.mission.book,'junior')
  map.toggleBooks();map.choose(event({id:'高中'}));await map.book(event({i:0}))
  assert.equal(selected,'senior')
  assert.equal(map.data.sections[0].nodes[0].id,'senior-unit')
  assert.equal(map.data.current,'senior-unit')
  await lobby.onShow()
  assert.equal(lobby.data.book.id,'senior')
})

test('游客显式选书在登录后只同步一次，刷新首页进度时使用同一本书',async t=>{
  const items=[{id:'a'},{id:'b'}]
  let selected='a'
  t.after(()=>books.rememberGuest(null))
  t.mock.method(api,'get',async()=>({items,selected,progress:{label:selected}}))
  const post=t.mock.method(api,'post',async(path,{book_id})=>{selected=book_id;return {selected}})
  books.rememberGuest(items[1])
  const [home,shelf]=await Promise.all([books.current({progress:1}),books.shelf()])
  assert.equal(home.progress.label,'b')
  assert.equal(shelf.selected,home.id)
  assert.equal(books.guestSelection(),null)
  assert.equal(post.mock.callCount(),1)
  selected='a'
  assert.equal((await books.current()).id,'a')
})

test('结算标题按教材印刷单元显示，全册练习单独标明范围',()=>{
  const run={game:'maze',mode:'practice',lesson:{unit_no:1,lesson_no:3},result:{unit_label:'Welcome Unit',lesson_label:'关'}}
  assert.equal(presentResult(run).caption,'Welcome Unit · 第 3 关')
  run.result.book_practice=true
  assert.equal(presentResult(run).caption,'全册练习')
})

test('下一关沿用玩法，重复点击只开一局，耗尽次数不丢结算',async t=>{
  const game={id:'match',remaining:2,advances:true}
  const skill={games:[game],required:true}
  const menu={ready:true,lesson:{id:'second'},groups:[skill]}
  const run={id:'old',game:'match',mode:'formal',status:'passed',lesson:{id:'first'},result:{next:menu.lesson,lesson_passed:true}}
  const page={mission:{book:'book',lesson_id:'first',replace:true},data:{missionRound:run,resultView:presentResult(run)},
    setData(patch){Object.assign(this.data,patch)},stopMatchSound(){},applyMission(next){this.next=next}}
  global.wx={}
  t.mock.method(api,'get',async()=>menu)
  const post=t.mock.method(api,'post',async()=>({run:{id:'new',game:'match',status:'active',mode:'formal',item:{},lesson:menu.lesson}}))
  assert.equal(page.data.resultView.nextLabel,'下一局')
  await Promise.all([methods.nextCourseRound.call(page),methods.nextCourseRound.call(page)])
  assert.equal(post.mock.callCount(),1)
  assert.deepEqual(post.mock.calls[0].arguments[1],{lesson_id:'second',game:'match',mode:'learn',replace:false})
  assert.deepEqual(post.mock.calls[0].arguments[2],{compact:1})
  assert.equal(page.next.id,'new')
  assert.equal(page.mission.lesson_id,'second')
  game.remaining=0
  await methods.nextCourseRound.call(page)
  assert.equal(post.mock.callCount(),1)
  assert.equal(page.data.memberOffer,true)
  assert.equal(page.data.resultView.lesson_passed,true)
  assert.equal(page.data.openingRound,false)
  for(const mode of ['trial','unit-match'])assert.equal(presentResult({...run,mode}).canContinueGame,false)
})

function liveDesk(t){
  const {DECI_TEST_BASE:base,DECI_ROUTE_TEST_TOKEN:token}=process.env
  async function request(path,body){
    const response=await fetch(base+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':randomUUID()}})
    const value=await response.json()
    assert.equal(response.status,200,JSON.stringify(value))
    return value
  }
  t.mock.method(api,'get',(path,params)=>request(path+(params?'?'+api.query(params):'')))
  t.mock.method(api,'post',request)
  let page
  const before={wx:global.wx,Page:global.Page}
  global.wx={getStorageSync:key=>key==='deci.ui.appearance'?{motion:'quiet'}:null}
  global.Page=definition=>{page={...definition,data:structuredClone(definition.data),setData(patch,cb){Object.assign(this.data,patch);cb?.()}}}
  delete require.cache[require.resolve('../app/gameplay/writing-desk/writing-desk')]
  require('../app/gameplay/writing-desk/writing-desk')
  t.after(()=>{page.onUnload();Object.assign(global,before)})
  return page
}

const unitFixture=process.env.DECI_UNIT_MATCH_TEST_CASE
test('连续分组复习每对词只计一次，结束返回地图', {skip:!unitFixture},async t=>{
  const {book,unit,lesson}=JSON.parse(unitFixture)
  const page=liveDesk(t)
  await page.onLoad({mission:'1',direct:'1',game:'match',attempt:'unit-match',book,unit,lesson})
  const seen=new Set()
  let groups=0
  while(!page.data.complete){
    for(let i=0;i<500&&!page.missionInput();i++)await pause(10)
    assert(page.missionInput(),page.data.error||page.data.submitError)
    const {question,missionRound}=page.data
    assert.equal(missionRound.done,groups++)
    for(const {id,line,clue} of question.review_words){
      assert(!seen.has(line))
      seen.add(line)
      const zh=question.cards.find(c=>c.side==='zh'&&c.label===clue)
      for(const value of [id,zh.id])await page.missionCard({currentTarget:{dataset:{id:value}}})
      assert(!page.data.submitError,page.data.submitError)
    }
  }
  assert.equal(groups,page.data.missionRound.total)
  assert.equal(page.data.resultView.correct,seen.size)
  assert.equal(page.data.resultView.coins,0)
  assert.equal(page.data.resultView.primary,'返回教材地图')
})

const acceptanceBook=process.env.DECI_ALL_GAMES_BOOK
test('连续两局验收，全部教材玩法经页面提交、结算、双击下一局并开始新题',{skip:!acceptanceBook},async t=>{
  const template=liveDesk(t)
  const root=books.root(acceptanceBook)+'/mission'
  const menu=()=>api.get(root,{context:'catalogue'})
  const all=(await menu()).groups.flatMap(group=>group.games.map(game=>game.id))
  assert.equal(new Set(all).size,29)
  const event=id=>({currentTarget:{dataset:{id}}})
  let verified=0
  for(const game of all){
    const page={...template,data:structuredClone(template.data)}
    const state=await menu()
    const offer=state.groups.flatMap(g=>g.games).find(g=>g.id===game)
    const context=()=>[game,page.data.error,page.data.roundNotice,page.data.submitError].join(' ')
    async function ready(){
      for(let i=0;i<600;i++){
        const d=page.data
        if(!d.busy&&!d.questionTransition&&!d.matchTransition)break
        await pause(10)
      }
      const q=page.data.question
      assert.ok(q,context())
      // Media hardware is outside this harness. Simulate playback and local comparison only.
      page.setData({heard:Object.fromEntries((q.clips||[]).map((_,i)=>[i,true])),take:true,heardTake:true})
      if(!q.deadline)await page.missionReady()
      assert.ok(page.missionInput(),context())
    }
    try{
      await page.onLoad({book:acceptanceBook,lesson:state.lesson.id,mission:'1',direct:'1',game,attempt:'learn',replace:'1'})
      await ready()
      const first=page.data.missionRound
      const {answers}=await api.get('/_test/mission-answer-sheet')
      let steps=0
      while(!page.data.complete){
        assert.ok(++steps<500,context())
        await ready()
        const q=page.data.question
        const ans=answers[q.id]
        if(q.kind==='pair'){
          const pair=ans.find(([id])=>!q.cleared.includes(id))
          for(const id of pair)await page.missionCard(event(id))
        }else if(q.kind==='choice')await page.chooseChip(event(ans))
        else if(q.kind==='order'){
          const chip=q.chips.find(c=>!q.accepted.includes(c.id)&&c.label===ans[q.accepted.length])
          await page.chooseChip(event(chip.id))
        }else if(q.kind==='mark'){
          for(const id of ans)await page.chooseChip(event(id))
        }else{
          if(q.kind!=='speak')page.setData({typed:ans})
          await page.missionText()
        }
        assert.ok(!page.data.submitError,context())
      }
      const result=page.data.resultView
      assert.ok(page.data.passed,context())
      assert.equal(result.lesson_passed,offer.advances,context())
      assert.equal(result.coins,offer.advances?5:0,context())
      const count=api.post.mock.callCount()
      await Promise.all([page.nextCourseRound(),page.nextCourseRound()])
      await ready()
      const second=page.data.missionRound
      assert.equal(api.post.mock.calls.slice(count).filter(c=>c.arguments[0].endsWith('/rounds')).length,1,context())
      assert.notEqual(second.id,first.id,context())
      assert.equal(second.game,game,context())
      assert.equal(second.lesson.id,result.next?.id||first.lesson.id,context())
      assert.ok(!page.data.complete&&!page.data.resultView&&second.charged,context())
      console.log('verified',++verified,game)
    }finally{page.onUnload()}
  }
  console.log('games verified',verified)
})

const fixture=process.env.DECI_MISSION_TEST_CASE
test('实时验证消消乐连续闯关，保留玩法并更新关卡',{skip:!fixture},async t=>{
  const {book,pairs}=JSON.parse(fixture)
  const page=liveDesk(t)
  const root=books.root(book)+'/mission'
  const menu=await api.get(root,{context:'catalogue'})
  await page.onLoad({book,lesson:menu.lesson.id,mission:'1',direct:'1',game:'match',attempt:'learn'})
  const tap=card=>page.missionCard({currentTarget:{dataset:card}})
  const ids=new Set()
  let lesson=menu.lesson
  for(let i=0;i<2;i++){
    for(let n=0;n<300&&page.data.busy;n++)await pause(10)
    const {missionRound,question}=page.data
    assert.equal(missionRound?.lesson?.id,lesson.id,page.data.error||page.data.roundNotice)
    assert.ok(question?.deadline,page.data.submitError)
    assert.equal(page.data.matchProgress.matched,0)
    assert.equal(page.data.complete,false)
    ids.add(missionRound.id)
    for(const card of question.cards.filter(c=>c.side==='en')){
      const partner=question.cards.find(c=>c.side==='zh'&&c.label===pairs[card.label])
      assert.ok(partner,card.label)
      const [first,second]=i?[partner,card]:[card,partner]
      tap(first)
      await tap(second)
    }
    assert.ok(page.data.resultView?.lesson_passed,page.data.submitError)
    assert.equal(page.data.resultView.coins,5)
    lesson=page.data.resultView.next
    if(!i)await page.nextCourseRound()
  }
  assert.equal(ids.size,2)
  assert.equal((await api.get(root)).lesson.id,lesson.id)
  assert.match(readFileSync(require.resolve('../app/gameplay/shared/course-result.wxml'),'utf8'),/bindtap="nextCourseRound"/)
})
