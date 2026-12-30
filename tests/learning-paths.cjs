const {test}=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const books=require('../app/lib/course-books')

function load(t,route,query={}){
  let page
  const before={wx:global.wx,Page:global.Page}
  global.wx={getStorageSync:()=>null,pageScrollTo(){}}
  global.Page=definition=>{page={...definition,route,data:structuredClone(definition.data),
    setData(p,cb){Object.assign(this.data,p);cb?.()}}}
  const file='../app/'+route
  delete require.cache[require.resolve(file)]
  require(file)
  t.after(()=>{page.onUnload?.();Object.assign(global,before)})
  page.onLoad(query)
  return page
}
const tap=id=>({currentTarget:{dataset:{id}}})

test('教材原句只展开所点的词条，再次点击收起',t=>{
  const page=load(t,'pages/course-content/course-content',{book:'test'})
  page.toggleExamples(tap('one'))
  assert.equal(page.data.expandedWord,'one')
  page.toggleExamples(tap('two'))
  assert.equal(page.data.expandedWord,'two')
  page.toggleExamples(tap('two'))
  assert.equal(page.data.expandedWord,'')
})

test('拼读保留 I 和缩写的首字母大小写，撇号没有独立发音按钮',t=>{
  const before=global.wx
  global.wx={getExtConfigSync:()=>null}
  t.after(()=>{global.wx=before})
  const text=require('../app/phonics/textbook')
  const data={book:'demo',units:[],rules:{other:'特殊拼读'},sounds:{ai:{ipa:'aɪ'},m:{ipa:'m'}},
    items:[{word:"i'm",surface:"I'm",zh:'我是',audio:'/deci/v1/course-preview/media/demo',parts:[
      {letter:'i',phones:['ai'],rule:'other'},{letter:"'m",phones:['m'],rule:'other'}]}]}
  const book=text.makeBook(data,'demo')
  assert.equal(book.items[0].word,"I'm")
  assert.deepEqual(text.question(book,0,'spell').pieces,['I',"'m"])
  data.items=[{...data.items[0],word:'wi-fi',surface:'Wi-Fi',parts:[
    {letter:'wi-',phones:['ai'],rule:'other',positions:[0,1,2]},
    {letter:'fi',phones:['ai'],rule:'other',positions:[3,4]}]}]
  assert.deepEqual(text.makeBook(data,'demo').items[0].parts.map(p=>p.letter),['Wi-','Fi'])
})

test('小得等首页和图片就绪后只自动问好一次，连点不叠加，离开时停止',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const page=load(t,'pages/home/classic')
  page.mascotLoaded()
  assert.equal(page.data.mascotAction,'')
  page.syncLobby()
  assert.equal(page.data.mascotAction,'hello')
  t.mock.timers.tick(1500)
  page.greetMascot()
  t.mock.timers.tick(700)
  assert.equal(page.data.mascotAction,'')
  page.mascotLoaded()
  page.syncLobby()
  assert.equal(page.data.mascotAction,'')
  page.greetMascot()
  assert.equal(page.data.mascotAction,'chase')
  page.onHide()
  assert.equal(page.data.mascotAction,'')
  page.mascotLoaded()
  page.greetMascot()
  assert.equal(page.data.mascotAction,'')
})

for(const [mode,title] of [['full','图片晚到时补播'],['quiet','减少动效时仅点击回应'],['editing','编辑布局时不打扰']]){
  test('小得问好在'+title,t=>{
    const page=load(t,'pages/home/classic')
    page.setData({motion:mode==='quiet'?'quiet':'full',layoutEditing:mode==='editing'})
    page.syncLobby()
    assert.equal(page.data.mascotAction,'')
    page.mascotLoaded()
    assert.equal(page.data.mascotAction,mode==='full'?'hello':'')
    page.greetMascot()
    assert.equal(page.data.mascotAction,mode==='editing'?'':'hello')
    page.mascotFallback()
    assert.equal(page.data.mascotAction,'')
    assert.equal(page.data.mascotArt,'')
    page.pawAtlasFallback()
    assert.equal(page.data.pawAtlas,'')
  })
}

