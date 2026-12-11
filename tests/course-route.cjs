const assert=require('node:assert/strict')
const test=require('node:test')
const fs=require('node:fs')
const {api,open,tap,navigate}=require('./mini-pages.cjs')

const home='/pages/home/home'
const route='/pages/course-route/course-route?resume=1'
const mapPath='/pages/course-route/course-route?view=map'
const root='/course-route/bjpress-en-grade3a-2024-ed1'
const reviewPage='/pages/course-review/course-review?from=route&book=bjpress-en-grade3a-2024-ed1'

test('学习首页区分教材地图、继续闯关和 18 款自由选练',async()=>{
 const get=api.get
 api.get=async()=>{throw Object.assign(Error('登录'),{code:'LOGIN_REQUIRED'})}
 let p
 try{
  p=await open(home)
  const wxml=fs.readFileSync('app/pages/home/home.wxml','utf8')
  assert.match(wxml,/bindtap="continueCourse"[^>]*><view>继续闯关/)
  assert.match(wxml,/bindtap="freeCourse"[^>]*><view>自由选练/)
  assert.match(wxml,/bindtap="openCourseMap"[^>]*>教材地图/)
  assert.match(wxml,/class="lobby-course-book"[^>]*bindtap="openCoursePicker"/)
  p.freeCourse();assert(p.data.moduleOpen&&p.data.practiceOnly)
  assert.equal(p.data.gameGroups.flatMap(g=>g.games).length,18)
  p.useTool(tap({id:'match'}));assert.equal(navigate(),'/gameplay/word-match/word-match')
  p.continueCourse();assert.equal(navigate(),route)
  p.openCourseMap();assert.equal(navigate(),mapPath)
  p.openCoursePicker();assert.equal(navigate(),mapPath+'&picker=1')
  p.showModules();assert.equal(p.data.practiceOnly,false)
  p.useTool(tap({id:'map'}));assert.equal(navigate(),mapPath)
  p.useTool(tap({id:'material'}));assert.equal(navigate(),mapPath+'&picker=1')
 }finally{p?.onUnload();api.get=get}
})

test('首页显示账号的新闯关教材，换书返回时重新读取，不使用旧教材名称',async()=>{
 const get=api.get
 const junior={id:'junior',title:'人教版英语九年级上册'},senior={id:'senior',title:'人教版高中英语必修第一册'}
 let selected=senior.id,page
 api.get=async path=>{
   if(path==='/me')return {book_id:'old',preferences:{},balance:10}
   if(path==='/books')return {items:[{id:'old',edition:'旧教材'}]}
   if(path==='/course-route-books')return {selected,items:[junior,senior]}
   throw Error(path)
 }
 try{
   page=await open(home)
   assert.equal(page.data.bookTitle,'旧教材')
   assert.equal(page.data.courseBook.title,senior.title)
   selected=junior.id
   await page.onShow()
   assert.equal(page.data.courseBook.title,junior.title)
 }finally{page?.onUnload();api.get=get}
})

test('微信登录不可用时可浏览和切换教材，开局才要求登录',async()=>{
 const {get,post,coursePreview}=api
 const shelf=[{id:'primary',title:'小学教材',stage:'小学',edition:'北京版'},{id:'middle',title:'初中教材',stage:'初中',edition:'人教版'}]
 const paths=[]
 api.get=async()=>{throw Object.assign(Error('微信暂不可用'),{code:'WECHAT_UNAVAILABLE',status:503})}
 api.post=async(...args)=>{paths.push(['POST',...args]);throw Error('游客不可写入')}
 api.coursePreview=async(method,path)=>{
   paths.push([method,path])
   const book=path.endsWith('middle')?shelf[1]:shelf[0]
   return {books:shelf,course:{book,units:[{id:'unit-1',number:1,title:'First Unit',lessons:[]}],next:{id:'lesson-1'}}}
 }
 let page
 try{
   page=await open(mapPath+'&picker=1')
   assert(page.data.guestMap&&!page.data.playing)
   assert(page.data.bookMenu)
   assert.deepEqual(page.data.stages,['小学','初中','高中'])
   page.choose(tap({id:'高中'}));assert.equal(page.data.volumeCards.length,0)
   page.choose(tap({id:'初中'}));assert.equal(page.data.group,'人教版')
   await page.book(tap({i:0}));assert.equal(page.data.bookId,'middle')
   assert.equal(page.data.sections[0].nodes[0].title,'Unit 1 · First Unit')
   await page.startNext();assert(page.data.authOpen)
   assert.deepEqual(paths,[['GET','/course-map'],['GET','/course-map?book=middle']])
 }finally{page?.onUnload();Object.assign(api,{get,post,coursePreview})}
})

test('一册地图同步失败时仍可切换其他教材',async()=>{
 const {get,post}=api
 const primary={id:'primary'},middle={id:'middle'}
 api.get=async path=>{
   if(path==='/course-route-books')return {items:[primary,middle],selected:'primary'}
   if(path==='/course-route/primary')throw Error('本册地图暂不可用')
   return {book:middle,units:[]}
 }
 const choices=[]
 api.post=async(path,body)=>{choices.push([path,body.book_id]);return {selected:body.book_id}}
 let page
 try{
   page=await open(mapPath)
   assert.match(page.data.mapError,/本册地图/)
   page.toggleBooks();assert(page.data.bookMenu)
   await page.selectBook(tap({id:middle.id}))
   assert.equal(page.data.mapError,'')
   assert.equal(page.data.course.book.id,middle.id)
   assert.deepEqual(choices,[['/course-route-books/selection','middle']])
 }finally{page?.onUnload();Object.assign(api,{get,post})}
})

