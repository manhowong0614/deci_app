const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {greeting,recommendations,quickBooks}=require('../app/lib/home-content')
test('greetings follow the local time; recommendations contain actual nonempty catalogue books',()=>{
 assert.match(greeting(2),/休息/);assert.match(greeting(9),/早上/);assert.match(greeting(16),/下午/)
 const book=(slug,count)=>({id:slug,volume:slug,stage:'senior',edition:slug,units:[{word_count:count}]})
 const tree={items:[book('a',10),book('empty',0),book('b',20)]}
 assert.deepEqual(recommendations(tree,'senior').map(b=>b.id),['a','b']);assert.deepEqual(recommendations({}),[])
})
test('quick教材 choices keep edition and school stage and open a read-only content preview',async()=>{
 const books=[{id:'a',edition:'人教版',stage:'senior',volume:'必修第一册'},{id:'b',edition:'人教版',stage:'senior',volume:'必修第二册'},{id:'c',edition:'外研版',stage:'senior'}]
 const get=api.get;api.get=async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})}
 let page
 try{
  page=await open('/pages/home/home');page.setData({guestPreview:false,quickBooks:quickBooks(books,books[0])})
  assert.equal(page.data.quickBooks.length,2);assert.equal(page.data.quickBooks[0].selected,true)
  const states=[];page.getTabBar=()=>({setOverlayHidden:v=>states.push(v)})
  page.openQuickMaterials();assert.equal(states.at(-1),true);page.quickMaterial(tap({id:'b'}));assert.equal(states.at(-1),false)
  const q=new URL(navigate(),'http://mini.invalid').searchParams;assert.equal(q.get('book'),'b');assert.equal(q.get('preview'),'1');assert.equal(page.data.quickMaterialsOpen,false)
  page.setData({recommendedBooks:[{id:'exam-book',title:'必修第一册'}]});page.recommendedBook(tap({id:'exam-book'}));assert.equal(new URL(navigate(),'http://mini.invalid').searchParams.get('book'),'exam-book')
  page.setData({guestPreview:true});const before=navigate();page.freeTraining();assert.equal(page.data.authOpen,true);assert.equal(navigate(),before)
 }finally{api.get=get;page?.onUnload?.()}
})
