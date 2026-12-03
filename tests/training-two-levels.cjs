const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap}=require('./mini-pages.cjs')
const levels=[
  {id:'low',label:'低',word_tier:'basic',word_label:'基础词',difficulty:'easy',word_count:47},
  {id:'medium',label:'中',word_tier:'core',word_label:'进阶词',difficulty:'normal',word_count:46},
  {id:'high',label:'高',word_tier:'stretch',word_label:'拓展词',difficulty:'hard',word_count:46},
]
test('one selector switches vocabulary and question mode together, never submits mixed parameters',async()=>{
  const old={get:api.get,post:api.post},writes=[]
  const unit={book_id:'b',unit_id:'u',levels,games:[{id:'R01',counts:{easy:30,normal:48,hard:28},level_counts:{low:3,medium:5,high:0},difficulty_profiles:{easy:'分区',normal:'混排',hard:'近词干扰'}},
    {id:'W03',level_counts:{medium:4},cold_level_counts:{high:3}}],words:[],metrics:{},gates:{}}
  api.get=async path=>path.endsWith('/map')?{units:[{unit_id:'u',unlocked:true,published:true,title:'U1'}]}:unit
  api.post=async(path,body)=>{writes.push({path,body});return {id:'example'}}
  try{
    const p=await open('/pages/training/training?book=b&unit=u&game=R01')
    assert.equal(p.data.level,'medium')
    assert.deepEqual(p.data.levelOptions.map(d=>[d.word_count,d.count]),[[47,3],[46,5],[46,0]])
    p.choose(tap({field:'level',value:'high'}));assert.equal(p.data.level,'medium')
    p.choose(tap({field:'level',value:'low'}))
    assert.equal(p.data.actual,3);assert.equal(p.data.wordTier,'basic');assert.equal(p.data.difficulty,'easy')
    await p.launch(tap({}))
    assert.deepEqual(writes[0].body,{source:'unit',book_id:'b',unit_id:'u',game:'R01',level:'low',count:5})
    p.trainingGame(tap({game:'W03'}))
    p.choose(tap({field:'level',value:'high'}))
    assert.equal(p.data.cold,true);assert.equal(p.data.difficulty,'hard')
    assert.equal(p.data.wordTier,'stretch');assert.equal(p.data.level,'high')
    await p.launch(tap({}))
    assert.equal(writes[1].body.level,'high');assert.equal(writes[1].body.cold,true)
    assert.equal(writes[1].body.word_tier,undefined)
  }finally{Object.assign(api,old)}
})
