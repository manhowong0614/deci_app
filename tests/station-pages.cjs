const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')

test('discover the station and resume a route with a stored draft',async()=>{
  const get=api.get,post=api.post
  const home={adopted:true,active_session:'r1',active_kind:'task'}
  let current={id:'r1',kind:'task',state:'active',type:'route',skills:['climb'],draft:{ids:['branch'],skill:'climb'},
    world:{start:0,end:1,edges:[{id:'branch',start:0,end:2,label:'枝路',skill:'climb'},{id:'down',start:2,end:1,label:'下坡'}]}}
  let adopted=false,requests=[]
  api.get=async path=>path==='/station'?adopted?home:{adopted:false,eligible:true}:current
  api.post=async(path,body)=>{
    if(path==='/station/adopt'){adopted=true;return home}
    requests.push(body)
    if(body.action==='draft'){current={...current,draft:body.answer};return {session:current,feedback:{code:'saved'}}}
    throw Object.assign(new Error('network'),{network:true})
  }
  try{
    const p=await open('/pages/station/station')
    assert.equal(p.data.home.adopted,false)
    await p.adopt()
    await p.resume()
    assert.equal(p.data.controls.path,'枝路')
    p.addEdge(tap({id:'down'}))
    assert.equal(p.data.controls.arrived,true)
    await p.draft()
    assert.deepEqual(current.draft,{ids:['branch','down'],skill:'climb'})
    await p.answerTask(); await p.answerTask()
    assert.equal(requests[1].submission_id,requests[2].submission_id)
    assert.equal(dialogs.pop(),'network')
    assert.equal(dialogs.pop(),'network')
    await p.exitSession()
    await p.resume()
    assert.equal(p.data.controls.path,'枝路 → 下坡')
    p.learn()
    assert.equal(navigate(),'/pages/route/route?view=material')
    assert(JSON.parse(fs.readFileSync('app/app.json','utf8')).pages.includes('pages/station/station'))
    assert(fs.readFileSync('app/pages/home/home.wxml','utf8').includes('bindtap="station"'))
  }finally{api.get=get;api.post=post}
})

test('station recommendations follow real readiness and keep locked content as previews',()=>{
  const {stationView}=require('../app/lib/station-view')
  assert.equal(stationView({adopted:false,eligible:false}).next.action,'learn')
  assert.equal(stationView({adopted:false,eligible:true}).next.action,'adopt')
  const home={adopted:true,days:2,plans:[{code:'C01',title:'点亮树屋',stage:1,status:'active',steps:['低平台','枝桥','挂灯']}],story_status:{state:'ready',count:6},skills:{},types:[],board:[]}
  const ready=stationView(home)
  assert.equal(ready.next.action,'openStory');assert.equal(ready.next.title,'枝桥')
  assert.equal(ready.journeyDone,1)
  assert.equal(ready.skillCards.filter(s=>s.learned).length,0)
  assert.equal(ready.collection.filter(c=>c.earned).length,0)
  assert.equal(ready.taskKinds.filter(k=>k.unlocked).length,0)
  assert.equal(stationView({...home,active_session:'saved'}).next.action,'resume')
  assert.equal(stationView({...home,story_status:{state:'no_items'}}).next.action,'learn')
  assert.equal(stationView({...home,story_status:{state:'paused'},board:[{id:'old'}]}).next.action,'learn')
  const waiting=stationView({...home,day_counted:true,story_status:{state:'waiting',next_day:'2026-12-04'},board:[{id:'task'}]})
  assert.equal(waiting.next.action,'tasks');assert(waiting.next.detail.includes('2026-12-04'))
  assert.equal(waiting.days,2)
  const complete=stationView({...home,plans:[{...home.plans[0],stage:3,status:'completed'}],skills:{climb:{label:'攀高',level:'learned'}},types:['route']})
  assert.equal(complete.skillCards[0].learned,true)
  assert.equal(complete.collection[0].earned,true)
  assert.equal(complete.taskKinds[0].unlocked,true)
  assert.equal(complete.taskKinds[1].unlocked,false)
})

test('station greeting stays local and tab changes wait for data without hiding current content',async()=>{
  const original={get:api.get,post:api.post},scroll=wx.pageScrollTo
  let resolveBoard,requestCount=0,scrolled
  api.get=async()=>({adopted:true,days:2})
  api.post=async()=>{requestCount++;return new Promise(resolve=>{resolveBoard=resolve})}
  wx.pageScrollTo=options=>{scrolled=options.selector}
  try{
    const p=await open('/pages/station/station')
    p.greet();assert(p.data.greeting.length>0);assert.equal(requestCount,0)
    p.toggleRules();assert.equal(p.data.rulesOpen,true)
    const changing=p.tabChange(tap({tab:'tasks'}))
    assert.equal(p.data.tab,'story');assert.equal(p.data.tabBusy,'tasks')
    assert.equal(p.data.home.days,2)
    resolveBoard({adopted:true,days:2,board:[{id:'task'}]});await changing
    assert.equal(p.data.tab,'tasks');assert.equal(p.data.tabBusy,'')
    assert.equal(scrolled,'#station-panel')
    api.get=async()=>{throw new Error('暂时无法读取成长册')}
    await p.tabChange(tap({tab:'history'}))
    assert.equal(p.data.tab,'tasks');assert.equal(p.data.tabBusy,'')
    assert.equal(dialogs.pop(),'暂时无法读取成长册')
    p.shop();assert.equal(navigate(),'/pages/shop/shop')
    p.onUnload()
  }finally{Object.assign(api,original);wx.pageScrollTo=scroll}
})

