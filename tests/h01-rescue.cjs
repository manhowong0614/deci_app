const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,dialogs}=require('./mini-pages.cjs')
const {viewFor}=require('../app/gameplay/session/h01-rescue')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(check){for(let n=0;!check();n++){assert(n<150,'interaction did not finish');await wait(15)}}
function round(phase=0){return {id:'rescue-test',game:'H01',source:'free',free_practice:true,state:'active',book_id:'b',unit_id:'u',actual_count:1,current_form_id:'f',items:[{form_id:'f',phase,status:'open',played:[],face:{media:{[phase?'second':'first']:'/deci/static/assets/voice/book.wav'},choices:phase?[{id:'second-wrong',label:'quite'},{id:'second-right',label:'quiet'}]:[{id:'first-right',label:'quiet'},{id:'first-wrong',label:'quick'}]}}]}}
async function fixture(duration=90){
  const saved={get:api.get,post:api.post,audio:wx.createInnerAudioContext},calls=[],control={failAnswer:false}
  let current=round(),wrong=false
  api.get=async route=>route.endsWith('/units/u')?{games:[]}:structuredClone(current)
  api.post=async(route,body)=>{
    calls.push({route,body:structuredClone(body)})
    if(route.endsWith('/settle'))return {game_completed:true,correct:wrong?0:1,incorrect:wrong?1:0,free_practice:true}
    if(body.action==='play'){
      assert.equal(body.media_id,current.items[0].phase?'second':'first')
      current.items[0].played.push(body.media_id)
      return {round:structuredClone(current),feedback:{verdict:'played'}}
    }
    if(control.failAnswer)throw Object.assign(new Error('offline'),{network:true})
    if(body.answer.choice_id.endsWith('wrong')){wrong=true;return {round:structuredClone(current),feedback:{verdict:'incorrect'}}}
    if(!current.items[0].phase){current=round(1);return {round:structuredClone(current),feedback:{verdict:'stage_completed'}}}
    current.items[0]={...current.items[0],status:'done',completed:true,first:wrong?'incorrect':'correct'}
    current.state='pending';current.current_form_id=null
    return {round:structuredClone(current),feedback:{verdict:'correct',explanation:'quiet · 安静的'}}
  }
  wx.createInnerAudioContext=()=>{let ended,timer;return {onEnded(fn){ended=fn},onError(){},play(){timer=setTimeout(()=>ended?.(),duration)},destroy(){clearTimeout(timer)}}}
  const p=await open('/gameplay/session/session?id=rescue-test')
  return {p,calls,control,answers:()=>calls.filter(c=>c.body?.action==='answer'),close(){p.onUnload();api.get=saved.get;api.post=saved.post;wx.createInnerAudioContext=saved.audio;dialogs.length=0}}
}

test('route counts only server-completed words and preserves skipped positions',()=>{
  const r={actual_count:3,current_form_id:'c',items:[{form_id:'a',completed:true,status:'done'},{form_id:'b',completed:true,status:'revealed'},{form_id:'c',status:'open'}]}
  const v=viewFor(r,{item:r.items[2],choices:[]})
  assert.equal(v.done,1);assert.equal(v.position,3)
  assert.deepEqual(v.route.map(n=>[n.lit,n.skipped,n.current]),[[true,false,false],[false,true,false],[false,false,true]])
})

test('students can point while listening, retarget, and finish both stations without confirm buttons or modal acknowledgements',async()=>{
  const f=await fixture(150),{p}=f
  try{
    const listening=p.rescueListen();assert.equal(p.data.playing,true);assert.equal(p.working,true)
    p.rescueChoose(tap({id:'first-wrong'}));assert.equal(p.data.pendingChoice,'first-wrong')
    p.rescueChoose(tap({id:'first-right'}));assert.equal(p.data.pendingChoice,'first-right')
    assert.equal(f.answers().length,0,'a partial listen never submits')
    await listening
    await until(()=>p.data.rescue.phase===1&&!p.data.mediaPending)
    assert.equal(p.data.gameTransition,null);assert.equal(p.data.rescue.done,0)
    assert.equal(p.data.rescueLearned,null,'first station must not reveal the word')
    assert.deepEqual(f.answers().map(c=>c.body.answer.choice_id),['first-right'])
    p.rescueChoose(tap({id:'second-right'}))
    await until(()=>p.data.round.state==='settled')
    assert.equal(p.data.rescue.done,1);assert.equal(p.data.receipt.correct,1)
    assert.equal(p.data.rescueLearned.word,'quiet');assert.equal(f.answers().length,2)
    assert.equal(f.calls.filter(c=>c.route.endsWith('/settle')).length,1)
  }finally{f.close()}
})

