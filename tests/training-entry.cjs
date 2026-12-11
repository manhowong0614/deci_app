const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {games}=require('../app/lib/training')
const unit=(...games)=>({book_id:'b',unit_id:'u',games,words:[],metrics:{},gates:{}})
const entry=(id,count)=>({id,counts:{normal:99},level_counts:{high:99},practice:{count,pool:count,target:8}})
const map=(unlocked=true)=>({units:[{unit_id:'u',title:'Unit 1',unlocked,published:true}]})

test('textbook selection does not launch a locked or empty game, but an available alternative opens in one tap',async()=>{
  const original={get:api.get,post:api.post,navigateTo:wx.navigateTo},writes=[]
  let locked=true,listener
  api.get=async path=>path.endsWith('/map')?map(!locked):path==='/training/reviews'?{units:[]}:unit(entry('H04',0),entry('R01',2))
  api.post=async(path,body)=>{writes.push(body);return {id:'new-round'}}
  wx.navigateTo=options=>{listener=options.events?.materialSaved;original.navigateTo(options)}
  try{
    const p=await open('/pages/training/training?game=H04')
    p.settings();listener({book_id:'b',unit_id:'u'});await p.onShow()
    assert.equal(p.data.view,'map');assert.match(p.data.notice,/前置单元/);assert.equal(writes.length,0)
    locked=false;p.settings();listener({book_id:'b',unit_id:'u'});await p.onShow()
    assert.equal(p.data.view,'unit');assert.equal(p.data.optionsOpen,true);assert.equal(p.data.game,'H04')
    assert.deepEqual(p.data.alternatives.map(game=>game.id),['R01']);assert.equal(writes.length,0)
    await p.trainingGame(tap({game:'R01'}));assert.equal(p.data.optionsOpen,false)
    assert.deepEqual(writes,[{source:'unit',book_id:'b',unit_id:'u',game:'R01'}])
    p.onUnload()
  }finally{api.get=original.get;api.post=original.post;wx.navigateTo=original.navigateTo}
})

test('all 24 games enter directly in free and unit mode and ignore stale difficulty query parameters',async()=>{
  const original={get:api.get,post:api.post},writes=[]
  let inventory
  api.get=async path=>path.endsWith('/map')?map():inventory
  api.post=async(path,body)=>{writes.push(body);return {id:'round'}}
  try{
    for(const game of games)for(const mode of ['unit','free']){
      inventory=unit(entry(game.id,3))
      const p=await open('/pages/training/training?book=b&unit=u&game='+game.id+'&level=high&difficulty=hard&word_tier=basic&mode='+mode)
      assert.equal(p.data.optionsOpen,false)
      const body=writes.at(-1)
      assert.deepEqual(body,{source:mode,book_id:'b',unit_id:'u',game:game.id})
      assert.equal(Object.hasOwn(body,'level'),false);assert.match(navigate(),/gameplay\/session/)
      await p.onShow();assert.equal(writes.filter(row=>row.game===game.id&&row.source===mode).length,1)
      p.onUnload()
    }
  }finally{Object.assign(api,original)}
})

test('from the catalog, one word opens as one word, and cold-only games open directly',async()=>{
  const original={get:api.get,post:api.post},writes=[]
  api.get=async path=>path.endsWith('/map')?map():unit(entry('S04',1),{...entry('W03',4),practice:{count:4,pool:4,target:8,cold:true}},entry('R01',8))
  api.post=async(path,body)=>{writes.push(body);return {id:'round'}}
  try{
    const p=await open('/pages/training/training?book=b&unit=u')
    p.toggleCatalog();await p.trainingGame(tap({game:'S04'}));await p.trainingGame(tap({game:'W03'}));await p.trainingGame(tap({game:'R01'}))
    assert.equal(p.data.optionsOpen,false)
    assert.deepEqual(writes,['S04','W03','R01'].map(game=>({source:'unit',book_id:'b',unit_id:'u',game})))
    p.onUnload()
  }finally{Object.assign(api,original)}
})

test('an inventory race shows alternatives and does not create another round automatically',async()=>{
  const original={get:api.get,post:api.post};let count=5,writes=0
  api.get=async path=>path.endsWith('/map')?map():unit(entry('R01',count),entry('R02',3))
  api.post=async()=>{writes++;count=0;throw Object.assign(new Error('题库变更'),{code:'EMPTY_POOL'})}
  try{
    const p=await open('/pages/training/training?book=b&unit=u&game=R01')
    assert.equal(writes,1);assert.equal(p.data.launching,false);assert.equal(p.data.optionsOpen,true)
    assert.deepEqual(p.data.alternatives.map(row=>row.id),['R02']);p.onUnload()
  }finally{Object.assign(api,original)}
})