test('互动可打断闲时动作，打盹和追蝴蝶等反应按次切换，始终保留学习进度',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  t.mock.method(Math,'random',()=>0)
  const page=load(t,'pages/home/classic')
  const progress={total:8,done:5,left:3}
  page.setData({courseProgress:progress})
  page.syncLobby()
  page.mascotLoaded()
  t.mock.timers.tick(2200)
  page.openMore()
  t.mock.timers.tick(6500)
  assert.equal(page.data.mascotAction,'')
  page.closeMore()
  t.mock.timers.tick(6500)
  assert.equal(page.data.mascotAction,'read')
  for(const pose of ['chase','wink','hello','read','nap']){
    page.greetMascot()
    assert.equal(page.data.mascotAction,pose)
    const duration=page.data.mascotDuration
    assert.ok(duration>0)
    t.mock.timers.tick(duration)
    assert.equal(page.data.mascotAction,'')
  }
  page.onHide()
  t.mock.timers.tick(60000)
  assert.equal(page.mascotTimer,null)
  assert.equal(page.data.mascotAction,'')
  assert.deepEqual(page.data.courseProgress,progress)
})

function nightHome(t,hour,minute=0,second=0){
  const now=new Date(2026,11,18,hour,minute,second).getTime()
  t.mock.timers.enable({apis:['Date','setTimeout'],now})
  const page=load(t,'pages/home/classic'),storage=new Map()
  wx.getStorageSync=k=>storage.get(k)
  wx.setStorageSync=(k,v)=>storage.set(k,v)
  page.appearanceVisible=true
  page.setData({loading:false})
  return page
}

test('首页在本地 21 点问好，取消后跨午夜和重新进入均不重弹，下一晚重新提示',t=>{
  const page=nightHome(t,20,59,59)
  page.syncLobby()
  t.mock.timers.tick(999)
  assert.equal(page.data.nightGreeting,'')
  t.mock.timers.tick(1)
  assert.match(page.data.nightGreeting,/夜深/)
  assert.equal(page.data.nightPrompt,false)
  t.mock.timers.tick(2200)
  assert.equal(page.data.nightPrompt,true)
  assert.equal(page.data.night,false)
  page.studentBack()
  assert.equal(page.data.nightPrompt,false)
  assert.equal(page.data.light,'day')
  page.onHide()
  assert.equal(page.nightTimer,null)
  t.mock.timers.tick(4*3600000)
  page.lastNight=undefined
  page.appearanceVisible=true
  page.syncLobby()
  t.mock.timers.tick(3000)
  assert.equal(page.data.nightPrompt,false)
  t.mock.timers.tick(20*3600000)
  t.mock.timers.tick(2200)
  assert.equal(page.data.nightPrompt,true)
})

test('夜晚问候避开其他弹层、退出首页时停止，夜晚模式只问好，清晨不弹窗',t=>{
  const page=nightHome(t,5,59,40)
  page.setData({authOpen:true})
  page.syncLobby()
  t.mock.timers.tick(3000)
  assert.equal(page.data.nightGreeting,'')
  page.closeAuth()
  t.mock.timers.tick(2000)
  assert(page.data.nightGreeting)
  page.onHide()
  t.mock.timers.tick(3000)
  assert.equal(page.data.nightPrompt,false)
  page.appearanceVisible=true
  page.setData({night:true,light:'night'})
  page.syncLobby()
  assert(page.data.nightGreeting)
  t.mock.timers.tick(2200)
  assert.equal(page.data.nightGreeting,'')
  assert.equal(page.data.nightPrompt,false)
  t.mock.timers.tick(10000)
  page.setData({night:false,light:'day'})
  page.syncLobby()
  t.mock.timers.tick(3000)
  assert.equal(page.data.nightGreeting,'')
  assert.equal(page.data.nightPrompt,false)
})

test('游客可在首页开启夜晚模式、从设置切回白天，保留原有动效且不发账号请求',async t=>{
  const page=nightHome(t,21)
  const put=t.mock.method(api,'put',async()=>{throw Error('unexpected request')})
  page.setData({motion:'quiet',freeLayout:true})
  page.syncLobby()
  t.mock.timers.tick(2200)
  await page.enableNight()
  assert.equal(page.data.nightPrompt,false)
  assert.equal(page.data.night,true)
  assert.equal(wx.getStorageSync('deci.ui.appearance').motion,'quiet')
  const local=wx,settings=load(t,'pages/settings/settings')
  global.wx=local
  settings.onLoad({})
  settings.setData({me:null})
  assert.equal(settings.data.night,true)
  await settings.look({currentTarget:{dataset:{field:'light',value:'day'}}})
  assert.equal(wx.getStorageSync('deci.ui.appearance').light,'day')
  assert.equal(put.mock.callCount(),0)
})

