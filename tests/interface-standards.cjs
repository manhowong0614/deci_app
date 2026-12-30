const test=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const dialog=require('../app/lib/learning-dialog')
const nav=require('../app/lib/student-nav')
const {presentResult}=require('../app/gameplay/shared/course-result')

function pageOf(t,route,query={},source){
  const previous={wx:global.wx,Page:global.Page,getApp:global.getApp,getCurrentPages:global.getCurrentPages}
  let page
  global.wx={getStorageSync:()=>null,showToast(){},hideKeyboard(){}}
  global.getApp=()=>({globalData:{}})
  global.getCurrentPages=()=>source?[source,page]:[page]
  global.Page=config=>{page={...config,route,data:structuredClone(config.data),
    setData(patch,cb){Object.assign(this.data,patch);cb?.()}}}
  const file=require.resolve('../app/'+route)
  delete require.cache[file]
  require(file)
  page.onLoad(query)
  t.after(()=>{if(!page.disposed&&!page.guideDisposed)page.onUnload?.();delete require.cache[file];Object.assign(global,previous)})
  return page
}

test('访客授权须主动勾选，阅读协议返回保留勾选，关闭后重新征求同意',async t=>{
  const page=pageOf(t,'pages/profile/profile')
  const signIn=t.mock.method(api,'signIn',async()=>{})
  const reload=t.mock.method(page,'reload',async()=>{})
  const change=checked=>page.changeAuthAgreement({detail:{value:checked?['agree']:[]}})
  page.openSignin()
  await page.confirmAuth()
  assert.ok(page.data.authError)
  assert.equal(signIn.mock.callCount(),0)
  change(true)
  assert.equal(page.data.authError,'')
  for(const view of ['terms','privacy']){
    page.showAuthPolicy({currentTarget:{dataset:{view}}})
    assert.equal(page.data.authPolicy,view)
    await page.confirmAuth()
    page.studentBack()
    assert.equal(page.data.authOpen,true)
    assert.equal(page.data.authAgreed,true)
    assert.equal(page.data.authPolicy,'')
  }
  page.openSignin()
  assert.equal(page.data.authAgreed,true)
  change(false)
  await page.confirmAuth()
  assert.equal(signIn.mock.callCount(),0)
  change(true)
  page.closeAuth()
  page.openSignin()
  assert.equal(page.data.authAgreed,false)
  change(true)
  await Promise.all([page.confirmAuth(),page.confirmAuth()])
  assert.deepEqual(signIn.mock.calls.map(c=>c.arguments),[[true]])
  assert.equal(reload.mock.callCount(),1)
  assert.equal(page.data.authOpen,false)
  assert.equal(page.data.authBusy,false)
})

test('首页进入游戏列表先显示同一本教材，首次同步不会重写标题或打断搜索',async t=>{
  const book={id:'a',title:'人教版英语三年级上册'}
  const page=pageOf(t,'pages/course-games/course-games',{focus:'listen'},{route:'pages/home/home',data:{courseBook:book}})
  const writes=t.mock.method(page,'setData')
  let finish
  t.mock.method(api,'get',()=>new Promise(resolve=>{finish=resolve}))
  const opening=page.onShow()
  assert.equal(page.data.studentNav.title,'教材游戏')
  assert.equal(page.data.editionTitle+page.data.volumeTitle,book.title)
  assert.equal(page.data.book,null)
  assert.equal(page.data.category,'listen')
  assert.ok(page.data.results.every(game=>game.id!=='maze'))
  page.search({detail:{value:'迷宫'}})
  finish({selected:'a',items:[book],catalogue:{book:'a',lesson:{id:1},groups:[]}})
  await opening
  assert.equal(writes.mock.calls.some(c=>['editionTitle','volumeTitle','studentNav'].some(k=>k in c.arguments[0])),false)
  assert.equal(page.data.book.id,'a')
  assert.equal(page.data.results[0].id,'maze')
  page.selectCategory({currentTarget:{dataset:{id:'listen'}}})
  assert.equal(page.data.results.length,0)
  page.searchAll()
  assert.equal(page.data.query,'迷宫')
  assert.equal(page.data.results[0].id,'maze')
})

test('从地图切换教材及访客登录过期时不沿用旧标题',async t=>{
  const source={route:'pages/course-route/course-route',data:{course:{book:{id:'a',title:'原教材'}}}}
  const page=pageOf(t,'pages/course-games/course-games',{book:'b'},source)
  assert.equal(page.data.editionTitle,'')
  t.mock.method(api,'get',async()=>({selected:'b',items:[{id:'b',title:'新教材六年级上册'}],catalogue:{book:'b',groups:[]}}))
  await page.onShow()
  assert.equal(page.data.editionTitle,'新教材')
  api.get.mock.mockImplementation(async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})})
  await page.onShow()
  assert.equal(page.data.guest,true)
  assert.equal(page.data.editionTitle+page.data.volumeTitle,'')
})

