const assert=require('node:assert/strict')
const test=require('node:test')
const {api,tap}=require('./mini-pages.cjs')
const games=require('../app/lib/published-games')
const {guide}=require('../app/gameplay/shared/game-guide')
const {themes}=require('../app/lib/appearance')

function load(entry){
 const [route,qs]=entry.route.split('?'),file=require.resolve('../app'+route)
 const old=global.Page
 let p
 global.Page=def=>{p={...def,data:structuredClone(def.data),setData(patch){Object.assign(this.data,patch)}}}
 try{delete require.cache[file];require(file)}finally{global.Page=old}
 return [p,Object.fromEntries(new URLSearchParams(qs))]
}

test('六类 18 款逐个进入，都先显示不同规则，取消不读取题目也不开局',async()=>{
 const modal=wx.showModal,back=wx.navigateBack,preview=api.coursePreview
 const contents=new Set()
 let next,cancelled=0,calls=0
 wx.showModal=o=>{assert(!next);next=o}
 wx.navigateBack=()=>{cancelled++}
 api.coursePreview=async()=>{calls++;throw Error('must not reach network')}
 try{
  for(const group of games.groups){
   assert.equal(group.games.length,3)
   for(const entry of group.games){
    const [p,q]=load(entry),rule=guide(entry.id)
    assert(rule?.steps.length===3,entry.id)
    const pending=p.onLoad(q);p.onShow()
    assert.equal(p.data.deciAbility,group.label)
    assert.equal(p.data.deciIcon,group.icon)
    assert(p.data.deciPalette.includes('--paper:'+themes[0].day.paper))
    const options=next;next=null
    assert.equal(options.title,entry.name)
    assert.equal(options.confirmText,'开始练习')
    assert(options.content.includes(rule.steps[0]));assert.match(options.content,/不发地图星或金币/)
    contents.add(options.content)
    assert.equal(calls,0)
    await p.retry();assert.equal(next,null)
    options.success({confirm:false,cancel:true});await pending
    assert.equal(calls,0)
    p.onUnload()
   }
  }
  assert.equal(contents.size,18);assert.equal(cancelled,18)
 }finally{wx.showModal=modal;wx.navigateBack=back;api.coursePreview=preview}
})

test('standalone game recolors its shared chrome without restarting its current round',async()=>{
 const storage='deci.ui.appearance',cached=wx.getStorageSync(storage),preview=api.coursePreview,modal=wx.showModal
 const [page,q]=load(games.entries.maze)
 let prompt,loads=0
 api.coursePreview=async()=>{loads++;throw Error('do not open a round')}
 wx.showModal=options=>{prompt=options}
 try{
  const entering=page.onLoad(q)
  assert.equal(page.data.deciNight,false)
  wx.setStorageSync(storage,{themeId:'green',light:'night',shopTheme:'sky'})
  page.onShow()
  assert(page.data.deciNight)
  assert(page.data.deciPalette.includes('--paper:#203952'))
  assert.equal(page.data.deciAbility,'认词')
  assert.equal(loads,0)
  prompt.success({confirm:false});await entering
 }finally{page.onUnload();wx.setStorageSync(storage,cached);api.coursePreview=preview;wx.showModal=modal}
})

test('确认后才启动；重开和换课确认，取消不覆盖旧局',async()=>{
 const modal=wx.showModal,preview=api.coursePreview,windowInfo=wx.getWindowInfo
 let next,sequence=0
 const writes=[]
 const deadBoard=n=>({id:`match-guide-test-${n}`,lesson_no:1,elapsed:4,total:1,matched:0,complete:false,cards:[]})
 wx.showModal=o=>{assert(!next);next=o}
 wx.getWindowInfo=()=>({statusBarHeight:24})
 const answer=async(pending,confirm)=>{const options=next;assert(options);next=null;options.success({confirm});await pending}
 api.coursePreview=async(method,path,body)=>{
  if(path==='/lessons')return {lessons:[{lesson_no:1,unit_no:1,match_pairs:1},{lesson_no:2,unit_no:1,match_pairs:1}]}
  if(path.startsWith('/lesson?'))return {unit_no:1,pair_count:1,sounds:null}
  assert.equal(method,'POST');assert.equal(path,'/rounds');writes.push(body.lesson_no)
  return {...deadBoard(++sequence),lesson_no:body.lesson_no}
 }
 let p
 try{
  const [page,query]=load(games.entries.match);p=page
  const pending=p.onLoad(query);p.onShow()
  assert.deepEqual(writes,[])
  await answer(pending,true)
  assert.equal(p.data.round.id,'match-guide-test-1')
  assert(p.visible)
  await answer(p.repeat(),false)
  assert.equal(p.data.round.id,'match-guide-test-1')
  assert.deepEqual(writes,[1])
  const same=p.pickLesson(tap({lesson:1}));assert.equal(next,null);await same
  await answer(p.pickLesson(tap({lesson:2})),true)
  assert.equal(p.data.round.id,'match-guide-test-2')
  assert.deepEqual(writes,[1,2])
  await answer(p.repeat(),true)
  assert.deepEqual(writes,[1,2,2])
 }finally{p?.onUnload();wx.showModal=modal;wx.getWindowInfo=windowInfo;api.coursePreview=preview}
})

test('弹框失败可以重试，页面离开后迟到的确认不能开局',async()=>{
 const modal=wx.showModal,preview=api.coursePreview
 const [p,q]=load(games.entries['word-vault'])
 let options,opened=0
 wx.showModal=o=>{options=o}
 api.coursePreview=async()=>{opened++}
 try{
  const first=p.onLoad(q)
  options.fail({});await first
  assert.equal(p.data.loading,false);assert.equal(p.data.guideRetry,true);assert.match(p.data.error,/玩法说明/)
  const again=p.retry();p.onUnload()
  options.success({confirm:true});await again
  assert.equal(opened,0)
 }finally{wx.showModal=modal;api.coursePreview=preview}
})

test('声音快递和饼干屋不用等待非必需的音效资源就能开局',async()=>{
 const {coursePreview,base}=api
 api.base=()=>base()+'-delayed-effect-fixture'
 const cases=[['courier','sound-courier'],['mine','letter-mine']]
 try{
  for(const [id,game] of cases){
   let effectsReady,lookupDone=false,timer
   const effects=new Promise(resolve=>{effectsReady=()=>{lookupDone=true;resolve({sounds:{correct:'/effect.mp3'}})}})
   const [page,query]=load(games.entries[id])
   api.coursePreview=async(method,path,body)=>{
    if(path==='/lessons')return {lessons:[{lesson_no:1,unit_no:1,preview_modes:{listen:1}}]}
    if(path.startsWith('/lesson?'))return effects
    if(method==='GET')throw Object.assign(Error('no saved round'),{code:'ROUND_NOT_FOUND'})
    assert.equal(body.game,game)
    return {id:`preview-before-audio-${game}`,game,lesson_no:1,total:1,done:0,complete:true}
   }
   try{
    const loaded=await Promise.race([page.onLoad(query).then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),500)})])
    assert(loaded,game)
    assert.equal(page.data.run?.game,game,page.data.error)
    assert.equal(lookupDone,false)
   }finally{clearTimeout(timer);effectsReady();page.onUnload()}
  }
 }finally{Object.assign(api,{coursePreview,base})}
})
