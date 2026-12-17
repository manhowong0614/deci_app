const {test}=require('node:test')
const assert=require('node:assert/strict')
const manifest=require('../app/app.json')
const nav=require('../app/lib/student-nav')
const api=require('../app/lib/api')
const mall='pages/mall/mall',detail='pages/mall/detail',home='pages/home/home'
const event=id=>({currentTarget:{dataset:{id}}})

function device(t){
  const saved={Page:global.Page,wx:global.wx,getCurrentPages:global.getCurrentPages}
  const stack=[],calls=[],messages=[]
  global.getCurrentPages=()=>stack.slice()
  global.wx={getStorageSync:()=>null,setStorageSync(){},pageScrollTo(){},showToast:o=>messages.push(o.title)}
  for(const action of ['navigateTo','navigateBack','switchTab','redirectTo']){
    wx[action]=options=>calls.push({action,...options})
  }
  function push(route,query={}){
    stack.at(-1)?.onHide?.()
    let page
    global.Page=definition=>{
      page={...definition,route,data:structuredClone(definition.data),setData(patch,cb){
        assert.ok(!this.disposed,'update after unload')
        Object.assign(this.data,patch)
        cb?.()
      }}
    }
    const file=require.resolve('../app/'+route)
    delete require.cache[file]
    require(file)
    delete require.cache[file]
    stack.push(page)
    page.onLoad(query)
    return page
  }
  function next(){
    assert.equal(calls.length,1)
    const request=calls.shift()
    assert.equal(request.action,'navigateTo')
    const url=new URL(request.url,'https://mini.local')
    return push(url.pathname.slice(1),Object.fromEntries(url.searchParams))
  }
  async function pop(){
    const page=stack.at(-1)
    page.studentBack()
    assert.equal(calls.length,1)
    const request=calls.shift()
    assert.equal(request.action,'navigateBack')
    assert.equal(request.delta,1)
    request.success?.()
    page.studentBack()
    assert.equal(calls.length,0,'second tap during transition')
    stack.pop().onUnload()
    const previous=stack.at(-1)
    await previous.onShow?.()
    return previous
  }
  t.after(()=>{
    while(stack.length)stack.pop().onUnload?.()
    Object.assign(global,saved)
  })
  return {push,next,pop,stack,calls,messages}
}

test('商店 → 超级会员 → 返回保留分类和原页面，连点只入栈、出栈各一次',async t=>{
  const d=device(t)
  const get=t.mock.method(api,'get',async path=>{
    if(path==='/me')return {preferences:{},learner_id:2,server_time:100,member_until:0}
    assert.equal(path,'/shop/goods')
    return {items:[{id:'mint',category:'theme',price:20,title:'薄荷'}],balance:30}
  })
  d.stack.push({route:home})
  const store=d.push(mall)
  await store.onShow()
  store.switchCategory(event('theme'))
  store.plusPage()
  store.plusPage()
  const plus=d.next()
  await plus.onShow()
  assert.equal(plus.data.studentNav.title,'超级会员')
  assert.equal(await d.pop(),store)
  assert.equal(store.data.category,'theme')
  assert.equal(store.data.visibleGoods[0].id,'mint')
  assert.equal(store.data.loading,false)
  assert.equal(get.mock.callCount(),5)
  store.item(event('mint'))
  const item=d.next()
  await item.onShow()
  item.plusPage()
  const offer=d.next()
  await offer.onShow()
  assert.equal(await d.pop(),item)
  assert.equal(item.data.studentNav.title,'薄荷')
  assert.equal(await d.pop(),store)
  store.purchaseHistory()
  assert.equal(d.next().data.view,'purchases')
  assert.equal(await d.pop(),store)
  assert.equal((await d.pop()).route,home)
})

test('会员请求未结束也可返回，迟到的响应不重绘或再次跳页',async t=>{
  const d=device(t)
  let reply
  t.mock.method(api,'get',()=>new Promise(resolve=>{reply=resolve}))
  d.stack.push({route:mall})
  const plus=d.push(detail,{view:'plus'})
  const loading=plus.onShow()
  assert.equal(plus.data.loading,true)
  assert.equal((await d.pop()).route,mall)
  reply({preferences:{},server_time:10,member_until:20})
  await loading
  assert.equal(plus.data.me,undefined)
  assert.deepEqual(d.calls,[])
})

