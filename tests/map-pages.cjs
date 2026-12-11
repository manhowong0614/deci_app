const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const answers=require(process.env.DECI_TEST_ANSWERS)
const book=process.env.DECI_TEST_BOOK,unit=process.env.DECI_TEST_UNIT
async function main(){
 await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
 if(process.argv[2]==='unlock'){
  const map=await open('/pages/route/route?view=material&book='+book)
  assert.equal(map.data.sections[0].nodes.length,2)
  await map.selectModule(tap({i:1}))
  assert(map.data.gapPanel);assert.equal(map.data.gapPanel.gateRows.find(g=>g.key==='contrast').missing,1)
  assert.equal(map.data.gapPanel.gateRows.find(g=>g.key==='unit').passed,true)
  await map.trainGap();const game=await open(navigate());assert.equal(game.data.round.game,'R06')
  assert.equal(game.data.guideOpen,false)
  for(const [key,value] of Object.entries(answers.fields))game.field(tap({key,value}))
  await game.sendFields();assert.equal(game.data.round.state,'settled')
  assert.equal(game.data.receipt.next_unit,'unit-2');assert.equal(game.data.receipt.first_coins,20)
  const me=await api.get('/me')
  assert.deepEqual(await api.post('/training/rounds/'+game.data.round.id+'/settle'),game.data.receipt)
  const replayed=await api.get('/me')
  assert.deepEqual({...replayed,server_time:me.server_time},me)
  game.nextUnit();const next=await open(navigate());assert.equal(next.data.unit.unit_id,'unit-2')
  await map.reload();assert.equal(map.data.nodes[1].unlocked,true);assert.equal(map.data.nodes[0].star_count,2)
 }else{
  const p=await open('/pages/training/training?book='+book+'&unit='+unit)
  assert.equal(p.data.unit.mastery.state,'ready')
  await p.mapPractice(tap({source:'mastery'}));const g=await open(navigate());g.beginGame()
  assert.equal(g.data.round.source,'mastery')
  const before=await api.get('/me')
  while(g.data.round.state==='active'){g.type({detail:{value:answers[g.data.item.form_id]}});await g.sendText()}
  assert.equal(g.data.receipt.stars.stars,3);assert.equal(g.data.receipt.coins,0);assert.equal(g.data.receipt.xp,0)
  const checkInXp=g.data.receipt.check_in?.new?g.data.receipt.check_in.xp_awarded:0
  const after=await api.get('/me')
  const checkInCoins=g.data.receipt.check_in?.new?g.data.receipt.check_in.coins_awarded:0
  assert.deepEqual({...after,growth:before.growth,server_time:before.server_time,balance:after.balance-checkInCoins},before)
  assert.equal(after.growth.xp,before.growth.xp+checkInXp)
  assert.equal(after.growth.to_next_level,100-after.growth.xp%100)
 }
 assert.deepEqual(dialogs,[]);console.log('PASS map '+process.argv[2])
}
main().catch(e=>{console.error(e);process.exitCode=1})
