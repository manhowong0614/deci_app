const test=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const scenes=require('../app/core/scenery')
const seed=require('../app/core/home-seed')
const create=require('../app/core/page')

test('昼夜图文均含双语和署名，旧版单语响应不覆盖双语内容',async t=>{
  const p={state:{theme:'day'},visible:true}
  for(const record of [...seed.day,...seed.night]){
    assert.match(record.quote,/[\u4e00-\u9fff]/)
    assert.match(record.quote_en,/[a-z]/i)
    assert.ok(record.author||record.work)
  }
  t.mock.method(api,'homeScenes',async()=>({items:seed.day.map(({quote_en,...rest})=>rest)}))
  scenes.refresh(p,'day')
  await new Promise(resolve=>setImmediate(resolve))
  scenes.enter(p,'day',new Date())
  assert.ok(p.scene.quote_en)
  scenes.hide(p)
})

test('首页按本地六点和十八点切换，手动主题优先',()=>{
  for(const [hour,mode,hours] of [[5,'night',1],[6,'day',12],[17,'day',1],[18,'night',12],[23,'night',7]]){
    const now=new Date(2026,11,27,hour)
    assert.equal(scenes.period('system',now),mode)
    assert.equal(scenes.nextChange(now),hours*3600000)
    for(const manual of ['night','day'])assert.equal(scenes.period(manual,now),manual)
  }
})

test('首页图文在一次访问内稳定，返回时避免连图，回退也只请求小图',async t=>{
  t.mock.method(api,'homeScenes',async theme=>({items:seed[theme]}))
  const p={state:{theme:'day'},visible:true,data:{},draw(){
    this.data.sceneUrl=scenes.enter(this,'day',new Date())
  }}
  p.draw()
  const first=p.scene
  assert.ok(seed.day.includes(first))
  assert.match(p.data.sceneUrl,/resize,w_720\/format,webp/)
  p.draw()
  assert.equal(p.scene,first)
  const previous=p.data.sceneUrl
  scenes.hide(p)
  p.draw()
  assert.notEqual(p.scene.url,first.url)
  scenes.failed(p,previous)
  assert.match(p.data.sceneUrl,/webp/)
  scenes.failed(p,p.data.sceneUrl)
  assert.match(p.data.sceneUrl,/resize,w_720\/format,jpg/)
  scenes.failed(p,p.data.sceneUrl)
  assert.equal(p.data.sceneUrl,'')
  assert.equal(p.scene,null)
})

test('服务端可停用整组图文，网络错误不影响学习',async t=>{
  const p={state:{theme:'night'},visible:true}
  t.mock.method(api,'homeScenes',async()=>({items:[]}))
  scenes.refresh(p,'night')
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(scenes.enter(p,'night',new Date()),'')
  scenes.hide(p)
  api.homeScenes=async()=>{throw Error('offline')}
  assert.match(scenes.enter(p,'day',new Date()),/webp/)
  assert.ok(seed.day.includes(p.scene))
  scenes.hide(p)
})

test('首页菜单快速连点只切页一次，导航失败可重试',async t=>{
  const calls=[]
  global.wx={switchTab:options=>calls.push(options),showToast(){}}
  t.after(()=>{delete global.wx})
  const p=create(1)
  p.visible=true
  await p.run('1')
  await p.run('17')
  await p.run('37')
  assert.equal(calls.length,1)
  calls[0].fail()
  await p.run('37')
  assert.equal(calls.length,2)
})
