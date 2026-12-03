const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const {games}=require('../app/lib/training')
const levels=[
  {id:'low',label:'低',word_tier:'basic',word_label:'基础词',difficulty:'easy',word_count:47},
  {id:'medium',label:'中',word_tier:'core',word_label:'进阶词',difficulty:'normal',word_count:46},
  {id:'high',label:'高',word_tier:'stretch',word_label:'拓展词',difficulty:'hard',word_count:46},
]

test('returning from textbook selection does not launch for a locked or empty unit',async()=>{
  const original={get:api.get,post:api.post,navigateTo:wx.navigateTo},writes=[]
  let locked=true,listener
  api.get=async path=>path.endsWith('/map')?{units:[{unit_id:'u',title:'Unit 1',unlocked:!locked,published:true}]}:
    path==='/training/reviews'?{units:[]}:{book_id:'b',unit_id:'u',games:[{id:'H04',level_counts:{low:0,medium:0,high:0}},{id:'R01',level_counts:{low:2}}],levels,words:[],metrics:{},gates:{}}
  api.post=async(path,body)=>{writes.push({path,body});return {id:'new-round'}}
  wx.navigateTo=options=>{listener=options.events?.materialSaved;original.navigateTo(options)}
  try{
    const p=await open('/pages/training/training?game=H04')
    p.settings();listener({book_id:'b',unit_id:'u'});await p.onShow()
    assert.equal(p.data.view,'map');assert.match(p.data.notice,/前置单元/)
    assert.equal(p.data.optionsOpen,true);assert.equal(writes.length,0)
    locked=false;p.settings();listener({book_id:'b',unit_id:'u'});await p.onShow()
    assert.equal(p.data.view,'unit');assert.equal(p.data.notice,'')
    assert.equal(p.data.game,'H04');assert.equal(p.data.available,0)
    assert.deepEqual(p.data.alternatives.map(game=>game.id),['R01'])
    assert.equal(writes.length,0);p.onUnload()
  }finally{api.get=original.get;api.post=original.post;wx.navigateTo=original.navigateTo}
})

test('all 24 games select a published difficulty and never enable an empty tier',async()=>{
  const original=api.get
  let unit
  api.get=async path=>path.endsWith('/map')?{units:[{unit_id:'u',title:'Unit 1',unlocked:true,published:true}]}:unit
  try{
    for(const game of games)for(const only of ['low','medium','high']){
      unit={games:[{id:game.id,level_counts:{low:0,medium:0,high:0,[only]:3}}],levels,words:[],metrics:{},gates:{}}
      const p=await open('/pages/training/training?book=b&unit=u&game='+game.id)
      assert.equal(p.data.level,only,game.id+' '+only)
      assert.equal(p.data.actual,3)
      assert.equal(p.data.levelOptions.filter(d=>d.count>0).length,1)
      p.choose(tap({field:'count',value:'0'}));assert.equal(p.data.actual,3)
      p.onUnload()
    }
  }finally{api.get=original}
})

test('only easy or cold questions still lead to a valid round; empty games offer alternatives',async()=>{
  const original={get:api.get,post:api.post},writes=[]
  const unit={games:[{id:'H01',level_counts:{low:0,medium:0,high:0}},{id:'R01',level_counts:{low:4,medium:0,high:0}},{id:'W03',level_counts:{low:0,medium:0,high:0},cold_level_counts:{medium:3}}],levels,words:[],metrics:{},gates:{}}
  api.get=async path=>path.endsWith('/map')?{units:[{unit_id:'u',title:'Unit 1',unlocked:true,published:true}]}:unit
  api.post=async(path,body)=>{writes.push({path,body});return {id:'new-round'}}
  try{
    const p=await open('/pages/training/training?book=b&unit=u&game=R01')
    assert.equal(p.data.difficulty,'easy');assert.equal(p.data.available,4)
    assert(p.data.selectionNote.includes('低难度'))
    assert.deepEqual(p.data.levelOptions.map(o=>o.count),[4,0,0])
    await p.launch(tap({}));assert(navigate().includes('/gameplay/session/session?id=new-round'))
    assert.equal(writes[0].body.level,'low')
    p.trainingGame(tap({game:'W03'}))
    assert.equal(p.data.cold,true);assert.equal(p.data.difficulty,'normal');assert.equal(p.data.available,3)
    await p.launch(tap({}));assert.equal(writes[1].body.cold,true)
    p.trainingGame(tap({game:'H01'}));assert.equal(p.data.available,0)
    assert.deepEqual(p.data.alternatives.map(g=>g.id),['R01','W03'])
    await p.launch(tap({}));assert.equal(writes.length,2)
    assert(dialogs.pop().includes('暂无可练题目'))
    p.trainingGame(tap({game:'R01'}));assert.equal(p.data.available,4)
    await p.launch(tap({}));assert.equal(writes.length,3)
  }finally{Object.assign(api,original)}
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