test('夜晚模式切换沿用账号设置，保存失败可重试，连续点击只提交一次',async t=>{
  const page=nightHome(t,23)
  const saves=[],before=global.getApp
  global.getApp=()=>({globalData:{}})
  t.after(()=>{global.getApp=before})
  t.mock.method(api,'get',async url=>url==='/me'?{learner_id:8,preferences:{light:'day',motion:'quiet'}}:{})
  t.mock.method(books,'current',async()=>null)
  t.mock.method(api,'put',(url,prefs)=>new Promise((resolve,reject)=>saves.push({url,prefs,resolve,reject})))
  await page.onShow()
  t.mock.timers.tick(2200)
  const first=page.enableNight()
  await page.enableNight()
  page.dismissNightPrompt()
  assert.equal(saves.length,1)
  assert.equal(saves[0].url,'/me/preferences')
  assert.deepEqual(saves[0].prefs,{theme:page.data.themeId,light:'night',motion:'quiet'})
  saves[0].reject(Error('offline'))
  await first
  assert.equal(page.data.nightPrompt,true)
  assert.equal(page.data.nightError,true)
  assert.equal(page.data.night,false)
  const retry=page.enableNight()
  saves[1].resolve(saves[1].prefs)
  await retry
  assert.equal(page.data.night,true)
  assert.equal(page.data.nightPrompt,false)
  assert.equal(wx.getStorageSync('deci.ui.appearance').light,'night')
})

test('教材同步失败时首页保留本账号进度，重试恢复且不串到其他账号',async t=>{
  const before=global.getApp
  global.getApp=()=>({globalData:{}})
  t.after(()=>{global.getApp=before})
  let learner=8,online=true,reads=0
  const course={id:'a',title:'课本',progress:{label:'Unit 1',done:2,total:4,started:true}}
  t.mock.method(api,'get',async path=>{
    if(path==='/me')return {learner_id:learner,preferences:{motion:'quiet'},balance:10}
    if(path==='/books')return {items:[]}
    return {}
  })
  t.mock.method(books,'current',async()=>{
    reads++
    if(!online)throw Error('network failure')
    return course
  })
  const page=load(t,'pages/home/classic')
  wx.setStorageSync=()=>{}
  await page.onShow()
  assert.equal(page.data.courseProgress.percent,50)
  online=false
  await page.onShow()
  assert(page.data.courseSyncError)
  assert.equal(page.data.courseBook.id,'a')
  learner++
  await page.onShow()
  assert.equal(page.data.courseBook,null)
  assert.equal(page.data.courseProgress,null)
  online=true
  await Promise.all([page.retryHome(),page.retryHome()])
  assert.equal(reads,4)
  assert(!page.data.courseSyncError&&!page.data.pageError&&!page.data.refreshError)
  assert.equal(page.data.courseProgress.left,2)
  const {cardTop,cardHeight,slots,playHeight}=page.lobbyViewport
  assert.ok(cardHeight>=playHeight+44+26)
  assert.ok(cardTop+cardHeight<slots[8].y)
  assert.match(page.data.playStyle,new RegExp('height:'+cardHeight+'px'))
})

test('游客可直接进入学生版，切换家长版先登录，取消后仍留在选择页',async t=>{
  const before=global.getApp
  global.getApp=()=>({globalData:{}})
  t.after(()=>{global.getApp=before})
  t.mock.method(api,'get',async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})})
  const picker=load(t,'pages/family/versions')
  let url=''
  wx.reLaunch=o=>{url=o.url}
  await picker.onShow()
  assert.equal(picker.data.current,'child')
  assert.equal(picker.data.me,null)
  await picker.choose(tap('parent'))
  assert.equal(picker.data.authOpen,true)
  picker.closeAuth()
  assert.equal(picker.data.current,'child')
  assert.equal(url,'')
  await picker.choose(tap('child'))
  assert.equal(url,'/pages/home/home')
})

