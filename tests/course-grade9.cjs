const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const route='/pages/course-route/course-route?resume=1'
const mapRoute='/pages/course-route/course-route?view=map'
const grade9='pep-en-grade9a-25538732',primary='bjpress-en-grade3a-2024-ed1'

test('小学和初中使用同一个闯关页，切换保留两册局面，复习跟随册次',{
 skip:!process.env.DECI_ROUTE_TEST_TOKEN&&'run from isolated book integration test',
},async()=>{
 await api.useDevelopmentToken(process.env.DECI_ROUTE_TEST_TOKEN)
 const page=await open(route)
 let review,map
 try{
  assert.equal(page.data.course.book.id,primary)
  await page.startNext()
  const primaryRun=page.data.round.id
  await page.openBooks()
  assert(!page.data.playing&&page.data.round.id===primaryRun)
  assert(page.data.bookMenu&&page.data.books.some(book=>book.id===grade9&&book.stage==='初中'))
  page.choose(tap({id:'初中'}))
  assert.equal(page.data.volumeCards.length,1)
  assert.equal(page.data.volumeCards[0].id,grade9)
  await page.book(tap({i:0}))
  assert.equal(page.data.course.book.id,grade9)
  assert.equal(page.data.course.book.label,'关')
  assert.equal(page.data.course.total,38)
  assert.equal(page.data.sections.length,2)
  assert.equal(page.data.sections[0].nodes[0].starsText,'☆☆☆')
  page.selectModule(tap({i:1}));assert(page.data.selectedUnit.status==='locked')
  page.selectModule(tap({i:0}));assert.equal(page.data.selectedUnit.lessons[0].status,'current')
  await page.startNext()
  const middleRun=page.data.round.id
  assert.notEqual(middleRun,primaryRun)
  assert(page.data.round.total>6)
  map=await open(mapRoute)
  assert(!map.data.playing&&map.data.course.book.id===grade9&&map.data.round.id===middleRun)
  assert.equal(map.data.studentNav.title,'教材地图')
  await page.showMap()
  page.openReview()
  review=await open(navigate())
  assert.equal(review.data.book.id,grade9)
  assert.equal(review.data.plan.passed,0)
  await page.selectBook(tap({id:primary}))
  assert.equal(page.data.course.round.id,primaryRun)
  await page.selectBook(tap({id:grade9}))
  assert.equal(page.data.course.round.id,middleRun)
 }finally{page.onUnload();review?.onUnload();map?.onUnload()}
})
