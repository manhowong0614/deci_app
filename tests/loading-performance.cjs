const test=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const books=require('../app/lib/course-books')

function mount(t,route){
  const before={wx:global.wx,Page:global.Page,getApp:global.getApp}
  let page
  global.getApp=()=>({globalData:{}})
  global.wx={getStorageSync:()=>null,setStorageSync(){}}
  global.Page=cfg=>{page={...cfg,route,data:structuredClone(cfg.data),setData(patch,cb){Object.assign(this.data,patch);cb?.()}}}
  const file=require.resolve('../app/'+route)
  delete require.cache[file]
  require(file)
  page.onLoad({})
  t.after(()=>{page.onUnload?.();delete require.cache[file];Object.assign(global,before)})
  return page
}

test('首页并行加载账号和教材，角标慢也不会挡住首页',async t=>{
  const page=mount(t,'pages/home/classic')
  const paths=[]
  let finishAccount,finishCourse
  t.mock.method(api,'get',async path=>{
    paths.push(path)
    if(path==='/me')return new Promise(resolve=>{finishAccount=resolve})
    return new Promise(()=>{})
  })
  t.mock.method(books,'current',options=>{
    assert.equal(options.progress,1)
    return new Promise(resolve=>{finishCourse=resolve})
  })
  const initial=page.onShow()
  assert.deepEqual(paths,['/me'])
  assert.equal(typeof finishCourse,'function')
  finishCourse({id:'test',progress:{label:'Unit 1',done:2,total:5}})
  finishAccount({learner_id:7,balance:60,preferences:{motion:'quiet'}})
  await initial
  assert.equal(page.data.loading,false)
  assert.equal(page.data.courseProgress.percent,40)
  assert.ok(paths.includes('/lottery')&&paths.includes('/check-in/today'))
  assert.ok(!paths.includes('/books'))
})

test('游戏列表首屏展示 29 款，筛选保留，带菜单的教材只请求一次',async t=>{
  const page=mount(t,'pages/course-games/course-games')
  const read=t.mock.method(api,'get',async (url,params)=>{
    assert.equal(url,'/course-route-books')
    assert.equal(params.catalogue,1)
    assert.equal(params.current,1)
    return {selected:'b',items:[{id:'b',title:'课本'}],catalogue:{book:'b',lesson:{id:'one'},groups:[]}}
  })
  const loading=page.onShow()
  assert.equal(page.data.inlineLoading,true)
  assert.equal(page.data.results.length,29)
  page.search({detail:{value:'迷宫'}})
  await loading
  assert.equal(read.mock.callCount(),1)
  assert.equal(page.data.mission.lesson.id,'one')
  assert.equal(page.data.results[0].id,'maze')
})

test('相同并发读取可合并，写入前后的读请求和不同参数各自独立',async t=>{
  const old=global.wx
  const requests=[]
  global.wx={getStorageSync(){},setStorageSync(){},removeStorageSync(){},
    getExtConfigSync:()=>({apiBase:'https://test.invalid/deci/v1'}),
    login:o=>o.success({code:'fixture'}),
    request:o=>{
      if(o.url.endsWith('/sessions'))return o.success({statusCode:200,data:{access_token:'test',expires_at:Date.now()/1000+1800}})
      requests.push(o)
    }}
  t.after(()=>{global.wx=old})
  await api.signIn(true)
  const first=api.get('/me'),other=api.get('/me')
  const different=api.get('/me',{detail:1})
  const updated=api.put('/me/preferences',{motion:'quiet'})
  const next=api.get('/me')
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.length,4)
  requests.forEach((o,i)=>o.success({statusCode:200,data:{i}}))
  const values=await Promise.all([first,other,different,updated,next])
  assert.deepEqual(values.map(v=>v.i),[0,0,1,2,3])
  assert.notEqual(values[0],values[1])
  const reload=api.get('/me')
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.length,5)
  requests[4].success({statusCode:200,data:{i:4}})
  assert.equal((await reload).i,4)
  const body={game:'maze',lesson_id:'l',mode:'learn'}
  const round=api.post('/course-route/b/mission/rounds',body,{compact:1})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests[5].url,'https://test.invalid/deci/v1/course-route/b/mission/rounds?compact=1')
  assert.deepEqual(requests[5].data,{game:'maze',lesson_id:'l',mode:'learn'})
  requests[5].success({statusCode:200,data:{run:{id:'a'}}})
  assert.equal((await round).run.id,'a')
})

test('真机连接本机地址失败后不重试，配置远程地址仍允许恢复',async t=>{
  const old=global.wx
  let calls=0,apiBase='http://127.0.0.1:9004/deci/v1'
  global.wx={getDeviceInfo:()=>({platform:'android'}),getExtConfigSync:()=>({apiBase}),
    request:o=>{calls++;if(calls===3)o.success({statusCode:200,data:{items:[]}});else o.fail()}}
  t.after(()=>{global.wx=old})
  await assert.rejects(api.coursePreview('GET','/lessons'),/HTTPS/)
  assert.equal(calls,1)
  apiBase='https://test.invalid/deci/v1'
  assert.deepEqual(await api.coursePreview('GET','/lessons'),{items:[]})
  assert.equal(calls,3)
})
