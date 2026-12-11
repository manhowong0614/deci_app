const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap}=require('./mini-pages.cjs')
const {create}=require('../app/lib/game-session')
function fake(){return {...create(),data:{},setData(patch){Object.assign(this.data,patch)}}}
test('using a spelling card requires confirmation and submits the dedicated action',async()=>{
 const p=fake(),sent=[],original=wx.showModal
 p.data={round:{spelling_card_count:3}}
 p.action=action=>sent.push(action)
 try{
  wx.showModal=opts=>opts.success({confirm:false})
  await p.useSpellingCard();assert.deepEqual(sent,[])
  wx.showModal=opts=>opts.success({confirm:true})
  await p.useSpellingCard();assert.deepEqual(sent,['tool_hint'])
  p.data.round.spelling_card_count=0
  await p.useSpellingCard();assert.deepEqual(sent,['tool_hint'])
 }finally{wx.showModal=original}
})
test('switching from a dragged H04 interval to a preset submits the selected preset',()=>{
 const p=fake(),sent=[]
 p.data={round:{game:'H04'},item:{played:['prompt']},face:{duration_ms:3000},media:[{key:'prompt'}],choices:[{id:'b',bounds:[1200,1800]}],bounds:[300,600],rangeDirty:true,pendingChoice:'',fields:[]}
 p.choose=e=>sent.push(e.currentTarget.dataset.id)
 p.selectChoice(tap({id:'b'}));assert.equal(p.data.rangeDirty,false);assert.deepEqual(p.data.bounds,[1200,1800]);p.primary();assert.deepEqual(sent,['b'])
 p.data.waveWidth=320;p.data.face={duration_ms:3000}
 p.moveWave({...tap({index:0}),detail:{source:'touch',x:60}})
 assert.equal(p.data.pendingChoice,'');assert.equal(p.data.rangeDirty,true)
})
test('three-level ordering stays within its visible slots and can be edited',()=>{
 const p=fake();p.data={choices:['a','b','c','d'].map(id=>({id,label:id})),order:[]}
 for(const id of ['a','b','c','d'])p.piece(tap({id}))
 assert.deepEqual(p.data.order,['a','b','c']);assert.equal(p.data.orderSelected.d,undefined)
 p.piece(tap({id:'b'}));p.piece(tap({id:'d'}));assert.deepEqual(p.data.order,['a','c','d'])
})
test('saved voice metadata can be synchronized after returning to an interrupted round',async()=>{
 const original={get:api.get,post:api.post},writes=[]
 let r={id:'voice-recovery',game:'S01',source:'unit',state:'active',scoring:'completion',actual_count:1,current_form_id:'f',score:{completed:0},items:[{form_id:'f',phase:0,status:'open',face:{media:{sample:'/deci/static/assets/voice/book.wav'}},clips:[],played:[]}]}
 wx.setStorageSync('deci.clips.voice-recovery',{f:[{id:'one',path:'/local/one.wav',duration:1000,checked:true},{id:'two',path:'/local/two.wav',duration:1000,checked:true}]})
 api.get=async()=>r
 api.post=async(path,body)=>{writes.push(body);if(body.action==='record')r={...r,items:[{...r.items[0],clips:[...r.items[0].clips,body.clip_id]}]};if(body.action==='compare')r={...r,items:[{...r.items[0],compared:true}]};return {round:r,feedback:{verdict:'recorded'}}}
 try{
  const p=await open('/gameplay/session/session?id=voice-recovery');p.beginGame()
  assert(p.data.clipList.every(clip=>!clip.registered));assert.equal(p.data.canCompare,false)
  p.primary();assert.equal(writes.length,0)
  await p.submitSaved(tap({id:'one'}));await p.submitSaved(tap({id:'two'}))
  assert(p.data.clipList.every(clip=>clip.registered));assert.equal(p.data.canCompare,false)
  r={...r,items:[{...r.items[0],played:['sample']}]};await p.reload()
  assert.equal(p.data.canCompare,true);await p.primary();assert.equal(p.data.echoCompared,true)
  const count=writes.length;p.primary();assert.equal(writes.length,count)
  p.onUnload()
 }finally{Object.assign(api,original)}
})
test('unheard audio never submits an answer and opening guidance stops recording',()=>{
 const p=fake();let sent=0,stopped=0
 p.data={round:{game:'H02'},item:{played:[]},media:[{key:'prompt'}],mediaPending:true,fields:[],pendingChoice:'a'};p.choose=()=>sent++
 p.primary();assert.equal(sent,0)
 p.data.recording=true;p.recorder={stop(){stopped++}};p.showGuide();assert.equal(stopped,1);assert.equal(p.data.guideOpen,true)
})
test('the active audio track clears on stop without completing, and cannot play into the mic',async()=>{
 const p=fake(),previous=wx.createInnerAudioContext
 let started=0,reported=0
 wx.createInnerAudioContext=()=>({onEnded(){},onError(){},destroy(){},play(){started++}})
 p.setData({item:{form_id:'x',played:[]},face:{media:{first:'/deci/static/first.wav'}},clipList:[{id:'one',path:'/local/one.wav'}]})
 p.action=()=>{reported++}
 try{
  const audio=p.listen(tap({key:'first'}))
  assert.equal(p.data.playingTrack,'media:first');assert.equal(started,1)
  p.stopAudio();await audio
  assert.equal(p.data.playingTrack,'');assert.equal(reported,0)
  p.setData({recording:true})
  await p.listen(tap({key:'first'}));await p.playback(tap({id:'one'}))
  assert.equal(started,1)
 }finally{wx.createInnerAudioContext=previous}
})
test('cold W03 instructions and saved guidance are distinct from the choice-and-rewrite mode',()=>{
 const {guideFor,guideKey}=require('../app/lib/game-guide')
 const normal={game:'W03',source:'unit',scoring:'first',cold:false,items:[]},cold={...normal,cold:true}
 assert.notEqual(guideKey(normal),guideKey(cold))
 assert.equal(guideFor(cold,{name:'蜘蛛'}).subtitle,'独立写回完整搭配')
})
test('settlement failures preserve a pending round with an actionable retry message',async()=>{
 const post=api.post,p=fake()
 p.data={round:{id:'pending',state:'pending',game:'W01',items:[],actual_count:1},settleError:''};p.query={id:'pending'}
 api.post=async()=>{throw new Error('连接中断')}
 try{await assert.rejects(p.settlePending());assert.equal(p.data.round.state,'pending');assert.match(p.data.settleError,/重试/)}finally{api.post=post}
})
