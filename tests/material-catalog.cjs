const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {selection,textbookMaterial,sourceMaterial,coverError}=require('../app/lib/materials')
const book=(id,edition,volume,stage='primary',count=12)=>({id,edition,volume,stage,grade:'三年级',units:[{id:id+'-u',name:'Unit 1',word_count:count}]})

test('verified covers resolve by exact catalogue ID to verified OSS objects without a local asset',()=>{
  const {cover}=require('../app/lib/material-covers'),fs=require('node:fs'),path=require('node:path')
  const rows=require('../docs/design/material-catalog-20261208/cover-sources.json')
  assert.equal(rows.length,137)
  assert.equal(new Set(rows.map(row=>row.id)).size,rows.length)
  for(const row of rows){
    const resolved=cover(row.id,'https://cdn.wordsfunny.com/expired.jpg')
    assert.equal(resolved,'https://hdjustice2026.oss-cn-shenzhen.aliyuncs.com/deci/images/'+row.sha256+'.jpg')
    assert(!fs.existsSync(path.join(__dirname,'../app',row.asset)))
  }
  assert.notEqual(cover('pep-2019-hs-en-compulsory-1'),cover('PEPGaoZhong_1'),'new and old curricula have different covers')
  assert.equal(cover('unpublished-book'),'', 'never substitute a different book')
  assert.equal(cover('another-book','/assets/book.jpg'),'')
  assert.equal(cover('__proto__'),'')
})

test('version sidebar selects a real first version and cards preserve volume identities and empty-book status',()=>{
  const rows=[book('p1','人教版PEP','三年级上册'),book('p2','人教版PEP','三年级下册','primary',0),book('w1','外研版','三年级上册'),book('j1','人教版','七年级上册','junior')].map(textbookMaterial)
  const primary=selection(rows,'primary')
  assert.equal(primary.group,'人教版PEP');assert.equal(primary.volumeCards.length,2)
  assert.deepEqual(primary.volumeCards.map(c=>[c.caption,c.index,c.empty]),[['三年级上册',0,false],['三年级下册',1,true]])
  assert.equal(primary.material,null)
  const another=selection(rows,'primary',{group:'外研版',id:'p1',unit:'p1-u'})
  assert.equal(another.material,null);assert.deepEqual(another.units,[])
  assert.equal(another.volumeCards[0].id,'w1')
  assert.equal(selection(rows,'junior',{group:'人教版PEP'}).group,'人教版')
})

test('source covers come from the catalogue and remain absent when not supplied',()=>{
  const base={book_slug:'source',title_zh:'八年级上册',series_name:'人教版',category_id:'junior',category_name:'初中',section_name:'八年级',leaf_name:'上册',word_count:16}
  const withCover=selection([sourceMaterial({...base,cover_url:'https://example.test/real-cover.jpg'})],'junior').volumeCards[0]
  assert.equal(withCover.cover,'https://example.test/real-cover.jpg')
  assert.equal(selection([sourceMaterial(base)],'junior').volumeCards[0].cover,'')
  const writes=[],page={data:{volumeCards:[withCover]},setData:patch=>writes.push(patch)}
  coverError.call(page,tap({i:0,id:'a-previous-version'}));assert.deepEqual(writes,[])
  coverError.call(page,tap({i:0,id:'source'}));assert.deepEqual(writes,[{'volumeCards[0].cover':''}])
})

test('older school wordbooks and missing word lists are marked without relabeling incoming editions',()=>{
  const source=(book_slug,word_count)=>sourceMaterial({book_slug,title_zh:'人教版八年级下册',series_name:'人教版',category_id:'junior',section_name:'八年级',leaf_name:'下册',word_count})
  const rows=[source('PEPChuZhong8_1',300),source('PEPChuZhong8_2',0),source('PEPChuZhong8_2_2026',400)]
  assert.deepEqual(selection(rows,'junior').volumeCards.map(({statusText,empty})=>[statusText,empty]),[
    ['旧版词表',false],['词表未收录',true],['',false]
  ])
})