test('本机按账号记住常用版本，首页恢复家长版，不把推荐链接当成切换',async t=>{
  const versions=require('../app/lib/versions')
  const saved=new Map()
  let url
  const stubs={
    getStorageSync:key=>saved.get(key),setStorageSync:(key,v)=>saved.set(key,v),
    reLaunch:o=>{url=o.url}
  }
  const app=global.getApp
  global.getApp=()=>({globalData:{}})
  t.after(()=>{global.getApp=app})
  const me={learner_id:9,preferences:{theme:'green',motion:'quiet'}}
  t.mock.method(api,'get',async path=>{assert.equal(path,'/me');return me})
  const picker=load(t,'pages/family/versions')
  Object.assign(wx,stubs)
  await picker.onShow()
  assert.equal(picker.data.current,'child')
  await picker.choose(tap('parent'))
  assert.equal(url,'/pages/family/family?workspace=1&tab=parent')
  assert.equal(versions.preference(9),'parent')
  assert.equal(versions.preference(10),'child')
  url=''
  const home=load(t,'pages/home/classic')
  Object.assign(wx,stubs)
  await home.onShow()
  assert.equal(url,versions.url('parent'))
  assert.equal(home.data.leavingHome,true)
  const shared=load(t,'pages/family/family',{recommend:'a'.repeat(32)})
  Object.assign(wx,stubs)
  assert.equal(shared.data.workspace,false)
  assert.equal(versions.preference(9),'parent')
  assert.deepEqual(picker.data.versions.map(o=>o.id),['child','parent'])
  url=''
  versions.choose(9,'teacher')
  assert.equal(url,'')
  assert.equal(versions.preference(9),'parent')
  saved.set('deci.startVersion.9','teacher')
  assert.equal(versions.preference(9),'child')
  assert.equal(versions.url('teacher'),'/pages/home/home')
  shared.onLoad({tab:'teacher',workspace:'1'})
  assert.equal(url,'/pages/home/home')
  assert.equal(shared.data.tab,'child')
  assert.equal(shared.data.workspace,false)
  url=''
  versions.choose(9,'child')
  assert.equal(url,'/pages/home/home')
})

test('特权中心按孩子加载，亲子卡只重练未记住的词，离开后清空',async t=>{
  const benefits={practice:[4,6],direct:[4,6],checkpoint:[5,10],checkin:[3,6],frame:'极光光环'}
  let enabled=true
  t.mock.method(api,'get',async(path,params)=>{
    assert.equal(path,'/me/privileges')
    assert.deepEqual(params,{child:'5'})
    return {guardian:true,learner_id:5,plus:enabled,member_until:10000,server_time:100,benefits,
      cards:enabled?[{en:'ear',zh:'耳朵',weak:true},{en:'sky',zh:'天空',weak:false}]:[]}
  })
  const p=load(t,'pages/mall/privileges',{child:'5',focus:'coach'})
  const post=t.mock.method(api,'post',()=>assert.fail('自评不能改变成绩'))
  await p.onShow()
  assert.equal(p.data.items.length,7)
  assert.equal(p.data.card.en,'ear')
  p.answer(tap('next'))
  assert.equal(p.data.position,0)
  p.reveal()
  p.answer({currentTarget:{dataset:{retry:'yes'}}})
  p.reveal()
  p.answer(tap('next'))
  assert.equal(p.data.remaining,1)
  p.again()
  assert.equal(p.data.count,1)
  assert.equal(p.data.card.en,'ear')
  p.select(tap('practice'))
  assert.equal(p.data.active.plus,'每日 6 次')
  wx.navigateTo=()=>assert.fail('家长不能代替孩子闯关')
  p.use()
  p.onHide()
  assert.equal(p.data.card,null)
  assert.equal(p.cards.length,0)
  enabled=false
  await p.onShow()
  assert.equal(p.data.plus,false)
  assert.equal(p.data.card,null)
  assert.equal(post.mock.callCount(),0)
})

test('家长切换孩子、调整目标和撤回调研，刷新授权失败时不残留另一位孩子的记录',async t=>{
  const links=[2,3].map(child=>({id:'link'+child,child,parent:1,peer:child,state:'approved'}))
  let goal=4,budget=null,denied=false
  t.mock.method(api,'get',async(path,q)=>{
    if(path==='/family')return {id:1,links,study:{active:0,days:[]}}
    assert.equal(path,'/family/report')
    if(denied)throw new Error('已解除绑定')
    return {id:q.child,budget,budgets:[{id:'free',label:'只考虑免费'}],offers:[],
      study:{active:q.child,previous_active:2,goal,days:[{day:'2026-12-01',observed:4}]}}
  })
  t.mock.method(api,'post',async(path,b)=>{
    assert.equal(b.child,3)
    if(path==='/family/goal')goal=b.days
    else {assert.equal(path,'/family/interest');budget=b.budget==='withdraw'?null:b.budget}
  })
  const p=load(t,'pages/family/family',{tab:'parent'})
  wx.showActionSheet=o=>o.success({tapIndex:0})
  wx.showModal=o=>o.success({confirm:true})
  wx.showToast=()=>{}
  await p.onShow()
  assert.equal(p.data.report.id,2)
  await p.select(tap(3))
  assert.equal(p.data.report.id,3)
  assert.equal(p.data.progress.days[0].height,48)
  await p.goal(tap(5))
  assert.equal(p.data.progress.goal,5)
  await p.interest(tap('budget'))
  assert.equal(p.data.report.budget,'free')
  await p.interest({currentTarget:{dataset:{withdraw:'yes'}}})
  assert.equal(p.data.report.budget,null)
  denied=true
  await p.refresh()
  assert.equal(p.data.progress,null)
  assert.equal(p.data.report,null)
  assert.match(p.data.pageError,/解除绑定/)
})

