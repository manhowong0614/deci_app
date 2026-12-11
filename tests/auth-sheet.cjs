const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,navigate}=require('./mini-pages.cjs'),auth=require('../app/lib/auth-sheet')
test('login stays on the same page, requires consent, and serializes repeated taps',async()=>{
 const original=api.signIn;let calls=0,release,refreshes=0
 api.signIn=()=>{calls++;return new Promise(r=>{release=r})}
 const config={data:{book:'same-book'}};auth.attach(config)
 const page={...config,route:'pages/home/home',data:{...config.data},setData(p){Object.assign(this.data,p)},async reload(){refreshes++}}
 try{
  page.openSignin();await page.confirmAuth();assert.equal(calls,0);assert(page.data.authError)
  page.showAuthPolicy({currentTarget:{dataset:{view:'privacy'}}});assert(page.data.authPolicyParagraphs.length);page.closeAuthPolicy();assert.equal(page.data.authAgreed,false)
  page.toggleAuthAgreement();const first=page.confirmAuth();await page.confirmAuth();assert.equal(calls,1);page.closeAuth();assert.equal(page.data.authOpen,true)
  release();await first;assert.equal(page.data.authOpen,false);assert.equal(page.route,'pages/home/home');assert.equal(page.data.book,'same-book');assert.equal(refreshes,1)
 }finally{api.signIn=original}
})
test('a failed login leaves the consent and page in place for retry',async()=>{
 const original=api.signIn;api.signIn=async()=>{throw Error('连接暂时不可用')}
 const p={data:{},setData(d){Object.assign(this.data,d)}};auth.attach(p)
 try{p.openSignin();p.toggleAuthAgreement();await p.confirmAuth();assert.equal(p.data.authOpen,true);assert.equal(p.data.authAgreed,true);assert.equal(p.data.authBusy,false);assert.equal(p.data.authError,'连接暂时不可用')}finally{api.signIn=original}
})
test('native custom tab bar hides during login and restores after closing or successful login',async()=>{
 const original=api.signIn;api.signIn=async()=>{}
 const hidden=[],p={data:{},setData(d){Object.assign(this.data,d)},getTabBar(){return {setOverlayHidden(value){hidden.push(value)}}}}
 auth.attach(p)
 try{p.openSignin();assert.equal(hidden.at(-1),true);p.showAuthPolicy({currentTarget:{dataset:{view:'privacy'}}});p.closeAuthPolicy();assert.equal(hidden.at(-1),true);p.closeAuth();assert.equal(hidden.at(-1),false);p.openSignin();p.toggleAuthAgreement();await p.confirmAuth();assert.equal(hidden.at(-1),false)}finally{api.signIn=original}
})
test('legacy sign-in links hand the login request to the home page instead of consuming it on the old route',async()=>{
 const get=api.get;api.get=async()=>{throw Object.assign(new Error('请先登录'),{code:'LOGIN_REQUIRED'})}
 let old,home
 try{old=await open('/pages/signin/signin');assert.equal(navigate(),'/pages/home/home');assert.equal(getApp().globalData.authRequested,true);home=await open(navigate());assert.equal(home.data.authOpen,true);assert.equal(getApp().globalData.authRequested,undefined)}finally{api.get=get;old?.onUnload?.();home?.onUnload?.()}
})
