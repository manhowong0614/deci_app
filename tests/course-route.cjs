const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {randomUUID}=require('node:crypto')
const {setTimeout:pause}=require('node:timers/promises')
const api=require('../app/lib/api')
const books=require('../app/lib/course-books')
const {methods,presentResult}=require('../app/gameplay/shared/course-result')

test('本课通过后，下一局沿用玩法并读取新课的必练要求',async t=>{
  const game={id:'match',practice_left:2}
  const skill={games:[game],required:true,remaining:3,direct_remaining:3}
  const menu={ready:true,lesson:{id:'second'},groups:[skill]}
  const run={game:'match',mode:'formal',status:'passed',lesson:{id:'first'},result:{next:menu.lesson,lesson_passed:true}}
  const page={mission:{book:'book',lesson_id:'first',replace:true},data:{missionRound:run,resultView:presentResult(run)},
    setData(patch){Object.assign(this.data,patch)},stopMatchSound(){},applyMission(next){this.next=next}}
  global.wx={}
  t.mock.method(api,'get',async()=>menu)
  const post=t.mock.method(api,'post',async()=>({run:{id:'new'}}))
  await Promise.all([methods.nextCourseRound.call(page),methods.nextCourseRound.call(page)])
  assert.equal(post.mock.callCount(),1)
  assert.deepEqual(post.mock.calls[0].arguments[1],{lesson_id:'second',game:'match',mode:'formal',replace:false})
  assert.equal(page.next.id,'new')
  assert.equal(page.mission.lesson_id,'second')
  assert.equal(books.gameOption(menu,{...skill,passed:true},game,'match').mode,'practice')
  assert.equal(books.gameOption(menu,{...skill,needs_repair:true},game,'match').mode,'repair')
  for(const mode of ['trial','unit-match'])assert.equal(presentResult({...run,mode}).canContinueGame,false)
})

const fixture=process.env.DECI_MISSION_TEST_CASE
test('实时验证消消乐从本课必练连续开局，练习用完后保留成绩',{skip:!fixture},async t=>{
  const {book,pairs}=JSON.parse(fixture)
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
  global.wx={getStorageSync:()=>null}
  global.Page=definition=>{page={...definition,setData(patch,cb){Object.assign(this.data,patch);cb?.()}}}
  require('../app/gameplay/writing-desk/writing-desk')
  t.after(()=>page.onUnload())
  const root=books.root(book)+'/mission'
  const menu=await api.get(root,{context:'catalogue'})
  await page.onLoad({book,lesson:menu.lesson.id,mission:'1',direct:'1',game:'match',attempt:'formal'})
  const tap=card=>page.missionCard({currentTarget:{dataset:card}})
  const ids=new Set()
  for(const mode of ['formal','practice','practice']){
    for(let i=0;i<200&&page.data.busy;i++)await pause(10)
    const {missionRound,question}=page.data
    assert.equal(missionRound?.mode,mode,page.data.error||page.data.roundNotice)
    assert.ok(question?.deadline,page.data.submitError)
    assert.equal(page.data.matchProgress.matched,0)
    assert.equal(page.data.complete,false)
    ids.add(missionRound.id)
    for(const card of question.cards.filter(c=>c.side==='en')){
      const partner=question.cards.find(c=>c.side==='zh'&&c.label===pairs[card.label])
      assert.ok(partner,card.label)
      tap(card)
      await tap(partner)
    }
    assert.ok(page.data.resultView?.canContinueGame,page.data.submitError)
    assert.equal(page.data.passed,true)
    await page.nextCourseRound()
  }
  assert.equal(ids.size,3)
  assert.equal(page.data.complete,true)
  assert.equal(page.data.roundNotice,'今日机会已用完')
  assert.equal((await api.get(root)).lesson.id,menu.lesson.id)
  const template=readFileSync(require.resolve('../app/gameplay/shared/course-result.wxml'),'utf8')
  assert.match(template,/bindtap="nextCourseRound"[^<]*下一局/)
})
