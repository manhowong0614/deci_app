const test=require('node:test'),assert=require('node:assert/strict')
const layout=require('../app/lib/lobby-layout')
const {refresh}=require('../app/lib/lobby-editor')
test('the textbook switch fits between practice and the bottom icons on compact and tall phones',()=>{
 const original=global.wx
 try{
  for(const [width,height,safe] of [[320,568,34],[375,667,0],[414,896,34]]){
   global.wx={getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,safeArea:{bottom:height-safe}})}
   const page={data:{studentNav:{height:68}},setData(patch){Object.assign(this.data,patch)}}
   refresh(page)
   const top=style=>parseFloat(style.slice(4)),short=height-safe<=700
   assert(top(page.data.dailyStyle)+(short?38:44)<=top(page.data.playStyle))
   assert(top(page.data.playStyle)+(short?55:66)<top(page.data.hintStyle))
   assert(top(page.data.hintStyle)+34<Math.min(...page.data.lobbyEntries.filter(item=>item.bottom).map(item=>item.y)))
  }
 }finally{global.wx=original}
})
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const touch=(x,y)=>({touches:[{clientX:x,clientY:y}]})
test('migrates old ordering, ignores corrupt positions, and retains every known entry',()=>{
 const v=layout.viewport(414,896,34,88),legacy=['profile','profile','javascript:bad','dictionary']
 const positions=layout.resolve({version:2,positions:{tools:{x:2,y:-1},dictionary:{x:NaN,y:.3},bad:{x:1,y:1}}},v,legacy)
 assert.deepEqual(Object.keys(positions).sort(),layout.defaultIds.slice().sort());assert.deepEqual(positions.tools,{x:1,y:0,free:true});assert.deepEqual(positions.dictionary,layout.defaults(v).dictionary)
 const migrated=layout.place(layout.resolve(null,v,legacy),v);assert(migrated.find(e=>e.id==='profile').x<migrated.find(e=>e.id==='dictionary').x)
 assert.deepEqual(layout.resolve(layout.snapshot(layout.defaults(v)),v,legacy),layout.defaults(v),'restoring defaults must override the legacy ordering on subsequent launches')
})
test('arbitrary positions and off-screen drags clamp to safe bounds on resize',()=>{
 for(const [w,h,safe,nav]of [[320,568,34,88],[320,720,0,68],[375,667,0,68],[414,896,34,88],[430,932,34,88]]){
  const v=layout.viewport(w,h,safe,nav),initial=layout.defaults(v),entries=layout.place(initial,v)
  for(const a of entries){assert(a.x>=0&&a.x+a.width<=w);assert(a.y>nav&&a.y+a.height<=h-safe);for(const b of entries)if(a.id!==b.id)assert(!layout.overlaps(a,b),'default layout overlap')}
  const moved=layout.move('tools',{x:37,y:217},43,29,v);assert.equal(moved.x,80);assert.equal(moved.y,246)
  initial.tools=layout.encode('tools',moved.x,moved.y,v)
  for(const direction of [-1,1]){const r=layout.move('tools',moved,direction*10000,direction*10000,v),b=layout.bounds('tools',v);assert(r.x>=b.minX&&r.x<=b.maxX);assert(r.y>=b.minY&&r.y<=b.maxY)}
  const resized=layout.place(initial,layout.viewport(320,568,34,88));for(const a of resized)assert(a.x>=0&&a.x+a.width<=320&&a.y+a.height<=534)
 }
})
test('unmoved icons reflow on a shorter screen while free coordinates remain unchanged',()=>{
 const wide=layout.viewport(414,896,0,68),narrow=layout.viewport(320,568,34,88),positions=layout.defaults(wide)
 positions.tools=layout.encode('tools',95,229,wide)
 const restored=layout.resolve(layout.snapshot(positions),narrow)
 assert.deepEqual(restored.tools,positions.tools)
 const remaining=layout.place(restored,narrow).filter(e=>e.id!=='tools')
 for(const a of remaining)for(const b of remaining)if(a.id!==b.id)assert(!layout.overlaps(a,b),'unmoved icons should retain the responsive default spacing')
})
test('free drag preserves exact release position and never moves another icon, including overlaps',async()=>{
 const get=api.get,previous=wx.getStorageSync(layout.storageKey);api.get=async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})};wx.setStorageSync(layout.storageKey,undefined);let p,q
 try{
  p=await open('/pages/home/home');const beforeNav=navigate(),before=structuredClone(p.lobbyPositions),a=p.data.lobbyEntries[0],b=p.data.lobbyEntries[1]
  p.beginLayoutEdit({...tap({id:a.id}),...touch(a.x+13,a.y+17)});p.moveLobbyIcon(touch(a.x+56,a.y+46));p.endLobbyDrag()
  const moved=p.data.lobbyEntries[0];assert(Math.abs(moved.x-a.x-43)<.001);assert(Math.abs(moved.y-a.y-29)<.001)
  for(const id of layout.defaultIds)if(id!==a.id)assert.deepEqual(p.lobbyPositions[id],before[id])
  p.beginLobbyDrag({...tap({id:a.id}),...touch(moved.x+13,moved.y+17)});p.moveLobbyIcon(touch(b.x+13,b.y+17));assert.equal(p.data.dragOverlap,true);p.endLobbyDrag();assert.deepEqual(p.lobbyPositions[b.id],before[b.id]);assert.equal(p.data.lobbyEntries[0].x,b.x)
  p.tapLobbyEntry(tap({id:b.id}));assert.equal(navigate(),beforeNav)
  p.finishLayoutEdit();const saved=wx.getStorageSync(layout.storageKey);q=await open('/pages/home/home');assert.deepEqual(q.lobbyPositions,saved.positions)
  q.beginLayoutEdit();q.restoreLobbyLayout();q.cancelLayoutEdit();assert.deepEqual(q.lobbyPositions,saved.positions);assert.deepEqual(wx.getStorageSync(layout.storageKey),saved)
  q.beginLayoutEdit();q.restoreLobbyLayout();q.finishLayoutEdit();assert.deepEqual(q.lobbyPositions,layout.defaults(q.lobbyViewport));assert.equal(q.data.lobbyEntries.length,11)
 }finally{api.get=get;wx.setStorageSync(layout.storageKey,previous);p?.onUnload?.();q?.onUnload?.()}
})
test('touch cancel discards a drag, storage failure keeps draft open, and mascot timers clean up',async()=>{
 const get=api.get,set=wx.setStorageSync;api.get=async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})};let p
 try{p=await open('/pages/home/home');p.greetMascot();assert.equal(p.data.mascotFrame,2);p.beginLayoutEdit();const before=structuredClone(p.lobbyPositions),a=p.data.lobbyEntries[0];p.beginLobbyDrag({...tap({id:a.id}),...touch(a.x,a.y)});p.moveLobbyIcon(touch(a.x+80,a.y+33));p.cancelLobbyDrag();assert.deepEqual(p.lobbyPositions,before);wx.setStorageSync=()=>{throw Error('full')};p.finishLayoutEdit();assert.equal(p.data.layoutEditing,true);assert(p.data.layoutMessage.includes('重试'));p.cancelLayoutEdit();p.stopMascot();assert.equal(p.data.mascotFrame,0);assert.equal(p.data.mascotSpeech,'')}finally{api.get=get;wx.setStorageSync=set;p?.onUnload?.()}
})
