const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const root='/pages/station/station',phase=process.argv[2],book=process.env.DECI_TEST_BOOK,unit=process.env.DECI_TEST_UNIT
function capture(name,p){if(!process.env.DECI_STATION_STATES)return;const fs=require('node:fs'),path=require('node:path');fs.mkdirSync(process.env.DECI_STATION_STATES,{recursive:true});fs.writeFileSync(path.join(process.env.DECI_STATION_STATES,name+'.json'),JSON.stringify(p.data))}
async function key(s){const r=await fetch(process.env.DECI_TEST_BASE.replace('/deci/v1','')+'/_qa/station-answer/'+s.id);assert(r.ok);return r.json()}
async function solve(p,lose=false){
 const answer=await key(p.data.session)
 if(p.data.session.kind==='task'){
  const s=p.data.session
  if(s.type==='route'){for(const id of answer.ids)p.addEdge(tap({id}));p.skill(tap({id:answer.skill}))}
  else if(s.type==='build'){for(const [id,value] of Object.entries(answer.fields))p.place({...tap({id}),detail:{value:p.data.controls.slots.findIndex(s=>s.id===value)}})}
  else {for(const id of answer.ids){await p.inspect(tap({id}));p.toggleClue(tap({id}))}p.target(tap({id:answer.choice_id}))}
  if(lose){
   const original=wx.request,seen=[]
   wx.request=opts=>opts.url.endsWith('/actions')&&opts.data.action==='answer'?original({...opts,success:r=>{
    seen.push([opts.data.submission_id,opts.header['Idempotency-Key']])
    if(seen.length<=2)opts.fail();else opts.success(r)
   }}):original(opts)
   try{await p.answerTask();assert(p.data.retryPending);assert(dialogs.pop().includes('无法连接'));await p.retry();assert(!p.data.retryPending);assert.equal(seen.length,3);assert.deepEqual(seen[0],seen[1]);assert.deepEqual(seen[1],seen[2])}
   finally{wx.request=original}
  }else await p.answerTask()
 }else if(answer.choice_id)await p.choice(tap({id:answer.choice_id}))
 else {p.textInput({detail:{value:answer.text}});await p.answerStory()}
 assert.deepEqual(dialogs,[])
}
async function main(){
 await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
 if(['eligibility','free-eligibility'].includes(phase)){
  let p=await open(root);assert.equal(p.data.home.eligible,false)
  assert.equal(p.data.home.chapters.length,3);capture('welcome',p)
  p.learn();assert(navigate().includes('view=material'))
  const free=phase==='free-eligibility'
  const r=await api.post('/training/rounds',free?{source:'free',book_id:book,unit_id:unit,game:'R01'}:{source:'unit',book_id:book,unit_id:unit,game:'R01',difficulty:'normal',count:2})
  const game=await open('/gameplay/session/session?id='+r.id)
  assert.equal(game.data.guideOpen,false)
  const labels=new Map(game.data.cards.map(c=>[c.label,c.id]))
  for(const pair of [['book','书'],['map','地图']])for(const label of pair)await game.card(tap({id:labels.get(label)}))
  assert.equal(game.data.round.state,'settled')
  if(free)assert.equal(game.data.round.free_practice,true)
  p=await open(root);assert.equal(p.data.home.eligible,true);assert.equal(p.data.home.adopted,false)
  await p.adopt();assert.equal(p.data.home.adopted,true)
  await p.startTrial();await p.tryChoice(tap({id:'roof'}));assert(p.data.trialPassed);await p.closeTrial()
  assert.equal(p.data.home.days,0)
  if(free){
   assert.equal(p.data.home.story_status.state,'ready')
   await p.openStory()
   assert.equal(p.data.session.kind,'story')
   assert(p.data.question)
   assert(p.data.session.questions.every(q=>q.official==='practice'))
   assert.deepEqual(dialogs,[])
  }
  return
 }
 let p=await open(root)
 if(phase==='story'){
  const plan=p.data.home.plans.find(s=>s.status==='available')
  if(plan){assert.equal(p.data.home.next.id,plan.code);await p.nextActivity()}
  assert.equal(p.data.home.story_status.state,'ready')
  const days=p.data.home.days
  if(days===0)capture('story',p)
  await p.nextActivity();const sid=p.data.session.id
  await p.exitSession();p=await open(root);assert.equal(p.data.home.next.action,'resume');await p.nextActivity();assert.equal(p.data.session.id,sid)
  while(p.data.session)await solve(p)
  assert(p.data.result.growth_day);assert.equal(p.data.home.days,days+1)
  assert.deepEqual(await api.post('/station/sessions/'+sid+'/settle'),p.data.result)
  if(days===0){
   assert(p.data.result.textbook&&p.data.result.textbook.coins>0)
   // Ordinary review is repeatable, with no formal textbook reward or growth day.
   p.clearResult();await p.openReview();while(p.data.session)await solve(p)
   assert.equal(p.data.result.kind,'review');assert.equal(p.data.home.days,days+1)
   p.clearResult();capture('waiting',p)
  }
 }else{
  assert.equal(p.data.home.projects_unlocked,true)
  if(phase==='task1'){
   await p.chooseProject(tap({id:'shelter'}))
   await p.tabChange(tap({tab:'tasks'}))
   assert.equal(p.data.home.taskKinds.filter(k=>k.unlocked).length,3)
   assert.equal(p.data.home.journeyDone,9);assert(p.data.home.collection.every(c=>c.earned))
   capture('tasks',p)
   const before=p.data.home.board.map(c=>c.id),card=p.data.home.board.find(c=>c.project)
   await p.replaceTask(tap({id:before.at(-1)}));assert(p.data.home.board.some(c=>!before.includes(c.id)))
   await p.openTask(tap({id:card.id}));await solve(p,true)
   assert.equal(p.data.result.project.project,'shelter')
  }else if(phase==='task2'){
   await p.chooseProject(tap({id:'shelter'}));const card=p.data.home.board.find(c=>c.project)
   await p.openTask(tap({id:card.id}));const sid=p.data.session.id
   // A new active project must not steal the accepted task's milestone.
   await p.chooseProject(tap({id:'platform'}));await solve(p)
   assert.equal(p.data.result.project.project,'shelter')
   assert.equal(p.data.result.project.artifact,'树屋避雨角')
   assert.deepEqual(await api.post('/station/sessions/'+sid+'/settle'),p.data.result)
   p.clearResult();await p.tabChange(tap({tab:'projects'}));capture('projects',p)
  }else{
   await p.tabChange(tap({tab:'tasks'}));const card=p.data.home.board.find(c=>c.type==='route')||p.data.home.board[0]
   assert(card);await p.openTask(tap({id:card.id}))
   if(card.type==='route'){assert.equal(p.data.session.facility,'shelter');await p.facility(tap({id:'parked'}));assert.equal(p.data.session.facility_state,'parked');await p.facility(tap({id:'carried'}))}
   await solve(p)
   const group=Object.entries(p.data.home.keepsake_options)[0];assert(group)
   await p.keepsake(tap({id:group[0],item:group[1][0]}));assert(p.data.home.claimed.length)
   await p.tabChange(tap({tab:'history'}));assert(p.data.history.items.length)
   capture('history',p)
  }
 }
 assert.deepEqual(dialogs,[]);console.log('PASS station '+phase)
}
main().catch(e=>{console.error(e);process.exitCode=1})
