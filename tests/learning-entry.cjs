const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,navigate}=require('./mini-pages.cjs')

test('homepage primary action resumes progress and routes textbook, dictionary and empty selections',async()=>{
  const original={get:api.get,all:api.all}
  const book={id:'book-a',edition:'示例教材',volume:'上册',units:[{id:'unit-a',name:'Unit A',groups:1},{id:'unit-b',name:'Unit B',groups:1}]}
  let hub={active:{id:'training-a',game:'R01',actual_count:5,score:{completed:2}},review:{available:3}},active=null,source=null,selected='book-a'
  api.all=async()=>[]
  api.get=async path=>{
    if(path==='/me')return {book_id:selected,unit_id:'unit-a',source_book:source,preferences:{}}
    if(path==='/books')return {items:[book]}
    if(path==='/check-in/today')return {state:'pending'}
    if(path==='/rounds/active')return active
    if(path==='/training/home')return hub
    throw new Error(path)
  }
  try{
    let p=await open('/pages/home/home')
    assert.equal(p.data.learning.label,'继续学习')
    assert(p.data.learning.note.includes('2 / 5'))
    assert.deepEqual(p.data.learning.progress,{done:2,total:5,label:'题',percent:40,remaining:3})
    p.startLearning();assert(navigate().includes('id=training-a'))
    hub={active:null,review:{available:3}}
    active={id:'word-round',mode:'flash',done:1,total:5}
    p=await open('/pages/home/home');p.startLearning();assert(navigate().includes('id=word-round'))
    active=null
    p=await open('/pages/home/home');p.startLearning();assert(navigate().includes('book=book-a'));assert(navigate().includes('unit=unit-a'))
    p.chooseUnit({detail:{value:1}});assert.equal(p.data.learning.detail,'Unit B')
    p.startLearning();assert(navigate().includes('unit=unit-b'))
    source={title_zh:'示例词书',book_slug:'source-a',word_count:5};selected=null
    p=await open('/pages/home/home');p.startLearning();assert(navigate().includes('dictionary_slug=source-a'))
    source.word_count=0
    p=await open('/pages/home/home');p.startLearning();assert(navigate().includes('settings?view=material'))
    source=null
    p=await open('/pages/home/home');p.startLearning();assert(navigate().includes('settings?view=material'))
    p.wrongWords();assert.equal(navigate(),'/pages/library/library');assert.equal(getApp().globalData.libraryTab,2)
  }finally{Object.assign(api,original)}
})

test('result details start collapsed and can be inspected without changing the receipt',()=>{
  const {create}=require('../app/lib/game-session')
  const config=create(),round={id:'result-a',game:'R01',state:'settled',actual_count:5,items:[],result:{correct:4,incorrect:1}}
  const p={...config,data:config.present(round),setData(patch){Object.assign(this.data,patch)}}
  assert.equal(p.data.resultDetailsOpen,false)
  p.toggleResultDetails();assert.equal(p.data.resultDetailsOpen,true)
  assert.deepEqual(p.data.receipt,round.result)
  p.toggleResultDetails();assert.equal(p.data.resultDetailsOpen,false)
})
