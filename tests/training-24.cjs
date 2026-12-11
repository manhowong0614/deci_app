const isOssImage=value=>/^https:\/\/[^/]+\/deci\/images\/[a-f0-9]{64}\.(?:png|jpg|svg|webp)$/.test(value)
const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const forms=require(process.env.DECI_TEST_FORMS)
const fs=require('node:fs'),path=require('node:path'),warmed=new Set()
function capture(name,page){if(!process.env.DECI_GAME_STATES)return;fs.mkdirSync(process.env.DECI_GAME_STATES,{recursive:true});fs.writeFileSync(path.join(process.env.DECI_GAME_STATES,name+'.json'),JSON.stringify(page.data))}
wx.getImageInfo=options=>{
  assert(isOssImage(options.src),'Invalid OSS scene image '+options.src)
  warmed.add(options.src);queueMicrotask(()=>options.success({width:750,height:1332}))
}
const storage=new Map()
const realStorage=wx.getStorageSync,realSet=wx.setStorageSync
wx.getStorageSync=key=>storage.get(key)||realStorage(key)
wx.setStorageSync=(key,value)=>{storage.set(key,value);realSet(key,value)}
wx.createInnerAudioContext=()=>({onEnded(fn){this.end=fn},onError(){},destroy(){},play(){queueMicrotask(()=>this.end())}})
function write(page,text){page.type({detail:{value:text}});return page.primary()}
async function respond(page){
  if(page.data.guideOpen)page.beginGame()
  const g=page.data.game.id, key=forms[g].answer
  for(const media of page.data.media)await page.listen(tap({key:media.key}))
  switch(g){
    case 'H01': {
      const form=page.data.item.form_id,phase=page.data.item.phase
      page.rescueChoose(tap({id:key.stations[phase]}))
      for(let n=0;page.working||(page.data.round.state==='active'&&page.data.item?.form_id===form&&page.data.item?.phase===phase);n++){assert(n<100);await new Promise(resolve=>setTimeout(resolve,20))}
      break
    }
    case 'H02': case 'H03': case 'R07': page.selectChoice(tap({id:key.choices[0]}));await page.primary();break
    case 'H04': page.changeBound({...tap({index:1}),detail:{value:500}});page.selectChoice(tap({id:key.segment}));assert.equal(page.data.rangeDirty,false);await page.primary();break
    case 'H05': case 'R04': case 'R05': case 'R06': case 'R08':
      for(const [field,value] of Object.entries(key.combinations[0]))page.field(tap({key:field,value}))
      await page.primary();break
    case 'R01': case 'R03': {
      const cards=page.data.cards
      const pair=g==='R01'?(cards.some(c=>c.label==='book')?['book','书']:['map','地图']):key.pair
      for(const label of pair)await page.card(tap({id:cards.find(c=>c.label===label).id}))
      break
    }
    case 'R02': case 'W01': case 'W02': case 'W05': await write(page,key.accepted[0]);break
    case 'W03': if(page.data.textMode)await write(page,key.accepted[0]);else{page.selectChoice(tap({id:key.choice}));await page.primary()}break
    case 'R09': for(const id of key.orders[0])page.piece(tap({id}));await page.primary();break
    case 'W04':
      for(const [i,scene] of key.scenes.entries())for(const [slot,id] of Object.entries(scene[0])){page.cargoSlot(tap({scene:i,key:slot}));page.loadCargo(tap({scene:i,id}))}
      await page.primary();break
    case 'W06':for(const [field,values] of Object.entries(key.accepted))page.field({currentTarget:{dataset:{key:field}},detail:{value:values[0]}});await page.primary();break
    default:
      // Hardware recording is tested separately; exercise validated local clip
      // submission, compare and retention through the actual page controls.
      for(let i=0;i<(g==='S01'?2:1);i++){
        page.setData({draft:{id:'clip-'+g+i,path:'/local/test.wav',duration:1000,checked:true}})
        await page.acceptClip()
      }
      if(g==='S01'){await page.primary();await page.complete(tap({id:'clip-S010'}))}
  }
  assert.deepEqual(dialogs,[])
}
async function main(){
  await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
  const browse=await open('/pages/training/training')
  assert.equal(browse.data.view,'map')
  assert.equal(browse.data.games.length,24)
  await browse.trainingGame(tap({game:'W06'}))
  assert.equal(browse.data.selected.id,'W06')
  const get=api.get
  try{
    api.get=async path=>{
      assert(path.endsWith('/map'),'unpublished units must not request playable content')
      return {units:[{unit_id:'unpublished',title:'Not published',published:false,unlocked:false,total:10}]}
    }
    const unpublished=await open('/pages/training/training?book=unpublished&unit=unpublished')
    assert.equal(unpublished.data.view,'map')
    assert.equal(unpublished.data.games.length,24)
    await unpublished.trainingGame(tap({game:'R01'}))
    assert.equal(unpublished.data.selected.id,'R01')
    await unpublished.selectUnit(tap({i:0}))
    assert.equal(unpublished.data.view,'map')
    assert(unpublished.data.notice.includes('待发布'))
  }finally{api.get=get}
  const unit=await open('/pages/training/training?book='+process.env.DECI_TEST_BOOK+'&unit='+process.env.DECI_TEST_UNIT)
  assert.equal(unit.data.games.length,24)
  const catalog=await api.get('/training/games');assert.equal(catalog.items.length,24)
  assert.equal(unit.data.missionCards.length,6)
  const starter=unit.data.starter
  assert(starter?.pick)
  await unit.mission(tap({id:starter.id}))
  const byMission=await open(navigate())
  assert.equal(byMission.data.round.game,starter.pick.game)
  assert.equal(byMission.data.round.word_tier,'all')
  assert.equal(byMission.data.round.actual_count,starter.pick.count)
  await api.post('/training/rounds/'+byMission.data.round.id+'/abandon');byMission.onUnload()
  let firstRound
  for(const game of unit.data.games){
    await unit.trainingGame(tap({game:game.id}));assert.equal(unit.data.optionsOpen,false);let page=await open(navigate())
    assert.equal(page.data.round.game,game.id);assert.equal(page.data.round.word_tier,'all')
    assert.equal(page.data.guideOpen,false)
    page.showGuide();assert.equal(page.data.guideOpen,true)
    capture(game.id+'-guide',page)
    if(game.id==='R01'){firstRound=page.data.round.id;capture('first-guide',page)}
    page.beginGame()
    capture(game.id+'-active',page)
    if(game.id==='R02'){
      // Server commits the first answer; transport loses the response. The same
      // submission and HTTP idempotency key must be used on retry.
      const request=wx.request;let seen
      wx.request=opts=>{if(!opts.url.endsWith('/actions'))return request(opts);seen={body:structuredClone(opts.data),key:opts.header['Idempotency-Key']};wx.request=retry=>{if(retry.url.endsWith('/actions')){assert.deepEqual(retry.data,seen.body);assert.equal(retry.header['Idempotency-Key'],seen.key)}return request(retry)};return request({...opts,success:()=>opts.fail()})}
      await write(page,forms.R02.answer.accepted[0]);assert(page.data.retryPending)
      dialogs.length=0;await page.retry();wx.request=request
    }
    if(game.id==='W01'){await write(page,'recieve');assert.equal(page.data.text,'recieve');assert.equal(page.data.experience.tone,'retry');capture('retry-word',page)}
    for(let i=0;page.data.round.state==='active';i++){assert(i<15);await respond(page);assert(page.data.experience.done<=page.data.round.actual_count);if(game.id==='R01'&&i===0)capture('pair-success',page)}
    assert.equal(page.data.round.state,'settled',game.id)
    assert.equal(page.data.receipt.game_completed,true,game.id)
    capture(game.id+'-result',page)
    if(game.id[0]==='S')assert.equal(page.data.receipt.accuracy,null)
    else assert.equal(page.data.receipt.incorrect,game.id==='W01'?1:0,game.id)
    if(game.id==='W01'){assert.equal(page.data.experience.corrected,1);capture('word-result',page)}
    if(game.id==='S01')capture('voice-result',page)
    page=await open('/pages/session/session?id='+page.data.round.id)
    assert.deepEqual(page.data.receipt,await api.post('/training/rounds/'+page.query.id+'/settle'))
    console.log('PASS '+game.id)
  }
  const independent=await api.post('/training/rounds',{source:'unit',book_id:unit.data.unit.book_id,unit_id:unit.data.unit.unit_id,game:'W03',difficulty:'normal',word_tier:'all',count:5,cold:true})
  const cold=await open('/gameplay/session/session?id='+independent.id);cold.beginGame();assert(cold.data.textMode);assert.equal(cold.data.choices.length,0);await write(cold,'make progress');assert.equal(cold.data.round.state,'settled')
  console.log('PASS cold W03 and lost-response retry')
  const repeat=await api.post('/training/rounds',{source:'repeat',previous_id:firstRound})
  const familiar=await open('/gameplay/session/session?id='+repeat.id)
  assert.equal(familiar.data.guideOpen,false)
  capture('replay-start',familiar)
  await api.post('/training/rounds/'+repeat.id+'/abandon');familiar.onUnload()
  assert.equal(warmed.size,25,'24 scene images and the hamster sprite must be prepared')
}
main().catch(error=>{console.error(error);process.exitCode=1})
