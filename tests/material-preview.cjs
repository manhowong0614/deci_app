const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const content=require('../app/lib/content-preview')
function fakePage(){return {data:{contentRows:[],contentCursor:null},setData(p){Object.assign(this.data,p)}}}
test('out-of-order word reads never replace a newer selection and closing discards late responses',async()=>{
 const get=api.get,pending={};api.get=(_p,q)=>new Promise(r=>{pending[q.unit_id]=r})
 const p=fakePage()
 try{
  const first=content.load(p,{book:'b',unit:'a'}),second=content.load(p,{book:'b',unit:'b'})
  pending.b({items:[{en:'second',zh:'第二'}],next_cursor:null});await second
  pending.a({items:[{en:'first',zh:'第一'}]});await first;assert.equal(p.data.contentRows[0].en,'second')
  const late=content.load(p,{book:'b',unit:'c'});content.cancel(p);pending.c({items:[{en:'late'}]});await late;assert.equal(p.data.contentRows.length,0)
 }finally{api.get=get}
})
test('dictionary previews use the chosen slug and append the actual next page',async()=>{
 const get=api.get,reads=[];api.get=async(path,q)=>{reads.push({path,q});return q.cursor?{items:[{word_id:'w2',headword:'journey'}]}:{items:[{word_id:'w1',headword:'adventure'}],next_cursor:'next'}}
 const p=fakePage()
 try{await content.load(p,{kind:'dictionary',book:'chosen-slug'});await content.load(p,p.contentContext,true);assert.equal(reads[0].q.book_slug,'chosen-slug');assert.equal(reads[1].q.cursor,'next');assert.deepEqual(p.data.contentRows.map(w=>w.en),['adventure','journey'])}finally{api.get=get}
})
test('book and unit preview stay read-only until the student confirms a textbook',async()=>{
 const original={get:api.get,put:api.put},writes=[]
 const books=[{id:'b1',edition:'人教',grade:'三年级',stage:'primary',volume:'上册',units:[{id:'u1',name:'Unit 1',word_count:10}]},{id:'b2',edition:'外研',grade:'三年级',stage:'primary',volume:'下册',units:[{id:'u2',name:'Unit 2',word_count:8},{id:'u3',name:'Unit 3',word_count:12}]}]
 api.get=async(path,q)=>path==='/me'?{book_id:'b1',unit_id:'u1',stage:'primary',preferences:{}}:path==='/books'?{items:books}:path==='/dictionary/categories'?{items:[]}:path==='/words'?{items:[{en:q.unit_id,zh:'词表'}]}:{}
 api.put=async(path,body)=>{writes.push({path,body});return body}
 let p
 try{
  p=await open('/pages/settings/settings?view=material');p.group(tap({id:'外研'}));await p.book(tap({i:0}));assert.equal(p.data.materialPreviewOpen,true);assert.equal(p.data.material.id,'b2');assert.equal(writes.length,0)
  await p.previewMaterialUnit(tap({i:1}));assert.equal(p.data.contentRows[0].en,'u3');assert.equal(writes.length,0)
  await p.onShow();assert.equal(p.data.material.id,'b2');assert.equal(p.data.unit.id,'u3','Return from word details preserves the draft')
  p.closeMaterialPreview();assert.equal(writes.length,0);await p.openMaterialPreview();await p.confirm(tap({}));assert.deepEqual(writes,[{path:'/me/book',body:{book_id:'b2',unit_id:'u3'}}])
 }finally{Object.assign(api,original);p?.onUnload()}
})
test('unit preview keeps the current training selection until explicitly confirmed and starts no game',async()=>{
 const original={get:api.get,post:api.post};let starts=0
 const units=[{unit_id:'u1',title:'Unit 1',published:true,unlocked:true,total:10},{unit_id:'u2',title:'Unit 2',published:true,unlocked:true,total:12}]
 api.get=async(path,q)=>path.endsWith('/map')?{units,book:{edition:'人教',volume:'上册'}}:path==='/words'?{items:[{en:q.unit_id,zh:'词表'}]}:path==='/training/reviews'?{units:[]}:{book_id:'b',unit_id:path.split('/').at(-1),words:[],games:[],metrics:{total:12},gates:{}}
 api.post=async()=>{starts++;throw Error('Preview must not launch')}
 let p
 try{
  p=await open('/pages/training/training?book=b&unit=u1&mode=free');await p.openUnitPicker();await p.previewTrainingUnit(tap({i:1}));assert.equal(p.query.unit,'u1');assert.equal(p.data.contentRows[0].en,'u2');assert.equal(starts,0)
  p.setData({map:{...p.data.map,units:[...p.data.map.units].reverse()}})
  await p.confirmUnitPreview();assert.equal(p.query.unit,'u2');assert.equal(p.data.unitPickerOpen,false);assert.equal(starts,0)
 }finally{Object.assign(api,original);p?.onUnload()}
})
