const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,navigate,tap}=require('./mini-pages.cjs')
test('non-game reading sizes reach the inline palette while game palettes stay intact',()=>{
 const {paint,themes}=require('../app/lib/appearance')
 const tokens=require('../app/lib/ui-tokens')
 for(const route of ['pages/home/home','pages/library/library','pages/settings/settings','pages/play/play','pages/training/training','pages/session/session','gameplay/session/session']){
  const page={route,data:{},setData(p){Object.assign(this.data,p)}};paint(page,{themeId:'green',light:'day'})
  const game=/play\/play|session\/session/.test(route)
  assert(page.data.palette.includes('--font-body:'+(game?tokens['font-body']:'max(28rpx,15px)')))
 }
})
test('saved-word feedback follows the server-confirmed change, and empty saved lists can open learned words',async()=>{
 const old={get:api.get,all:api.all,put:api.put};let saved=false,fail=false
 const word=()=>({sense_id:'w1',en:'adventure',zh:'冒险',saved})
 api.all=async(_p,q)=>q.filter==='saved'&&!saved?[]:[word()]
 api.get=async()=>({})
 api.put=async()=>{if(fail)throw Error('未保存');saved=!saved}
 let page
 try{
  getApp().globalData.libraryTab=1;page=await open('/pages/library/library');assert.equal(page.data.rows.length,0)
  page.viewLearned();assert.equal(page.data.tab,0);assert.equal(page.data.rows[0].en,'adventure')
  await page.save(tap({i:0}));assert.equal(page.data.rows[0].saved,true);assert.match(page.data.bookmarkFeedback.text,/收藏好啦/)
  await page.save(tap({i:0}));assert.equal(page.data.rows[0].saved,false);assert.equal(page.data.bookmarkFeedback.text,'已取消收藏')
  page.setData({bookmarkFeedback:null});fail=true;await page.save(tap({i:0}));assert.equal(page.data.bookmarkFeedback,null);assert.equal(page.data.rows[0].saved,false)
 }finally{Object.assign(api,old);page?.onUnload()}
})
test('main tabs omit a back button while a companion task keeps its exit',()=>{
 const {state}=require('../app/lib/student-nav')
 for(const tab of require('../app/app.json').tabBar.list)assert.equal(state({route:tab.pagePath,data:{}}).back,false)
 assert.equal(state({route:'pages/station/station',data:{session:{id:'task'}}}).back,true)
 assert.equal(state({route:'pages/station/station',data:{result:{id:'task'}}}).back,true)
 assert.equal(state({route:'pages/settings/settings',data:{}}).back,true)
})
test('home lookup stays available to guests and review plan respects account access',async()=>{
 const get=api.get;api.get=async()=>{throw Object.assign(new Error('请先登录'),{code:'LOGIN_REQUIRED'})}
 let home
 try{
  home=await open('/pages/home/home');home.dictionary();assert.equal(navigate(),'/pages/dictionary/dictionary?view=words')
  const before=navigate();home.memoryPlan();assert.equal(home.data.authOpen,true);assert.equal(navigate(),before);home.closeAuth();home.setData({guestPreview:false});home.memoryPlan();assert.equal(navigate(),'/pages/spaced-review/spaced-review')
 }finally{api.get=get;home?.onUnload()}
})
test('profile tools retain learning records and separate saved words from wrong words',async()=>{
 const get=api.get;api.get=async()=>{throw Object.assign(new Error('请先登录'),{code:'LOGIN_REQUIRED'})}
 let page
 try{
  page=await open('/pages/profile/profile');page.setData({guest:false})
  page.use(tap({id:'wrong'}));assert.equal(getApp().globalData.libraryTab,2)
  page.use(tap({id:'saved'}));assert.equal(getApp().globalData.libraryTab,1)
  page.use(tap({id:'spaced'}));assert.equal(navigate(),'/pages/spaced-review/spaced-review')
  assert(page.data.common.some(item=>item.id==='rank'))
 }finally{api.get=get;page?.onUnload()}
})
test('advanced settings expand locally and leave account preferences intact',async()=>{
 const get=api.get;api.get=async()=>{throw Object.assign(new Error('请先登录'),{code:'LOGIN_REQUIRED'})}
 let page
 try{
  page=await open('/pages/settings/settings');const prefs=structuredClone(page.data.prefs)
  assert.equal(page.data.moreSettingsOpen,false);page.toggleMoreSettings();assert.equal(page.data.moreSettingsOpen,true)
  page.toggleMoreSettings();assert.equal(page.data.moreSettingsOpen,false);assert.deepEqual(page.data.prefs,prefs)
 }finally{api.get=get;page?.onUnload()}
})