test('首页连续点击继续闯关只进一层，导航失败和返回后均可再次进入',t=>{
  const page=pageOf(t,'pages/home/classic')
  const hops=[]
  global.wx.navigateTo=opts=>hops.push(opts)
  page.setData({courseBook:{id:'a'}})
  page.continueCourse()
  page.continueCourse()
  assert.equal(hops.length,1)
  hops[0].fail()
  page.continueCourse()
  assert.equal(hops.length,2)
  nav.shown(page)
  page.continueCourse()
  assert.equal(hops.length,3)
})

test('词典先展示释义和真实例句，收藏和取消使用同一词义，重复点击不会多发请求',async t=>{
  const page=pageOf(t,'pages/dictionary/dictionary',{id:'123'})
  const detail={headword:'cat',sense_id:'dictionary.123',saved:false,gloss_zh:'猫',
    phrases:[{phrase_en:'a cat',gloss_zh:'一只猫'}],
    sentences:[{sentence_en:'A cat is here.',gloss_zh:'这里有只猫。',source_label:'教材原句',source_page:18,sense_no:1}]}
  t.mock.method(api,'get',async()=>detail)
  await page.onShow()
  assert.deepEqual(page.data.sections.map(s=>s.key),['translations','sentences','phrases'])
  assert.equal(page.data.sections[1].rows[0].page,18)
  const writes=[]
  t.mock.method(api,'put',async (path,body)=>{writes.push([path,body.saved]);return body})
  await Promise.all([page.bookmark(),page.bookmark()])
  assert.equal(page.data.detail.saved,true)
  assert.equal(detail.saved,false)
  await page.bookmark()
  assert.equal(page.data.detail.saved,false)
  assert.deepEqual(writes,[['/words/dictionary.123/bookmark',true],['/words/dictionary.123/bookmark',false]])
  api.put.mock.mockImplementation(async()=>{throw Error('网络不可用')})
  await page.bookmark()
  assert.equal(page.data.detail.saved,false)
  assert.equal(page.data.savingWord,false)
  assert.equal(page.data.bookmarkError,'网络不可用')
})

test('教材名称保留版本和册次，分类和搜索不会重置进度',async t=>{
  const page=pageOf(t,'pages/course-games/course-games')
  t.mock.method(api,'get',async()=>({selected:'a',items:[{id:'a',title:'外研社英语（三年级起点）三年级上册'}],
    catalogue:{book:'a',lesson:{id:'l'},groups:[],run:{game:'maze',status:'active',mode:'formal'}}}))
  await page.onShow()
  assert.equal(page.data.volumeTitle,'三年级上册')
  assert.equal(page.data.editionTitle,'外研社英语（三年级起点）')
  page.search({detail:{value:'迷宫'}})
  assert.equal(page.data.results[0].active,true)
  assert.equal(page.data.results[0].label,'继续上次')
})

test('重玩确认先于题目提示关闭，重复弹出被拒绝，退出页面取消未完成的确认',async t=>{
  const page=pageOf(t,'gameplay/writing-desk/writing-desk',{game:'maze',mission:'1',direct:'1',book:'a',lesson:'1'})
  await page.initialLoad
  page.setData({gameTip:'再想想',loading:false})
  const prompt=dialog.show({title:'确认重玩',content:'回到第一题'})
  assert.ok(page.data.learningDialog)
  assert.equal(await dialog.show({title:'重复'}),false)
  nav.back(page)
  assert.equal(await prompt,false)
  assert.equal(page.data.gameTip,'再想想')
  nav.back(page)
  assert.equal(page.data.gameTip,'')
  const closed=dialog.show({title:'确认重玩'})
  page.onUnload()
  assert.equal(await closed,false)
})

test('昵称表单保留超长输入供修改，确认只提交一次',async t=>{
  const page=pageOf(t,'pages/settings/settings')
  const done=dialog.show({title:'修改昵称',content:'小得',editable:true})
  page.inputDialog({detail:{value:'太'.repeat(31)}})
  page.acceptDialog()
  assert.equal(page.data.dialogError,'昵称最多 30 个字')
  page.inputDialog({detail:{value:' 小星 '}})
  page.acceptDialog()
  page.dismissDialog()
  assert.equal(await done,'小星')
  assert.equal(page.data.learningDialog,null)
})

test('首通、首答全对、整单元通关和自主对照分别展示，订正和四舍五入不会算作全对',()=>{
  const run={game:'maze',mode:'formal',status:'passed',lesson:{unit_no:3,lesson_no:6},total:8,correct:8}
  const result=(extra={},patch={})=>presentResult({...run,...patch,result:{lesson_passed:true,...extra}})
  assert.equal(result().outcome,'perfect')
  assert.equal(result({corrected:1}).outcome,'first')
  assert.equal(result({answers_correct:200,answers_total:201}).outcome,'first')
  assert.equal(result({unit_complete:true,unit_stars:2}).outcome,'unit')
  assert.equal(result({lesson_passed:false},{status:'failed'}).outcome,'retry')
  assert.equal(result({lesson_passed:false},{game:'postcard',mode:'practice'}).outcome,'compare')
  assert.equal(result({lesson_passed:false},{mode:'practice'}).outcome,'practice')
})
