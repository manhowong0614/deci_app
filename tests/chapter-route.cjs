const test=require('node:test'), assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {menuFor}=require('../app/lib/game-replay')

test('the pilot exposes the server chapter plan and map launch, while free mode stays separate',async()=>{
  const get=api.get, put=api.post, writes=[]
  const chapter_route={total:3,passed:0,stages:[{index:1,title:'社团招新',status:'current',total:14,practiced:0}],
    next:{index:1,title:'社团招新',phase:'practice',available:true,count:1,game:'H01'}}
  api.get=async(route,params)=>{
    if(route.endsWith('/map'))return {units:[{unit_id:'u1',title:'Teenage Life',published:true,unlocked:true}],current_unit:'u1'}
    if(route==='/training/reviews')return {units:[]}
    if(route.endsWith('/units/u1'))return {book_id:'pep',unit_id:'u1',games:[],words:[],...(params?.mode==='free'?{free_practice:true}:{chapter_route})}
    throw Error(route)
  }
  api.post=async(route,body)=>{writes.push({route,body});return {id:'route-round'}}
  try{
    const page=await open('/pages/training/training?book=pep&unit=u1')
    assert.equal(page.data.chapterRoute.next.title,'社团招新')
    assert.equal(page.data.chapterGame,'小得声波救援')
    await page.startChapter()
    assert.deepEqual(writes,[{route:'/training/rounds',body:{book_id:'pep',unit_id:'u1',source:'map'}}])
    assert.match(navigate(),/session\?id=route-round/)
    page.openFree()
    assert.match(navigate(),/mode=free/)
    page.onUnload()
    const free=await open('/pages/training/training?book=pep&unit=u1&mode=free')
    assert.equal(free.data.chapterRoute,null)
    await free.startChapter()
    assert.equal(writes.length,1)
    free.onUnload()
  }finally{Object.assign(api,{get,post:put})}
})

test('settlement distinguishes retry, next small checkpoint and next unit',()=>{
  const result=step=>({route_step:{index:1},result:step})
  assert.deepEqual(menuFor(result({route_result:{route:{next:{phase:'review',available:true}}}})),{action:'chapter',label:'先补练错词'})
  assert.deepEqual(menuFor(result({route_result:{pass_step:true,route:{next:{phase:'practice',available:true}}}})),{action:'chapter',label:'去下一关'})
  assert.deepEqual(menuFor(result({next_unit:'u2'})),{action:'unit',label:'去下一单元'})
})