test('quick retargets send just the last cave and an incorrect choice can be changed without replaying',async()=>{
  const f=await fixture(),{p}=f
  try{
    await p.action('play',{media_id:'first'})
    p.rescueChoose(tap({id:'first-wrong'}));await wait(50)
    p.rescueChoose(tap({id:'first-right'}));p.rescueChoose(tap({id:'first-right'}))
    await until(()=>p.data.rescue.phase===1)
    assert.deepEqual(f.answers().map(c=>c.body.answer.choice_id),['first-right'])
    await p.action('play',{media_id:'second'})
    p.rescueChoose(tap({id:'second-wrong'}));await until(()=>p.data.rescueMiss==='second-wrong')
    assert.equal(p.data.rescue.done,0)
    p.rescueChoose(tap({id:'second-right'}));assert.equal(p.data.rescueMotion,'')
    await until(()=>p.data.round.state==='settled')
    assert.equal(p.data.receipt.incorrect,1,'correction retains the first error')
  }finally{f.close()}
})

test('dragging can change direction before release; cancelled gestures never submit',async()=>{
  const f=await fixture(),{p}=f
  try{
    await p.action('play',{media_id:'first'})
    p.rescueDragStart();p.rescueDrag({detail:{source:'touch',x:290}})
    assert.equal(p.data.pendingChoice,'first-wrong')
    p.rescueDrag({detail:{source:'touch',x:0}});assert.equal(p.data.pendingChoice,'first-right')
    await wait(280);assert.equal(f.answers().length,0)
    p.rescueDragEnd({type:'touchend'});await until(()=>p.data.rescue.phase===1)
    assert.equal(f.answers().length,1)
    await p.action('play',{media_id:'second'})
    p.rescueDragStart();p.rescueDrag({detail:{source:'touch',x:290}});p.rescueDragEnd({type:'touchcancel'})
    await wait(300);assert.equal(f.answers().length,1);assert.equal(p.data.pendingChoice,'')
  }finally{f.close()}
})

test('pause cancels a partial listen and queued movement, and continuous audio can be resumed explicitly',async()=>{
  const f=await fixture(180),{p}=f
  try{
    p.rescueChoose(tap({id:'first-right'}))
    const audio=p.rescueListen();await wait(25);p.rescueToggleAuto();await audio
    assert.equal(p.data.playing,false);assert.equal(p.data.mediaPending,true)
    await wait(270);assert.equal(f.answers().length,0)
    await p.rescueListen();await until(()=>p.data.rescue.phase===1)
    await wait(150);assert.equal(p.data.mediaPending,true,'disabled continuous audio does not start the second station')
    p.rescueToggleAuto();await until(()=>!p.data.mediaPending)
    assert.equal(p.data.rescueAuto,true)
  }finally{f.close()}
})

test('network failures do not grant progress and retry preserves the same answer submission',async()=>{
  const f=await fixture(),{p}=f
  try{
    await p.action('play',{media_id:'first'});f.control.failAnswer=true
    p.rescueChoose(tap({id:'first-right'}));await until(()=>p.data.retryPending)
    await until(()=>p.data.rescueMotion==='')
    assert.equal(p.data.rescue.done,0);assert.equal(p.data.gameTransition,null)
    const submission=p.pendingAction.body.submission_id
    f.control.failAnswer=false;await p.retry()
    assert.equal(f.answers().at(-1).body.submission_id,submission)
    assert.equal(p.data.rescue.phase,1)
  }finally{f.close()}
})

test('leaving or opening help cancels a queued entry',async()=>{
  const f=await fixture(),{p}=f
  try{
    await p.action('play',{media_id:'first'})
    p.rescueChoose(tap({id:'first-right'}));p.showGuide()
    await wait(300);assert.equal(f.answers().length,0)
    p.beginGame();p.rescueChoose(tap({id:'first-right'}));p.onHide()
    await wait(300);assert.equal(f.answers().length,0)
  }finally{f.close()}
})
