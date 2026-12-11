const test=require('node:test'),assert=require('node:assert/strict')
const {api,open}=require('./mini-pages.cjs')
test('quick volume links select the requested textbook and preview its first unit without saving',async()=>{
 const original={get:api.get,put:api.put};let writes=0,p
 const books=[{id:'a',edition:'人教',stage:'senior',volume:'必修第一册',units:[{id:'a1',word_count:10}]},{id:'b',edition:'人教',stage:'senior',volume:'必修第二册',units:[{id:'b1',word_count:12}]}]
 api.get=async(path,q)=>path==='/me'?{book_id:'a',unit_id:'a1',stage:'senior',preferences:{}}:path==='/books'?{items:books}:path==='/dictionary/categories'?{items:[]}:path==='/words'?{items:[{en:q.unit_id,zh:'词表'}]}:{}
 api.put=async()=>{writes++;return {}}
 try{p=await open('/pages/settings/settings?view=material&preview=1&book=b');assert.equal(p.data.material.id,'b');assert.equal(p.data.unit.id,'b1');assert.equal(p.data.contentRows[0].en,'b1');assert.equal(p.data.materialPreviewOpen,true);assert.equal(writes,0);await p.onShow();assert.equal(p.data.material.id,'b');p.closeMaterialPreview();assert.equal(writes,0)}finally{Object.assign(api,original);p?.onUnload?.()}
})