test('正式关卡页面连真实服务作答、网络重传、续玩、结算与下一课',{
 skip:!process.env.DECI_ROUTE_TEST_TOKEN&&'run from service integration test with isolated learner',
},async()=>{
 await api.useDevelopmentToken(process.env.DECI_ROUTE_TEST_TOKEN)
 const spell={'什么':'what','你的；你们的':'your','名字':'name','令人愉快的，令人高兴的':'nice','见到，看到':'meet'}
 const pairs={hello:'你好（问候语）',what:'什么',your:'你的；你们的',name:'名字',nice:'令人愉快的，令人高兴的',meet:'见到，看到'}
 const p=await open(route)
 let resumed,review,reviewAgain
 try{
  assert.equal(p.data.units.length,8)
  assert.equal(p.data.studentNav.title,'教材闯关');assert(p.data.studentNav.back)
  assert(p.data.units[1].status==='locked')
  assert.equal(p.data.course.next.lesson_no,1)
  assert.equal(p.data.playing,false)
  await p.startNext();assert.equal(p.data.round.total,6);assert.equal(p.data.round.needed,5)
  assert.deepEqual(p.data.round.selection,{new:6,remedial:0,revisit:0})
  assert.equal(p.data.playing,true)
  const id=p.data.round.id,balance=p.data.balance
  const first=p.data.english[0]
  await p.pickChinese(tap({id:p.data.chinese[0].id}));assert.match(p.data.notice,/先点/)
  p.pickEnglish(tap({id:first.id}))
  const expect=p.data.chinese.find(c=>c.label===pairs[first.label]);assert(expect,first.label)
  const req=wx.request,keys=[]
  wx.request=o=>o.url.endsWith('/actions')?req({...o,success:()=>{keys.push(o.header['Idempotency-Key']);o.fail()}}):req(o)
  try{await p.pickChinese(tap({id:expect.id}));assert(p.data.pending)}finally{wx.request=req}
  assert.equal(keys.length,2);assert.equal(keys[0],keys[1])
  await p.send();assert.equal(p.data.round.done,1)
  p.onUnload()
  resumed=await open(route)
  assert(resumed.data.playing);assert.equal(resumed.data.round.id,id);assert.equal(resumed.data.round.done,1)
  const second=resumed.data.english[0]
  resumed.pickEnglish(tap({id:second.id}))
  await resumed.pickChinese(tap({id:resumed.data.chinese.find(c=>c.label===pairs[second.label]).id}))
  for(let i=0;i<2;i++){
   const word=spell[resumed.data.round.item.clue];assert(word,resumed.data.round.item.clue)
   resumed.type({detail:{value:word}});await resumed.spell()
  }
  assert.equal(resumed.data.round.item.kind,'phrase')
  await resumed.pick(tap({id:resumed.data.round.item.options.find(o=>o.label==='your name').id}))
  assert.equal(resumed.data.round.item.kind,'sentence')
  for(const word of ['What’s','your','name?']){
   const item=resumed.data.round.item.options.find(o=>o.label===word);assert(item,word)
   await resumed.pick(tap({id:item.id}))
  }
  assert.equal(resumed.data.round.status,'passed');assert.equal(resumed.data.round.result.coins,5)
  assert.equal(resumed.data.round.result.coverage.seen,6)
  assert.equal(resumed.data.balance,balance+5)
  const map=await api.get(root);assert.equal(map.done,1);assert.equal(map.next.lesson_no,2)
  await resumed.showMap();assert.equal(resumed.data.course.next.lesson_no,2);assert(!resumed.data.playing)
  resumed.openReceipt();assert(resumed.data.playing);assert.equal(resumed.data.round.result.coins,5)
  resumed.openReview();assert.equal(navigate(),reviewPage)
  review=await open(reviewPage)
  assert.equal(review.data.plan.groups.wrong.count,0)
  assert.equal(review.data.plan.groups.due.count,0)
  assert(review.data.plan.groups.unseen.count>0)
  await review.start(tap({mode:'unseen'}));assert.equal(review.data.round.mode,'unseen')
  const startedReview=review.data.round.id
  const item=review.data.round.item
  assert.equal(item.lesson_no,1);assert.equal(item.kind,'match')
  const wrong=item.options.find(o=>o.label!==pairs[item.prompt]);assert(wrong)
  await review.choose(tap({id:wrong.id}));assert.equal(review.data.round.feedback.correct,false)
  review.onUnload()
  reviewAgain=await open(reviewPage)
  assert.equal(reviewAgain.data.plan.groups.wrong.count,1)
  await reviewAgain.start(tap({mode:'unseen'}))
  assert.equal(reviewAgain.data.round.id,startedReview)
  assert.equal(reviewAgain.data.round.feedback.correct,false)
  await reviewAgain.next();assert(reviewAgain.data.round.item)
  assert.deepEqual(await api.get(root),map)
  await resumed.startNext();assert.equal(resumed.data.round.lesson.lesson_no,2)
 }finally{if(!p.disposed)p.onUnload();resumed?.onUnload();if(review&&!review.disposed)review.onUnload();reviewAgain?.onUnload()}
})
