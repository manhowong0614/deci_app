const test=require('node:test')
const assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {start}=require('../app/lib/training')
const {scopeForChapter}=require('../app/lib/training-scope')

const words=['teenage','ballet','challenge','editor','recommend'].map((headword,index)=>({
  id:'word-'+index,headword,gloss_zh:['青少年的','芭蕾','挑战','编辑','推荐'][index]
}))
const chapterRoute={
  total:2,passed:1,
  stages:[{index:1,title:'认识校园',status:'passed',total:2,practiced:2},
    {index:2,title:'策划校报',status:'current',total:3,practiced:0}],
  next:{index:2,title:'策划校报',phase:'practice',available:true,count:2,game:'R01'}
}

test('chapter preview follows the declared textbook order, not the first words of the entire unit',()=>{
  const published=words.map(row=>({en:row.headword,zh:row.gloss_zh}))
  assert.deepEqual(scopeForChapter(chapterRoute,published,'英汉配对'),{
    total:3,words:published.slice(2),examples:'challenge · editor · recommend',guide:'英汉配对'
  })
  assert.equal(scopeForChapter(chapterRoute,published.slice(1)),null)
  assert.equal(scopeForChapter({...chapterRoute,next:null},published),null)
})

test('1.0 shows the current chapter vocabulary and free-practice guide without adding an extra launch step',async()=>{
  const orig={get:api.get,post:api.post},writes=[]
  api.get=async(route,params)=>{
    if(route.endsWith('/map'))return {current_unit:'u1',units:[{unit_id:'u1',title:'Teenage Life',published:true,unlocked:true}]}
    if(route==='/training/reviews')return {units:[]}
    if(route.endsWith('/units/u1'))return {book_id:'pep',unit_id:'u1',words,games:[{
      id:'R01',practice:{count:3,pool:5,target:8}
    }],chapter_route:params?.mode==='free'?null:chapterRoute}
    throw Error(route)
  }
  api.post=async(route,body)=>{writes.push({route,body});return {id:'v1-round'}}
  try{
    const map=await open('/pages/training/training?book=pep&unit=u1')
    assert.equal(map.data.chapterScope.words[0].en,'challenge')
    assert.match(map.data.chapterScope.guide,/英文卡/)
    map.toggleChapterWords()
    await map.reload()
    assert.equal(map.data.chapterWordsOpen,true)
    await map.startChapter()
    assert.deepEqual(writes.shift(),{route:'/training/rounds',body:{source:'map',book_id:'pep',unit_id:'u1'}})
    assert.equal(navigate(),'/gameplay/session/session?id=v1-round')
    map.onUnload()
    const free=await open('/pages/training/training?book=pep&unit=u1&mode=free')
    assert.equal(free.data.chapterScope,null)
    assert.equal(free.data.starter.pick.name,'仓鼠消消乐')
    assert.match(free.data.starter.pick.guide,/配对/)
    await free.mission(tap({id:free.data.starter.id}))
    assert.deepEqual(writes,[{route:'/training/rounds',body:{source:'free',book_id:'pep',unit_id:'u1',game:'R01'}}])
    free.onUnload()
  }finally{Object.assign(api,orig)}
})

test('reopening the same v1 route restores the saved attempt without triggering abandon',async()=>{
  const orig={get:api.get,post:api.post}
  const dialog=wx.showModal
  const sent=[]
  let confirmations=0
  let saved={id:'existing',source:'map',book_id:'pep',unit_id:'u1',game:'H01',state:'active'}
  try{
    api.post=async(path,body)=>{
      sent.push({path,body})
      throw Object.assign(new Error('active'),{code:'ACTIVE_ROUND',round_id:'existing'})
    }
    api.get=async path=>{
      assert.equal(path,'/training/rounds/existing')
      return saved
    }
    wx.showModal=opts=>{confirmations++;opts.success({confirm:false})}
    assert.equal(await start({source:'map',book_id:'pep',unit_id:'u1'}),saved)
    assert.equal(confirmations,0)
    saved={...saved,state:'pending'}
    assert.equal(await start({source:'map',book_id:'pep',unit_id:'u1'}),saved)
    assert.equal(confirmations,0)
    assert.equal(await start({source:'map',book_id:'pep',unit_id:'u2'}),null)
    assert.equal(confirmations,1)
    saved={...saved,source:'review',state:'active',game:'R01'}
    assert.equal(await start({source:'review',revision:'queue-revision'}),saved)
    assert.equal(confirmations,1)
    assert.equal(await start({source:'review',book_id:'pep',unit_id:'u1',game:'H01',revision:'queue-revision'}),null)
    assert.equal(confirmations,2)
    assert.ok(sent.every(call=>call.path==='/training/rounds'))
  }finally{Object.assign(api,orig);wx.showModal=dialog}
})