test('打开教师分享链接需要主动接受，分享信息不包含孩子数据',async t=>{
  const code='a'.repeat(32)
  const p=load(t,'pages/family/family',{recommend:code,focus:'listen'})
  let joined=false
  t.mock.method(api,'get',async()=>({joined,code:null,accepted:0,activated:null}))
  const accept=t.mock.method(api,'post',async(path,body)=>{
    assert.equal(path,'/teaching/accept')
    assert.deepEqual(body,{code})
    joined=true
  })
  await p.onShow()
  assert.equal(accept.mock.callCount(),0)
  assert.equal(p.data.tab,'teacher')
  assert.equal(p.onShareAppMessage().path,'/pages/home/home')
  await p.accept()
  assert(p.data.teacher.joined)
  assert.equal(p.data.invite,'')
  let url
  wx.navigateTo=o=>{url=o.url}
  p.practice()
  assert.equal(url,'/pages/course-games/course-games?focus=listen')
  const games=load(t,'pages/course-games/course-games',{track:'free',focus:'listen'})
  assert.equal(games.data.category,'listen')
})

test('家庭验收先确认再下单，模拟支付后刷新记录',async t=>{
  const p=load(t,'pages/family/orders',{child:'2'})
  let approved=false,orders=[]
  wx.showModal=o=>o.success({confirm:approved})
  wx.showToast=()=>{}
  t.mock.method(api,'get',async path=>path==='/family/orders'?{sales:false,sandbox:true,orders}:
    {id:2,nickname:'测试账号',offers:[{id:'month',label:'30 天',amount:1900}]})
  const post=t.mock.method(api,'post',async(path,body)=>{
    if(path==='/family/orders'){
      assert.deepEqual(body,{child:2,amount:1900,plan:'month'})
      orders=[{id:'receipt',status:'pending',created:1000,expires:1900,amount:1900,days:30,child:2}]
    }else{
      assert.deepEqual(body,{order:'receipt',action:'simulate'})
      orders[0].status='paid'
    }
    return orders[0]
  })
  await p.onShow()
  await p.create(tap('month'))
  assert.equal(post.mock.callCount(),0)
  approved=true
  await p.create(tap('month'))
  assert.equal(p.data.orders[0].status,'pending')
  await p.act({currentTarget:{dataset:{id:'receipt',action:'simulate'}}})
  assert.equal(p.data.orders[0].status,'paid')
})

