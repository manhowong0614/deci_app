const {readFileSync}=require('node:fs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')

const route='/pages/course-route/course-route?resume=1'
const courseKey='bjpress-en-grade3a-2024-ed1'
const view='/course-route/'+courseKey

async function finish(page,bank,makeMistakes=false){
 let wrong=0
 for(let guard=0;page.data.round?.status==='active'&&guard<85;guard++){
  const {item}=page.data.round
  const answers=bank[item.kind]
  if(item.kind==='match'){
   const en=page.data.english[0]
   const meaning=answers.find(q=>q.line===en.label).clue
   const right=page.data.chinese.find(card=>card.label===meaning)
   page.pickEnglish(tap({id:en.id}))
   if(makeMistakes&&wrong<2){
    const wrongCard=page.data.chinese.find(card=>card.id!==right.id)
    if(wrongCard){await page.pickChinese(tap({id:wrongCard.id}));wrong++}
   }
   await page.pickChinese(tap({id:right.id}))
  }else if(item.kind==='spell'){
   const answer=answers.find(q=>q.clue===item.clue&&q.slots===item.slots)
   assert(answer,item.clue)
   if(makeMistakes&&wrong<2){page.type({detail:{value:'z'.repeat(item.slots)}});await page.spell();wrong++}
   page.type({detail:{value:answer.answer}});await page.spell()
  }else{
   const answer=answers.find(q=>q.clue===item.clue)
   assert(answer,item.clue)
   const label=item.kind==='phrase'?answer.line:answer.answer[item.placed.length]
   const choice=item.options.find(o=>o.label===label)
   assert(choice,label)
   await page.pick(tap({id:choice.id}))
  }
  assert(!page.data.pending,page.data.notice)
 }
 assert(page.data.round.result,'the page must display a settled receipt')
 if(makeMistakes)assert.equal(wrong,2)
 return page.data.round.result
}

test('从零通完整册、发首通奖励、升级、商城兑换和穿戴',{
 skip:!process.env.DECI_GROWTH_FIXTURE&&'run from the isolated HTTP integration test',
},async()=>{
 await api.useDevelopmentToken(process.env.DECI_ROUTE_TEST_TOKEN)
 const bank=JSON.parse(readFileSync(process.env.DECI_GROWTH_FIXTURE,'utf8'))
 const page=await open(route),pages=[page]
 const request=wx.request,proof=[]
 let lastPost,unitCount=0
 wx.request=opts=>{if(opts.url.endsWith('/actions'))lastPost=opts;return request(opts)}
 try{
  assert.equal((await api.get('/me')).growth.xp,0)
  assert.equal(page.data.course.book.id,courseKey)
  assert.equal(page.data.course.total,28)
  await page.startNext()
  const failed=await finish(page,bank[page.data.round.lesson.id],true)
  assert.deepEqual([failed.passed,failed.coins,failed.xp,failed.growth],[false,0,0,undefined])
  assert.deepEqual((await api.get('/wallet')).entries,[])
  assert.equal((await api.get('/companion/growth')).leaf_lamp,false)
  for(let number=1;number<=28;number++){
   await page.startNext()
   assert.equal(page.data.round.lesson.lesson_no,number)
   const result=await finish(page,bank[page.data.round.lesson.id])
   assert(result.passed);assert.deepEqual([result.coins,result.xp],[5,8])
   assert.equal(result.growth.xp,8*number)
   assert.equal(page.data.balance,5*number)
   const expectedAwards=[]
   if(result.unit_complete){
    unitCount++
    const chapter=(await api.get(view)).units[unitCount-1]
    assert.equal(chapter.star_count,2)
    if(result.next)assert.equal(result.next.unit_no,unitCount+1)
    if(unitCount===1)expectedAwards.push('first-unit')
   }
   if(result.book_complete)expectedAwards.push(`book:${courseKey}`)
   assert.deepEqual((result.companion_awards||[]).map(row=>row.id),expectedAwards)
   if(result.growth.level>result.growth.before_level){
    const repeated=await new Promise((resolve,reject)=>request({...lastPost,success:resolve,fail:reject}))
    assert.equal(repeated.statusCode,200)
    assert.deepEqual(repeated.data.round.result,result)
    proof.push([number,result.growth.xp,result.growth.level])
   }
  }
  assert.equal(unitCount,8)
  assert(page.data.round.result.book_complete)
  assert.deepEqual(proof,[[13,104,2],[25,200,3]])
  page.openCompanion()
  const treehouse=await open(navigate());pages.push(treehouse)
  const milestones=treehouse.data.home.learning_milestones
  assert.equal(milestones.leaf_lamp,true)
  assert.equal(milestones.cheer,false)
  assert.deepEqual(milestones.badges.map(badge=>badge.id),[`book:${courseKey}`])
  page.openGrowth()
  const profile=await open(navigate());pages.push(profile)
  assert.deepEqual([profile.data.growth.level,profile.data.growth.xp,profile.data.growth.need,profile.data.coins],[3,224,76,140])
  profile.shop()
  const mall=await open(navigate());pages.push(mall)
  mall.ledger()
  const wallet=await open(navigate());pages.push(wallet)
  assert.equal(wallet.data.balance,140)
  assert.equal(wallet.data.entries.length,28)
  assert.equal(new Set(wallet.data.entries.map(e=>e.reason)).size,28)
  assert(wallet.data.entries.every(entry=>entry.label==='教材关卡首通'&&entry.amount===5))
  mall.item(tap({id:'mint'}))
  const detail=await open(navigate());pages.push(detail)
  assert.equal(detail.data.selected.price,60)
  await detail.purchase()
  assert.equal(detail.data.balance,80)
  await detail.useGood()
  assert(detail.data.selected.equipped)
  mall.purchaseHistory()
  const history=await open(navigate());pages.push(history)
  assert.equal(history.data.purchases.length,1)
  assert.equal(history.data.purchases[0].debit,60)
  const final=await api.get('/me')
  assert.deepEqual([final.growth.level,final.growth.xp,final.balance,final.shop_looks.frame],[3,224,80,'mint'])
  console.log('PROOF 28 checkpoints, 8 units, +140 coins, +224 XP, Lv.3, purchase -60, balance 80')
 }finally{wx.request=request;pages.forEach(p=>p.onUnload())}
})