test('changing stage or version clears old selection; selecting a nonempty volume still saves the correct book and unit',async()=>{
  const saved={get:api.get,put:api.put},writes=[]
  const books=[book('p1','人教版PEP','三年级上册'),book('p0','人教版PEP','三年级下册','primary',0),book('w1','外研版','三年级上册'),book('j1','人教版','七年级上册','junior')]
  api.get=async route=>route==='/me'?{stage:'primary',book_id:'p1',unit_id:'p1-u',preferences:{}}:route==='/books'?{items:books}:{items:[]}
  api.put=async(route,body)=>{writes.push({route,body});return body}
  try{
    const p=await open('/pages/settings/settings?view=material')
    assert.equal(p.data.material.id,'p1')
    p.group(tap({id:'外研版'}));assert.equal(p.data.material,null);assert.deepEqual(p.data.units,[])
    p.choose(tap({id:'junior'}));assert.equal(p.data.material,null);assert.equal(p.data.volumeCards[0].id,'j1')
    p.choose(tap({id:'primary'}));await p.book(tap({i:1}))
    assert.equal(p.data.material.id,'p0','empty volume can be previewed, without changing learning material')
    assert.equal(p.data.materialPreviewOpen,true);assert.equal(p.data.material.wordCount,0)
    await p.confirm();assert.deepEqual(writes,[])
    p.closeMaterialPreview();await p.book(tap({i:0}));await p.confirm()
    assert.deepEqual(writes,[{route:'/me/book',body:{book_id:'p1',unit_id:'p1-u'}}])
    assert.equal(navigate(),'/pages/home/home')
    p.onUnload()
  }finally{Object.assign(api,saved)}
})

test('game material picker includes every database wordbook category and saves a wordbook without launching a textbook game',async()=>{
  const saved={get:api.get,put:api.put},writes=[],reads=[]
  const ids=['primary','junior','junior_exam','senior','senior_exam','university','major','postgrad','language','admissions','business','new_database_category']
  const source=id=>({book_slug:id+'-words',title_zh:id+'词书',category_id:id,category_name:id+'分类',series_name:id+'系列',section_name:'',leaf_name:id+'词书',word_count:12})
  const tree={items:ids.map(id=>({id,name:id+'分类',series:[{name:id+'系列',sections:[{name:'',books:[source(id)]}]}]}))}
  let selected=source('postgrad')
  api.get=async(route,params)=>{
    reads.push({route,params})
    if(route==='/me')return {stage:'junior',source_book:selected,preferences:{}}
    if(route==='/books')return {items:[book('senior-book','人教','必修第一册','senior')]}
    if(route==='/dictionary/categories')return tree
    throw Error('Unexpected request '+route)
  }
  api.put=async(route,body)=>{writes.push({route,body});return body}
  let page
  try{
    page=await open('/pages/settings/settings?view=material&training=1&game=H01&mode=free')
    assert(reads.some(row=>row.route==='/dictionary/categories'))
    assert(reads.some(row=>row.route==='/books'&&row.params.scope==='all'))
    assert.deepEqual(new Set(page.data.materialGoals.map(g=>g.id)),new Set(ids))
    assert.equal(page.data.goal,'postgrad');assert.equal(page.data.material.id,'postgrad-words')
    for(const id of ids){
      page.choose(tap({id}));assert(page.data.volumeCards.length>0,'database category '+id+' must not be empty')
      page.book(tap({i:0}));assert.equal(page.data.material.goal,id)
    }
    page.choose(tap({id:'junior'}));page.book(tap({i:0}))
    let emitted=false;page.getOpenerEventChannel=()=>({emit(){emitted=true}})
    await page.confirm()
    assert.deepEqual(writes,[{route:'/me/book',body:{book_id:null,dictionary_slug:'junior-words'}}])
    assert.equal(emitted,false,'wordbook selection must not emit a textbook game auto-start')
    assert.equal(navigate(),'/pages/route/route?view=material')
    page.onUnload()
    selected=null
    page=await open('/pages/settings/settings?view=material&training=1')
    assert.equal(page.data.goal,'junior');assert.equal(page.data.volumes[0].id,'junior-words')
    page.onUnload()
    page=await open('/pages/settings/settings?view=material')
    assert.equal(page.catalog.length,ids.length+1)
  }finally{page?.onUnload();Object.assign(api,saved)}
})

test('wordbook catalogue failures are visible and retry restores the missing primary wordbooks',async()=>{
  const saved=api.get
  let failed=true
  const source={book_slug:'primary-words',title_zh:'小学词书',category_id:'primary',category_name:'小学同步教材',series_name:'人教版',section_name:'三年级',leaf_name:'上册',word_count:12}
  api.get=async route=>{
    if(route==='/me')return {stage:'primary',preferences:{}}
    if(route==='/books')return {items:[]}
    if(route==='/dictionary/categories'){
      if(failed)throw Error('目录暂时不可用')
      return {items:[{id:'primary',series:[{sections:[{books:[source]}]}]}]}
    }
    throw Error('Unexpected request '+route)
  }
  let page
  try{
    page=await open('/pages/settings/settings?view=material&training=1')
    assert.equal(page.data.sourceError,'目录暂时不可用')
    failed=false;await page.reload()
    assert.equal(page.data.sourceError,'');assert.equal(page.data.volumeCards[0].id,'primary-words')
  }finally{page?.onUnload();api.get=saved}
})