test('家长确认学员后才核销邀请码，成功后清空输入并刷新会员权益',async t=>{
  let until=0,approved=false,confirmation
  t.mock.method(api,'get',async path=>{
    assert.equal(path,'/me')
    return {learner_id:32,member_until:until,server_time:1000,trial_used:!!until}
  })
  const post=t.mock.method(api,'post',async(path,body)=>{
    assert.equal(path,'/me/member-code')
    assert.deepEqual(body,{code:'ABCDEF234567'})
    until=1000+30*86400
    return {member_until:until,days:30}
  })
  const p=load(t,'pages/mall/detail',{view:'plus',from:'practice'})
  global.wx.showModal=o=>{confirmation=o.content;o.success?.({confirm:approved})}
  await p.onShow()
  assert.equal(p.data.plus,false)
  p.toggleCode()
  p.typeCode({detail:{value:'abcdef-234567'}})
  await p.redeemCode()
  assert.match(confirmation,/#32/)
  assert.equal(post.mock.callCount(),0)
  approved=true
  await p.redeemCode()
  assert.equal(post.mock.callCount(),1)
  assert.equal(p.data.plus,true)
  assert.equal(p.data.days,30)
  assert.equal(p.data.inviteCode,'')
  assert.equal(p.data.codeOpen,false)
  assert.equal(p.data.memberHint,'')
})

test('只推荐可练的客观题，有未结束的练习先续玩，用完次数可回到当前教材免费复习',async t=>{
  const p=load(t,'pages/course-games/course-games',{track:'free'})
  const mission={can_review:true,lesson:{id:'first'},ready:true,groups:[
    {id:'recognize',label:'识词',games:[{id:'match',practice_left:2}]},
    {id:'listen',label:'听力',games:[{id:'fireworks',practice_left:0},{id:'courier',practice_left:4,advances:true}]},
    {id:'speak',label:'口语',games:[{id:'radio',practice_left:3,comparison:true}]}
  ],recommendations:[{skill:'speak',correct:0,total:5},{skill:'listen',correct:2,total:5}]}
  const book={id:'my-book'}
  p.setData(p.withFilters(mission,{book}))
  assert.equal(p.data.results[0].id,'courier')
  assert.match(p.data.results[0].reason,/2\/5/)
  assert.equal(p.data.results.filter(g=>g.recommended).length,1)
  mission.run={game:'match',status:'active',mode:'practice',lesson:mission.lesson}
  p.setData(p.withFilters(mission,{book}))
  assert.equal(p.data.results[0].id,'match')
  let url
  wx.navigateTo=options=>{url=options.url}
  await p.pick(tap('fireworks'))
  assert.equal(url,'/pages/mall/detail?view=plus&from=practice')
  await p.continueFree(tap('fireworks'))
  assert.equal(url,'/pages/course-review/course-review?book=my-book')
  mission.can_review=false
  p.setData(p.withFilters(mission,{book}))
  p.search({detail:{value:'烟花'}})
  await p.continueFree(tap('fireworks'))
  assert.equal(p.data.query,'')
  assert.equal(p.data.results[0].id,'match')
})

test('两种旧入口都显示同一局，带次数耗尽状态仍可续玩',async t=>{
  const active={game:'match',lesson:{id:'first'},charged:true,status:'active'}
  const mission={lesson:active.lesson,ready:true,run:{...active,mode:'formal'},
    groups:[{required:true,label:'认词',games:[{id:'match',remaining:0,advances:true}]}]}
  const post=t.mock.method(api,'post',()=>assert.fail('展示列表不应开局'))
  for(const track of ['lesson','free']){
    const p=load(t,'pages/course-games/course-games',{track})
    p.setData(p.withFilters(mission,{book:{id:'book'}}))
    assert.equal(p.data.results[0].mode,'learn')
    assert(p.data.results[0].active&&p.data.results[0].allowed)
    assert(!p.data.results[0].quotaBlocked)
  }
  assert.equal(post.mock.callCount(),0)
})

test('统一入口搜索全部游戏，明确区分可过关题和跨单元巩固题',t=>{
  const p=load(t,'pages/course-games/course-games',{track:'lesson'})
  const mission={ready:true,groups:[{games:[{id:'match',remaining:2,advances:true}]},
    {label:'听力',games:[{id:'courier',remaining:4,book_practice:true,advances:false},
      {id:'fireworks',remaining:3,unit_practice:true,advances:false}]}]}
  p.setData(p.withFilters(mission,{}))
  assert.equal(p.data.results.length,29)
  assert.equal(p.data.results.find(g=>g.id==='courier').label,'全册巩固')
  const practice=p.data.results.find(g=>g.id==='fireworks')
  assert.equal(practice.label,'本单元巩固')
  assert.equal(practice.advances,false)
  p.search({detail:{value:'消消乐'}})
  assert.equal(p.data.results.length,1)
  assert.equal(p.data.results[0].id,'match')
  assert.equal(p.data.results[0].label,'达标过关')
})

test('当日榜随换日更新，显式查看旧榜时保留日期，回到今日重置年级',async t=>{
  let day='2026-12-31',grade=3
  t.mock.method(api,'get',async(path,params)=>{
    if(path==='/daily')return {day,month:day.slice(0,7),grade,state:'ready',server_now_ms:1,refresh_at_ms:86400001}
    assert.equal(path,'/daily/boards')
    return {...params,calendar:[],items:[],state:'provisional'}
  })
  const p=load(t,'pages/daily/daily',{view:'leaderboard'})
  await p.onShow()
  assert.equal(p.data.board.day,day)
  day='2027-01-01'
  await p.refreshIssue()
  assert.equal(p.data.board.day,day)
  await p.boardDay({detail:{value:'2026-12-30'}})
  await p.boardGrade({detail:{value:'6'}})
  day='2027-01-02';grade=4
  await p.refreshIssue()
  assert.equal(p.data.board.day,'2026-12-30')
  assert.equal(p.data.board.grade,7)
  await p.todayBoard()
  assert.equal(p.data.board.day,day)
  assert.equal(p.data.board.grade,4)
  assert.equal(p.data.board.scope,'day')
})

test('跨日确认开局不能误用新一天的参赛机会',async t=>{
  const p=load(t,'pages/daily/daily')
  let day='2026-12-14',message
  global.wx.showModal=o=>{message=o.content}
  t.mock.method(api,'get',async()=>({day,grade:3,state:'ready',audio:[]}))
  const post=t.mock.method(api,'post',()=>assert.fail('日期变化后必须先确认'))
  await p.onShow()
  day='2026-12-15'
  await p.start(true)
  assert.match(message,/未消耗机会/)
  assert.equal(p.data.home.day,day)
  assert.equal(post.mock.callCount(),0)
})

test('复习先恢复未完一组，换教材后清除旧课次，空清单不会展示无效按钮',async t=>{
  const p=load(t,'pages/course-review/course-review',{book:'a',lesson_id:'unit%3A1',lesson_no:'1'})
  let selected='a'
  t.mock.method(books,'shelf',async()=>({selected,items:[{id:'a'},{id:'b'}]}))
  t.mock.method(api,'get',async(path,scope)=>{
    if(selected==='a'){
      assert.equal(scope.lesson_id,'unit:1')
      return {groups:{wrong:{count:3},due:{count:2},unseen:{count:1,active:{id:'active'}}}}
    }
    assert.equal(path,'/course-route/b/review')
    assert.deepEqual(scope,{})
    return {groups:{wrong:{count:0},due:{count:0},unseen:{count:0}}}
  })
  await p.onShow()
  assert.deepEqual(p.data.cards.map(card=>card.id),['unseen','wrong','due'])
  selected='b'
  await p.onShow()
  assert.equal(p.data.book.id,'b')
  assert.equal(p.data.lessonNo,0)
  assert.equal(p.data.cards.length,0)
})

test('学习优先首页按当前账号和教材汇总拼读词，忽略旧请求和重复单词',async t=>{
  const page=load(t,'pages/home/classic')
  const key=require('../app/lib/phonics-progress-key')
  const saved=new Map([[key(8,'first'),['cat','bat']],[key(9,'second'),['cake']],[key(null,'second'),['me','you']]])
  wx.getStorageSync=k=>saved.get(k)
  page.appearanceVisible=true
  const pending=[]
  t.mock.method(api,'get',url=>new Promise(resolve=>pending.push({url,resolve})))
  page.setData({courseBook:{id:'first'},me:{learner_id:8}})
  page.sequence=1
  const before=page.refreshPhonics()
  assert.equal(page.data.phonicsSeen,2)
  page.sequence++
  page.setData({courseBook:{id:'second'},me:{learner_id:9}})
  const after=page.refreshPhonics()
  assert.equal(page.data.phonicsSeen,1)
  assert.equal(pending[1].url,'/me/phonics/second')
  pending[1].resolve({learner_id:9,words:['cake','ball','sky']})
  await after
  pending[0].resolve({learner_id:8,words:['cat']})
  await before
  assert.equal(page.data.phonicsSeen,3)
  page.setData({me:null})
  await page.refreshPhonics()
  assert.equal(page.data.phonicsSeen,2)
  assert.equal(pending.length,2)
  page.setData({courseBook:null})
  await page.refreshPhonics()
  assert.equal(page.data.phonicsSeen,0)
})

test('首页常用入口和更多弹层保留原有去向，返回关闭弹层，长按编辑可恢复默认',t=>{
  const page=load(t,'pages/home/classic')
  assert.equal(page.data.quickActions[0].title,'快查单词')
  assert.equal(page.data.lobbyEntries.find(e=>e.id==='dictionary').title,'快查单词')
  assert.deepEqual(page.data.quickActions.map(x=>x.id),['dictionary','daily','garden'])
  assert.deepEqual(page.data.dockActions.map(x=>x.id),['shop','tools','profile'])
  assert.deepEqual(page.data.moreActions.map(x=>x.id),['checkin','gift','share','records'])
  assert.equal(page.data.freeLayout,false)
  page.openMore()
  assert.equal(page.data.moreOpen,true)
  page.studentBack()
  assert.equal(page.data.moreOpen,false)
  for(const entry of [...page.data.quickActions,...page.data.dockActions,...page.data.moreActions]){
    if(page.data.moreActions.includes(entry))page.openMore()
    const fn=t.mock.method(page,entry.action,()=>{})
    page.tapLobbyEntry(tap(entry.id))
    assert.equal(fn.mock.calls.length,1,entry.id)
    assert.equal(page.data.moreOpen,false)
  }
  let stored
  wx.setStorageSync=(k,v)=>{stored=v}
  wx.showToast=()=>{}
  page.beginLayoutEdit(tap('garden'))
  const touch=x=>({...tap('garden'),touches:[{clientX:x,clientY:128}]})
  page.beginLobbyDrag(touch(12))
  page.endLobbyDrag()
  page.beginLobbyDrag(touch(12))
  page.moveLobbyIcon(touch(49))
  page.endLobbyDrag()
  page.finishLayoutEdit()
  assert.equal(page.data.freeLayout,true)
  assert.ok(stored.positions.garden.free)
  page.beginLayoutEdit()
  page.restoreLobbyLayout()
  page.finishLayoutEdit()
  assert.equal(page.data.freeLayout,false)
  assert.equal(stored.positions.garden.free,false)
})

test('首页跨屏和自由排列保留相同入口，只有点击更多才展示四项次级功能',t=>{
  const page=load(t,'pages/home/classic')
  const hidden=['checkin','gift','share','records']
  const visible=['dictionary','daily','garden','more','phonics','review','shop','tools','profile'].sort()
  page.setData({lottery:{can_draw:true},checkIn:{state:'ready'}})
  for(const custom of [false,true]){
    if(custom)page.lobbyPositions.garden={x:.03,y:.07,free:true}
    for(const [windowWidth,windowHeight] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,1366],[360,640]]){
      page.onResize({size:{windowWidth,windowHeight}})
      assert.equal(page.data.freeLayout,custom)
      assert.equal(page.data.moreOpen,false)
      const {quickActions,dockActions,lobbyEntries,moreActions}=page.data
      assert.deepEqual(lobbyEntries.map(e=>e.id).sort(),visible)
      assert.deepEqual([...quickActions,...dockActions].map(e=>e.id).concat('more','phonics','review').sort(),visible)
      assert.deepEqual(moreActions.map(e=>e.id),hidden)
      if(custom)page.tapLobbyEntry(tap('more'))
      else page.openMore()
      assert.equal(page.data.moreOpen,true)
      page.studentBack()
      assert.equal(page.data.moreOpen,false)
    }
  }
  page.beginLayoutEdit()
  page.tapLobbyEntry(tap('more'))
  assert.equal(page.data.moreOpen,false)
  const before=structuredClone(page.lobbyPositions)
  const origin=page.data.lobbyEntries.find(e=>e.id==='more')
  const touch=(x,y)=>({...tap('more'),touches:[{clientX:x,clientY:y}]})
  page.beginLobbyDrag(touch(origin.x,origin.y))
  page.moveLobbyIcon(touch(90,page.lobbyViewport.cardTop))
  assert.equal(page.data.dragOverlap,true)
  page.endLobbyDrag()
  assert.deepEqual(page.lobbyPositions,before)
})

