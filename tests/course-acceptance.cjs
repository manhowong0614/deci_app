const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {setTimeout:pause}=require('node:timers/promises')
const api=require('../app/lib/api')
const books=require('../app/lib/course-books')
const env=process.env
const fixture=env.DECI_ROUTE_TEST_CASE
function setup(t){
  const saved={wx:global.wx,Page:global.Page}
  let page
  global.wx={getStorageSync:()=>null,pageScrollTo:()=>{}}
  global.Page=cfg=>{page={...cfg,data:structuredClone(cfg.data),setData(p,cb){Object.assign(this.data,p);cb?.()}}}
  async function request(path,body){
    const r=await fetch(env.DECI_TEST_BASE+path,{headers:{Authorization:'Bearer '+env.DECI_ROUTE_TEST_TOKEN,
      'Content-Type':'application/json','Idempotency-Key':randomUUID()},method:body?'POST':'GET',body:JSON.stringify(body)})
    const value=await r.json()
    assert.equal(r.status,200,JSON.stringify(value))
    return value
  }
  t.mock.method(api,'get',(path,params)=>request(path+(params?'?'+api.query(params):'')))
  t.mock.method(api,'post',request)
  t.after(()=>{page?.onUnload?.();Object.assign(global,saved)})
  return name=>{
    const path='../app/'+name
    delete require.cache[require.resolve(path)]
    require(path)
    return page
  }
}

test('正式关卡页面连真实服务，恢复旧存档、完成奖励与下一课',{skip:!fixture},async t=>{
  const {book,questions}=JSON.parse(fixture)
  const page=setup(t)('pages/course-route/course-route')
  page.onLoad({book,resume:'1'})
  await page.onShow()
  assert(page.data.playing,page.data.pageError||page.data.mapError)
  const baseline=page.data.balance
  const event=id=>({currentTarget:{dataset:{id}}})
  for(let i=0;page.data.round.status==='active'&&i<72;i++){
    const item=page.data.round.item
    const q=questions.find(q=>q.id===item.id)
    assert(q)
    if(item.kind==='match'){
      await page.pickMatchCard(event(q.en))
      await page.pickMatchCard(event(q.answer))
    }else if(item.kind==='spell'){
      page.type({detail:{value:q.answer}})
      await page.spell()
    }else if(item.kind==='phrase')await page.pick(event(q.answer))
    else{
      const wanted=q.answer[item.placed.length]
      const choice=q.options.find(o=>o.label===wanted&&!item.placed.some(p=>p.id===o.id))
      await page.pick(event(choice.id))
    }
    assert(!page.data.pending,page.data.notice)
  }
  assert.equal(page.data.round.status,'passed')
  assert.equal(page.data.balance,baseline+5)
  assert.equal(page.data.round.result.xp,8)
  await page.onShow()
  assert.equal(page.data.course.done,1)
  assert.equal(page.data.course.next.lesson_no,2)
})

const switching=env.DECI_SWITCH_TEST_CASE
test('切换教材同步地图、首页进度和已打开的教材页',{skip:!switching},async t=>{
  const page=setup(t)('pages/course-route/course-route')
  page.onLoad({view:'map'})
  await page.onShow()
  for(const [id,total] of Object.entries(JSON.parse(switching))){
    page.showBookMenu()
    await page.selectBook({currentTarget:{dataset:{id}}})
    const current=await books.current({progress:1})
    assert.equal(current.id,id)
    assert.equal(current.progress.total,page.data.course.units[0].total)
    assert.equal(current.progress.done,0)
    for(let visit=0;visit<2;visit++){
      if(visit)await page.onShow()
      assert.equal(page.data.bookId,id,page.data.notice)
      assert.equal(page.data.course.book.id,id)
      assert.equal(page.data.course.total,total)
      assert.equal(page.data.units.reduce((sum,unit)=>sum+unit.total,0),total)
      assert.equal(page.data.bookMenu,false)
      assert.equal(page.data.playing,false)
    }
  }
})

const trial=env.DECI_FREE_TEST_CASE
test('从游戏大厅选择单项，通关只需一款达标',{skip:!trial},async t=>{
  const {book,game}=JSON.parse(trial)
  const load=setup(t)
  const lobby=load('pages/course-games/course-games')
  lobby.onLoad({book})
  await lobby.onShow()
  const option=lobby.data.results.find(o=>o.id===game)
  assert(option?.allowed,lobby.data.pageError)
  assert.equal(option.mode,'learn')
  assert.equal(option.advances,game==='maze')
  assert.equal(option.wholeBook,game==='sorting')
  const page=load('gameplay/writing-desk/writing-desk')
  await page.onLoad({book,mission:'1',lesson:lobby.data.mission.lesson.id,direct:'1',game,attempt:option.mode})
  await page.onShow()
  for(let i=0;!page.data.complete&&i<12;i++){
    for(let n=0;n<250&&!page.missionInput();n++)await pause(20)
    assert(page.missionInput(),page.data.submitError||page.data.error)
    const q=page.data.question
    const answer=await api.get('/_test/current-choice')
    assert.equal(q.kind,'choice')
    assert(q.chips.some(c=>c.id===answer.id))
    await page.sendMission('answer',{selection:answer.id})
    for(let n=0;n<100&&!page.data.complete&&page.data.question?.id===q.id;n++)await pause(20)
  }
  assert(page.data.complete&&page.data.passed)
  assert.equal(page.data.resultView.coins,option.advances?5:0)
  assert.equal(page.data.resultView.xp,option.advances?8:0)
  assert.equal(page.data.resultView.lesson_passed,option.advances)
  const m=await api.get(books.root(book)+'/mission',{context:'catalogue'})
  assert.equal(m.lesson.id,option.advances?page.data.resultView.next.id:lobby.data.mission.lesson.id)
  assert.equal(m.groups.flatMap(g=>g.games).find(g=>g.id===game).remaining,option.advances?4:3)
  lobby.onUnload()
})
