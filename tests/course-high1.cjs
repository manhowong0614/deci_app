const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap}=require('./mini-pages.cjs')
const map='/pages/course-route/course-route?view=map'
const ids=['bjpress-en-grade3a-2024-ed1','pep-en-grade9a-25538732','pep-en-senior-compulsory1-cd1b44e5']
const stages=['小学','初中','高中']

test('新版地图可按三个学段切换，Welcome Unit 正确显示，三册各自恢复开局',{
 skip:!process.env.DECI_ROUTE_TEST_TOKEN&&'run from the isolated three-stage integration test',
},async()=>{
 await api.useDevelopmentToken(process.env.DECI_ROUTE_TEST_TOKEN)
 const page=await open(map+'&picker=1')
 const runs=[]
 try{
  assert(page.data.bookMenu)
  for(const [i,stage] of stages.entries()){
   page.choose(tap({id:stage}))
   const index=page.data.volumeCards.findIndex(b=>b.id===ids[i]);assert(index>=0)
   await page.book(tap({i:index}))
   assert.equal(page.data.bookId,ids[i]);assert.equal(page.data.course.book.stage,stage)
   if(stage==='高中'){
    assert.equal(page.data.course.total,26)
    assert.deepEqual(page.data.units.map(u=>u.label),['Welcome Unit','Unit 1','Unit 2','Unit 3','Unit 4','Unit 5'])
    assert.equal(page.data.sections[0].nodes[0].title,'Welcome Unit')
    page.selectModule(tap({i:1}));assert.equal(page.data.selectedUnit.status,'locked')
   }
   await page.startNext();assert(page.data.playing)
   runs.push(page.data.round.id)
   await page.openBooks()
  }
  assert.equal(new Set(runs).size,3)
  for(const [i,id] of ids.entries()){
   await page.selectBook(tap({id}));assert.equal(page.data.round.id,runs[i]);assert(!page.data.playing)
  }
 }finally{page.onUnload()}
})
