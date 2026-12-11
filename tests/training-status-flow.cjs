const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const answer=require(process.env.DECI_TEST_ANSWERS)
const book=process.env.DECI_TEST_BOOK,unit=process.env.DECI_TEST_UNIT,phase=process.argv[2]
async function main(){
 await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
 const p=await open('/pages/training/training?book='+book+'&unit='+unit)
 if(phase==='correction'){
  assert.equal(p.data.studyStatus.kind,'correction')
  assert.equal(p.data.unit.mastery_coverage.can_clear,false)
  assert(p.data.coverageNotice);assert(p.data.studyStatus.canPractice)
  await p.practiceNext();const game=await open(navigate())
  assert.equal(game.data.round.source,'review');assert.equal(game.data.round.unit_id,unit)
  game.beginGame()
  for(const [key,value]of Object.entries(answer.fields))game.field(tap({key,value}))
  await game.primary();assert.equal(game.data.round.state,'settled')
  const balance=(await api.get('/me')).balance
  assert.deepEqual(await api.post('/training/rounds/'+game.data.round.id+'/settle'),game.data.receipt)
  assert.equal((await api.get('/me')).balance,balance)
  await p.reload();assert.equal(p.data.unit.stars.stars,1)
  assert.equal(p.data.studyStatus.kind,'unavailable');assert(!p.data.studyStatus.canPractice)
  game.onUnload()
 }else if(phase==='wait'){
  assert.equal(p.data.studyStatus.kind,'wait');assert(!p.data.studyStatus.canPractice)
  assert(p.data.studyStatus.upcoming.includes(p.data.unit.recommendation.review_on.day))
  await p.practiceNext();assert.equal((await api.get('/training/home')).active,null)
 }else if(phase==='coverage'){
  assert.equal(p.data.unit.mastery_coverage.can_clear,false)
  assert(p.data.coverageNotice);assert(!p.data.studyStatus.canPractice)
 }else{
  assert.equal(p.data.node.star_count,2);assert(p.data.node.needs_consolidation)
  assert.match(p.data.progressHint,/已获二星/);assert.equal(p.data.coverageNotice,'')
 }
 const map=await open('/pages/route/route?view=material&book='+book)
 assert.equal(map.data.nodes[1].unlocked,phase==='retained')
 await map.selectModule(tap({i:1}))
 if(phase==='retained'){
  const next=await open(navigate());assert.equal(next.data.unit.unit_id,'unit-2');next.onUnload()
 }else{
  assert(map.data.gapPanel);assert(!map.data.gapPanel.studyStatus.canPractice)
  assert.deepEqual(map.data.gapPanel.unlock_coverage,map.data.nodes[0].mastery_coverage)
  const before=await api.get('/training/home');await map.trainGap()
  assert.deepEqual(await api.get('/training/home'),before)
  if(phase!=='wait')assert(map.data.gapPanel.coverageNotice)
 }
 assert.deepEqual(dialogs,[]);p.onUnload();map.onUnload()
 console.log('PASS real student status flow '+phase)
}
main().catch(error=>{console.error(error);process.exitCode=1})