test('从会员页进入特权或周报，点开通回到原会员页，不叠加同一层',t=>{
  const d=device(t)
  const plus=d.push(detail,{view:'plus'})
  plus.privileges()
  const perks=d.next()
  perks.openMembership()
  assert.equal(d.calls.shift().action,'navigateBack')
  d.stack.pop().onUnload()
  nav.shown(plus)
  plus.appearanceVisible=true
  plus.report()
  d.next().membership()
  assert.equal(d.calls.shift().action,'navigateBack')
  assert.deepEqual(d.calls,[])
})

test('返回失败解锁重试，不用重定向制造第二个商店，兑换提交中不退出',t=>{
  const d=device(t)
  const store=d.push(mall)
  store.plusPage()
  d.calls.shift().fail()
  store.plusPage()
  const plus=d.next()
  plus.setData({busy:true})
  plus.studentBack()
  assert.equal(d.calls.length,0)
  plus.setData({busy:false})
  plus.studentBack()
  d.calls.shift().fail()
  assert.equal(d.calls.length,0)
  assert.match(d.messages.at(-1),/重试/)
  plus.studentBack()
  assert.equal(d.calls.shift().action,'navigateBack')
})

test('全部页面按栈返回一级，三个底部栏目在初始状态不弹栈',t=>{
  const d=device(t)
  const games=manifest.subPackages.flatMap(g=>g.pages.map(p=>g.root+'/'+p))
  const tabs=manifest.tabBar.list.map(v=>v.pagePath)
  for(const route of [...manifest.pages,...games]){
    const page={route,data:{},gameNavTitle:games.includes(route)?'游戏':''}
    page.data.studentNav=nav.state(page)
    d.stack.splice(0,d.stack.length,{route:home},page)
    nav.back(page)
    if(tabs.includes(route))assert.equal(d.calls.length,0,route)
    else{
      const call=d.calls.shift()
      assert.equal(call.action,'navigateBack',route)
      assert.equal(call.delta,1,route)
    }
  }
})

test('没有上一页才按来源兜底，并按目标区分普通页和底部栏目',t=>{
  const d=device(t)
  for(const [route,from,url] of [
    [detail,undefined,'/'+mall],[detail,'profile','/pages/profile/profile'],
    [detail,'report','/pages/account/account?view=member'],[detail,'practice','/pages/course-games/course-games'],
    [mall,undefined,'/'+home]
  ]){
    const page={route,query:{from},data:{studentNav:{back:true}}}
    d.stack.splice(0,d.stack.length,page)
    nav.back(page)
    const call=d.calls.shift()
    assert.equal(call.action,url==='/'+home?'switchTab':'redirectTo')
    assert.equal(call.url,url)
  }
})

test('各层弹窗和页面内子视图优先关闭，教材直达选择器直接返回来源',t=>{
  const d=device(t)
  for(const [route,key,method] of [
    [home,'checkInOpen','closeCheckIn'],['pages/lottery/lottery','awardOpen','closeAward'],
    ['pages/daily/daily','sheet','closeSheet'],['pages/course-route/course-route','missionOpen','closeMissions'],
    ['pages/course-route/course-route','playing','showMap'],['pages/course-review/course-review','round','dashboard'],
    ['gameplay/word-match/word-match','wordsOpen','closeWords'],['gameplay/word-match/word-match','celebrationOpen','reviewResult'],
    ['gameplay/writing-desk/writing-desk','certificateOpen','closeCertificate'],
    ['gameplay/writing-desk/writing-desk','matchWordsOpen','closeMatchWords']
  ]){
    const page={route,data:{[key]:true,studentNav:{back:true}},[method](){this.data[key]=false}}
    nav.back(page)
    assert.equal(page.data[key],false,method)
    assert.equal(d.calls.length,0)
  }
  d.stack.push({route:home})
  const picker=d.push('pages/course-route/course-route',{view:'map',picker:'1'})
  picker.setData({bookMenu:true})
  picker.studentBack()
  assert.equal(picker.data.bookMenu,false)
  picker.showBookMenu(true)
  picker.studentBack()
  assert.equal(d.calls.shift().action,'navigateBack')
})

test('翻到第二页后查看词条，返回不重置搜索列表及下一页游标',async t=>{
  const d=device(t)
  const get=t.mock.method(api,'get',async()=>({items:[]}))
  const words=d.push('pages/dictionary/dictionary',{view:'words'})
  await words.onShow()
  words.setData({lookupStart:false,term:'ca',draft:'ca',rows:Array.from({length:60},(_,i)=>({id:i+1})),cursor:'next'})
  words.detail(event('51'))
  assert.equal(d.next().query.id,'51')
  assert.equal(await d.pop(),words)
  assert.equal(words.data.rows.length,60)
  assert.equal(words.data.cursor,'next')
  assert.equal(get.mock.callCount(),0)
})
