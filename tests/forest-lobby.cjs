const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,navigate,tap}=require('./mini-pages.cjs')
test('standalone lobby keeps its original modules, real balance, and permanent home tab-bar suppression',async()=>{
 const get=api.get;api.get=async route=>route==='/me'?{book_id:'b',unit_id:'u',balance:128,preferences:{}}:route==='/books'?{items:[{id:'b',edition:'人教',volume:'上册',units:[]}]}:route==='/check-in/today'?{state:'pending'}:route==='/lottery'?{can_draw:true}:{}
 let p;try{p=await open('/pages/home/home');assert.equal(p.data.lobbyMode,true);assert.equal(p.data.balance,128);for(const id of ['material','map','words','dictionary','review','wrong','station','garden','notebook','rank','daily','inbox'])assert(p.data.tools.some(t=>t.id===id),'Preserve '+id);const hidden=[];p.getTabBar=()=>({setOverlayHidden:v=>hidden.push(v)});p.showModules();p.closeModules();assert.equal(hidden.at(-1),true);p.useTool(tap({id:'words'}));assert.match(navigate(),/book=b&unit=u/);p.useTool(tap({id:'material'}));assert.equal(navigate(),'/pages/course-route/course-route?view=map&picker=1');p.openCourseMatch();assert.equal(navigate(),'/gameplay/word-match/word-match')}finally{api.get=get;p?.onUnload?.()}
})
test('guest can play or look up words, and login stays in the lobby without revealing the old bottom bar',async()=>{
 const get=api.get;api.get=async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})}
 let p;try{p=await open('/pages/home/home');p.openCourseMatch();assert.equal(navigate(),'/gameplay/word-match/word-match');assert.equal(p.data.authOpen,false);p.showModules();p.useTool(tap({id:'dictionary'}));assert.equal(navigate(),'/pages/dictionary/dictionary?view=words');const before=navigate(),hidden=[];p.getTabBar=()=>({setOverlayHidden:v=>hidden.push(v)});p.review();assert.equal(p.data.authOpen,true);assert.equal(navigate(),before);p.closeAuth();assert.equal(hidden.at(-1),true);assert.equal(p.data.lobbyMode,true)}finally{api.get=get;p?.onUnload?.()}
})
test('check-in only claims a server-ready reward and serializes repeated taps',async()=>{
 const old={get:api.get,post:api.post};let state='pending',writes=0,release
 api.get=async route=>route==='/me'?{balance:0,preferences:{}}:route==='/books'?{items:[]}:route==='/check-in/today'?{state,day:'2026-12-10'}:{}
 api.post=async(path,body)=>{assert.equal(path,'/check-in/claim');assert.equal(body.day,'2026-12-10');writes++;await new Promise(r=>{release=r});state='claimed';return {xp_awarded:7}}
 let p;try{p=await open('/pages/home/home');await p.checkIn();assert.equal(writes,0);state='ready';await p.reload();const first=p.checkIn();await p.checkIn();assert.equal(writes,1);release();await first;assert.equal(p.data.checkIn.state,'claimed');await p.checkIn();assert.equal(writes,1)}finally{Object.assign(api,old);p?.onUnload?.()}
})
