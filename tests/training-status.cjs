const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const {studyStatus,progressHint}=require('../app/lib/training-status')
function unit(rec){return {book_id:'b',unit_id:'u1',metrics:{mastered:90,total:139,percent:99},gates:{unit:{mastered:90,total:139,missing:17,passed:false,applicable:true}},stars:{stars:1},recommendation:rec,words:[],games:[],levels:[]}}
const node={unit_id:'u1',title:'Unit 1',published:true,unlocked:true,mastered:90,total:139,star_count:1}

test('mastered-word progress uses the server gap rather than ability percentage or a local threshold',async()=>{
 const get=api.get,u=unit({action:'wait',review_on:{day:'2026-12-05',ability:'M'}})
 api.get=async path=>path==='/training/reviews'?{units:[]}:path.endsWith('/map')?{units:[node]}:u
 try{
  const p=await open('/pages/training/training?book=b&unit=u1')
  assert.equal(p.data.progressHint,'距二星还差 17 词')
  assert.equal(p.data.unit.metrics.mastered,90);assert.equal(p.data.unit.metrics.percent,99)
  assert.equal(p.data.studyStatus.kind,'wait');assert.equal(p.data.studyStatus.canPractice,false)
  assert.match(p.data.studyStatus.upcoming,/2026-12-05/)
  p.onUnload()
 }finally{api.get=get}
 assert.match(progressHint({...u,stars:{stars:2}},{needs_consolidation:true}),/已获二星.*需巩固/)
 assert(!progressHint({...u,gates:{}},node).includes('17'))
})

test('correction action sends the server review revision and unit scope',async()=>{
 const original={get:api.get,post:api.post},writes=[]
 api.get=async path=>path==='/training/reviews'?{revision:'review-v7',units:[{book_id:'b',unit_id:'u1',correction:2}]}:path.endsWith('/map')?{units:[node]}:unit({action:'practice',ability:'U'})
 api.post=async(path,body)=>{writes.push({path,body});return {id:'review-round'}}
 try{
  const p=await open('/pages/training/training?book=b&unit=u1')
  assert.equal(p.data.studyStatus.kind,'correction')
  await p.practiceNext()
  assert.deepEqual(writes,[{path:'/training/rounds',body:{source:'review',book_id:'b',unit_id:'u1',revision:'review-v7'}}])
  assert(navigate().includes('id=review-round'));p.onUnload()
 }finally{Object.assign(api,original)}
})

test('locked-map waiting state cannot start a round or override server unlocking',async()=>{
 const original={get:api.get,post:api.post},writes=[]
 const rec={action:'wait',book_id:'b',unit_id:'u1',review_on:{day:'2026-12-05',ability:'F'}}
 api.get=async path=>path==='/me'?{book_id:'b'}:path==='/training/reviews'?{units:[]}:path.endsWith('/map')?{book:{id:'b'},units:[node,{...node,unit_id:'u2',unlocked:false,prerequisite:'u1',star_count:3,recommendation:rec}],current_unit:'u1'}:{items:[]}
 api.post=async(path,body)=>writes.push({path,body})
 try{
  const p=await open('/pages/route/route?view=material&book=b')
  await p.selectModule(tap({i:1}))
  assert.equal(p.data.nodes[1].unlocked,false)
  assert.equal(p.data.gapPanel.studyStatus.canPractice,false)
  await p.trainGap();assert.equal(writes.length,0)
  p.gapWords();assert(navigate().includes('book=b&unit=u1'))
  p.ruleHelp();assert.match(dialogs.pop(),/二星解锁下一单元，三星是额外挑战/)
  p.onUnload()
 }finally{Object.assign(api,original)}
})

test('unavailable hints do not infer an impossible pass from game counts',()=>{
 const status=studyStatus({action:'unavailable',unavailable:{F:4,M:0}})
 assert.equal(status.kind,'unavailable');assert.equal(status.canPractice,false)
 assert.equal(status.absent,'暂缺可用题面：音形')
 assert(!JSON.stringify(status).includes('不足以达标'))
 assert.equal(studyStatus({action:'choose'}).kind,'')
})