test('setup body uses natural height for a short form, and caps long content without moving the footer off-screen',async()=>{
  const old={get:api.get,query:wx.createSelectorQuery,info:wx.getWindowInfo}
  let pending, selectors=[]
  wx.getWindowInfo=()=>({windowWidth:320,windowHeight:700,statusBarHeight:20})
  wx.createSelectorQuery=()=>({select(s){selectors.push(s);return this},boundingClientRect(){return this},exec(fn){pending=fn}})
  api.get=async()=>fail()
  function fail(){throw new Error('A guest catalog does not need a network call')}
  try{
    const p=await open('/pages/training/training?game=S04')
    assert.deepEqual(selectors,['#training-setup-heading','#training-setup-inner','#training-setup-footer'])
    pending([{height:95},{height:104.3},{height:60}])
    assert.equal(p.data.optionsBodyHeight,105)
    p.measureOptions();pending([{height:95},{height:1000},{height:60}])
    assert.equal(p.data.optionsBodyHeight,443)
    p.measureOptions();const stale=pending;p.closeOptions();stale([{height:95},{height:99},{height:60}])
    assert.equal(p.data.optionsBodyHeight,0)
    p.onUnload()
  }finally{api.get=old.get;wx.createSelectorQuery=old.query;wx.getWindowInfo=old.info}
})

test('refresh keeps mounted content and stale data on network failure; auth failure locks it',async()=>{
  const original=api.all
  const rows=[{round_id:'r',mode:'clear',correct:4,total:5,settled_at:1}]
  api.all=async()=>rows
  try{
    const p=await open('/pages/rank/rank'),patches=[],set=p.setData
    p.setData=function(patch){patches.push(patch);set.call(this,patch)}
    let release
    api.all=()=>new Promise(resolve=>{release=resolve})
    const refresh=p.reload()
    assert.equal(p.data.loading,false);assert.equal(p.data.refreshing,true);assert.equal(p.data.rows.length,1)
    release(rows);await refresh
    assert(patches.every(patch=>patch.loading!==true))
    api.all=async()=>{throw Object.assign(new Error('临时断网'),{network:true})}
    await p.reload();assert.equal(p.data.pageError,'');assert.equal(p.data.refreshError,'临时断网');assert.equal(p.data.rows.length,1)
    api.all=async()=>{throw Object.assign(new Error('请登录'),{code:'LOGIN_REQUIRED'})}
    await p.reload();assert.equal(p.data.guestLocked,true);assert.equal(p.data.pageError,'请登录')
  }finally{api.all=original}
})

test('scene resources are warmed once, failed images retry, and drafts survive same-question refresh',async()=>{
  const original={get:api.get,image:wx.getImageInfo}
  const requests=[],failures=new Set(['/gameplay/assets/qa-fail.jpg'])
  wx.getImageInfo=options=>{requests.push(options.src);if(failures.has(options.src))options.fail();else options.success({width:100,height:100})}
  const {prepareScene}=require('../app/lib/scene-resources')
  try{
    await Promise.all([prepareScene({id:'qa',asset:'/gameplay/assets/qa-good.jpg'}),prepareScene({id:'qa',asset:'/gameplay/assets/qa-good.jpg'})])
    assert.equal(requests.filter(p=>p.endsWith('qa-good.jpg')).length,1)
    await assert.rejects(prepareScene({id:'qa',asset:'/gameplay/assets/qa-fail.jpg'}))
    failures.clear();await prepareScene({id:'qa',asset:'/gameplay/assets/qa-fail.jpg'})
    assert.equal(requests.filter(p=>p.endsWith('qa-fail.jpg')).length,2)
    let current='f1'
    api.get=async()=>({id:'round-a',game:'R02',state:'active',current_form_id:current,actual_count:2,items:[{form_id:current,status:'open',phase:0,face:{prompt:'book'}}]})
    const p=await open('/gameplay/session/session?id=round-a')
    p.type({detail:{value:'我的答案'}})
    await p.reload();assert.equal(p.data.text,'我的答案');assert.equal(p.data.loading,false)
    current='f2';await p.reload();assert.equal(p.data.text,'')
    p.onUnload()
  }finally{api.get=original.get;if(original.image)wx.getImageInfo=original.image;else delete wx.getImageInfo}
})
