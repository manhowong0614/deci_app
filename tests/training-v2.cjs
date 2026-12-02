const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')
const bank=require(process.env.DECI_TEST_FORMS)
let playback, lastSound
wx.createInnerAudioContext=()=>({
  onPlay(f){this.started=f},onEnded(){},onError(){},destroy(){},
  play(){lastSound=this.src
    if(!this.started)return
    playback=(async()=>{
    const res=await fetch(this.src)
    assert.equal(res.status,200)
    assert((await res.arrayBuffer()).byteLength>100)
    await this.started()
  })()}
})
async function answer(page,wrong){
  if(page.data.board&&!page.data.item){
    const target=page.data.targets.find(t=>t.status!=='resolved')
    page.selectTarget(tap({id:target.form_id}))
  }
  const item=page.data.item, f=bank[item.form_id], face=f.face
  switch(item.game){
    case 'G01': case 'G02': {
      const id=wrong?page.data.choices.find(c=>c.id!==f.match.group).id:f.match.group
      await page.choose(tap({id}))
      if(item.game==='G01'){
        const src=page.recordings[item.word_id]
        assert.equal(lastSound,wrong?'/assets/retry.wav':src?api.resource(src):'/assets/match.wav')
        assert.equal(page.data.matchEffect,'')
      }
      break
    }
    case 'G03': case 'G05': {
      const value=face.mask?Array.from(face.mask).map((c,i)=>c==='_'?f.answers[0][i]:'').join(''):f.answers[0]
      page.type({detail:{value}});await page.sendText();break
    }
    case 'G04':
      page.listen();await playback;assert(page.data.item.played)
      await page.choose(tap({id:f.solution}));break
    case 'G06':
      page.chooseLocal(tap({field:'choice',id:f.solution}));await page.sendSegment();break
    case 'G07':
      page.chooseLocal(tap({field:'meaning',id:f.solution[0]}))
      page.chooseLocal(tap({field:'evidence',id:f.solution[1]}))
      await page.sendEvidence();break
    case 'G08':
      for(const id of f.orders[0])page.piece(tap({id}))
      await page.sendOrder();break
    default: await page.choose(tap({id:f.solution}))
  }
  assert.deepEqual(dialogs,[])
}
async function finish(page){
  for(let i=0;page.data.round.state==='active';i++){
    assert(i<25,'round did not advance')
    await answer(page,false)
  }
  assert.equal(page.data.round.state,'settled')
  assert.deepEqual(page.data.receipt,await api.post('/training/rounds/'+page.data.round.id+'/settle'))
}
async function main(){
  await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
  const home=await open('/pages/home/home')
  if(process.argv[2]==='review'){
    home.textbook(tap({view:'reviews'}))
    const reviews=await open(navigate())
    assert(reviews.data.review.available>0)
    await reviews.launch(tap({i:0}))
    const page=await open(navigate());assert.equal(page.data.round.source,'review');await finish(page);return
  }
  home.settings()
  const settings=await open(navigate())
  settings.choose(tap({id:'junior'}))
  settings.group(tap({id:'验证册'}))
  settings.book(tap({i:0}))
  await settings.confirm()
  const selected=await open(navigate())
  selected.textbook(tap({view:'unit'}))
  const unit=await open(navigate())
  assert.equal(unit.data.map.units[1].unlocked,false)
  assert.equal(unit.data.view,'unit')
  assert.equal(unit.data.unit.unit_id,selected.data.unit.id)
  assert.equal(unit.data.unit.metrics.total,14)
  assert.equal(unit.data.preview.find(w=>w.source_word_id===41157).audio_url,'https://audio.example.test/words/unit.mp3')
  assert(unit.data.preview.some(w=>w.audio_url?.startsWith('/deci/static/')))
  unit.choose(tap({field:'count',value:5}))
  await unit.launch(tap({}))
  const oldRound=(await open(navigate())).data.round
  assert.equal(oldRound.game,'G01')
  unit.choose(tap({field:'game',value:'G03'}))
  const modal=wx.showModal
  try{
    wx.showModal=opts=>{
      assert.match(opts.content,/词义消消乐/)
      assert.match(opts.content,/单词拼写/)
      opts.success({confirm:false,cancel:true})
    }
    await unit.launch(tap({}))
  }finally{wx.showModal=modal}
  assert.equal((await api.get('/training/home')).active.id,oldRound.id)
  await unit.launch(tap({}))
  assert.equal((await open(navigate())).data.round.game,'G03')
  for(const g of unit.data.games){
    unit.choose(tap({field:'game',value:g.id}))
    unit.choose(tap({field:'count',value:g.id==='G01'?20:5}))
    await unit.launch(tap({}))
    let page=await open(navigate())
    assert.equal(page.data.round.game,g.id)
    if(g.id==='G01'){
      assert.equal(page.data.round.actual_count,14)
      // Lose the first answer response after the server commits. The page must
      // recover the saved retry state without consuming the second attempt.
      const request=wx.request
      wx.request=async opts=>{
        if(!opts.url.endsWith('/actions'))return request(opts)
        wx.request=request
        return request({...opts,success:()=>opts.fail()})
      }
      await answer(page,true)
      assert.equal(page.data.item.status,'retry')
      page=await open(navigate())
      assert.equal(page.data.item.status,'retry')
      await answer(page,true);assert.equal(page.data.item.status,'reveal')
      await page.reveal();assert.equal(page.data.round.resolved,1)
    }
    if(g.id==='G03'){await page.hint();assert(page.data.item.hint)}
    await finish(page)
    if(g.id==='G01'){
      for(const action of ['mistakes','repeat','continue']){
        await page.next(tap({action}))
        const other=await open(navigate())
        assert.equal(other.data.round.source,action)
        await other.abandon();assert.equal(await api.get('/training/home').then(h=>h.active),null)
      }
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
