const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')

async function main(){
 await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
 const book=process.env.DECI_TEST_BOOK,unit=process.env.DECI_TEST_UNIT
 const opened=[]
 const page=async url=>{const p=await open(url);opened.push(p);return p}
 try{
  const settings=await page('/pages/settings/settings?view=material')
  assert.equal(settings.data.material.id,book)
  await settings.confirm()
  assert.equal(navigate(),'/pages/home/home')
  const beforeMap=await api.get('/training/books/'+book+'/map')
  const recall=await page('/pages/mall/detail?id=recall')
  assert.equal(recall.data.selected.purchase_blocked_reason,'NO_PRACTICE_WORDS')

  const training=await page('/pages/training/training?book='+book+'&unit='+unit+'&mode=free')
  await training.trainingGame(tap({game:'R01'}))
  assert.match(navigate(),/^\/gameplay\/session\/session\?id=/)
  const game=await page(navigate())
  assert.equal(game.data.round.source,'free')
  for(const [en,zh] of [['book','书'],['map','地图']]){
   await game.card(tap({id:game.data.cards.find(card=>card.label===en).id}))
   await game.card(tap({id:game.data.cards.find(card=>card.label===zh).id}))
  }
  assert.equal(game.data.round.state,'settled')
  assert.equal(game.data.receipt.free_practice,true)
  assert.equal(game.data.receipt.newly_unlocked??null,null)
  const afterMap=await api.get('/training/books/'+book+'/map')
  assert.deepEqual(afterMap.units,beforeMap.units)

  await recall.reload();assert.equal(recall.data.selected.purchase_blocked_reason,null)
  await recall.purchase();assert.equal(recall.data.selected.count,3)
  await recall.useGood();assert.equal(recall.data.selected.count,2)
  assert(['book','map'].includes(recall.data.card.en));recall.reveal();assert.equal(recall.data.revealed,true)
  const mall=await page('/pages/mall/mall')
  mall.purchaseHistory()
  const records=await page(navigate())
  assert.deepEqual(records.data.purchases.map(row=>[row.item,row.quantity,row.debit]),[['recall',3,18]])

  const word=process.env.DECI_TEST_WORD
  await api.put('/words/'+encodeURIComponent(word)+'/bookmark',{saved:true})
  const profile=await page('/pages/profile/profile')
  assert(profile.data.unread>0)
  profile.inbox()
  const inbox=await page(navigate())
  const notice=inbox.data.items.find(item=>item.kind==='saved')
  assert(notice?.unread)
  await inbox.read(tap({id:notice.id}));assert.equal(inbox.data.items.find(item=>item.id===notice.id).unread,false)
  inbox.follow(tap({target:notice.target}))
  const library=await page(navigate())
  assert.equal(library.data.tab,1);assert(library.data.rows.some(row=>row.sense_id===word))

  profile.use(tap({id:'garden'}))
  const garden=await page(navigate())
  await garden.first();assert.equal(garden.data.plots[0].status,'growing')
  await garden.act(tap({index:1}))
  assert.equal(garden.data.question.en,process.env.DECI_TEST_SEED_EN)
  const options=garden.data.question.choices
  const answer=options.find(option=>option.label===process.env.DECI_TEST_SEED_ZH)
  assert(answer,'the first seed should use the current textbook')
  await garden.answer(tap({id:options.find(option=>option.id!==answer.id).id}))
  assert.equal(garden.data.garden.water_left,3)
  await garden.answer(tap({id:answer.id}))
  assert.equal(garden.data.garden.today_done,true)
  assert.equal(garden.data.garden.water_left,2)
  assert.deepEqual(dialogs,[])
 }finally{opened.forEach(p=>p.onUnload())}
}
main().catch(error=>{console.error(error);process.exitCode=1})