test('合作人计划保留原申请协议，多选渠道，避免重复提交，受理后清空联系方式',async t=>{
  const p=load(t,'pages/account/account',{view:'partner'})
  assert.equal(p.data.title,'合作人计划')
  assert.ok(p.data.newService)
  p.toggleProgram()
  p.toggleTerms()
  assert.equal(p.data.termsOpen,true)
  p.agreement({currentTarget:{dataset:{key:'adult'}}})
  p.agreement({currentTarget:{dataset:{key:'terms'}}})
  p.setData({plan:{name:' 申请人 ',wechat:' demo ',note:' 教育内容 '},selectedChannels:{education:true,other:true}})
  let done
  const post=t.mock.method(api,'post',()=>new Promise(resolve=>{done=resolve}))
  const sent=p.send()
  assert.ok(p.data.submitting)
  await p.send()
  assert.equal(post.mock.calls.length,1)
  assert.deepEqual(post.mock.calls[0].arguments,['/me/support',{kind:'partner',plan:{name:'申请人',wechat:'demo',note:'教育内容',adult:true,terms:'deci-partner-1',channels:['education','other']}}])
  done({status:'received',id:108})
  await sent
  assert.equal(p.data.receipt.id,108)
  assert.deepEqual(p.data.plan,{})
  assert.equal(p.data.terms,false)
  assert.equal(p.data.adult,false)
  assert.equal(p.data.submitting,false)
})
