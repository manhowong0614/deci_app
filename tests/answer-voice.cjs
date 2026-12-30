const {test}=require('node:test')
const assert=require('node:assert/strict')
const api=require('../app/lib/api')
const {games}=require('../app/lib/published-games')
const {isComparison}=require('../app/gameplay/shared/course-result')
const {track}=require('../app/gameplay/shared/game-score')
const base='https://study.example'
const path=name=>'/deci/v1/course-preview/media/book/'+name

const original={wx:global.wx,Page:global.Page}
function pageFor(t,mode,{board=false,desk=false,music=false,legacy}={}){
  const played=[]
  global.wx={
    getStorageSync:()=>({background_music:music}),setStorageSync(){},
    getExtConfigSync:()=>({apiBase:base+'/deci/v1'}),
    createInnerAudioContext:()=>({
      onEnded(fn){this.end=fn},onError(fn){this.fail=fn},
      play(){played.push(this)},pause(){this.paused=true},stop(){this.stopped=true},
      destroy(){this.destroyed=true}
    })
  }
  const file=require.resolve(legacy|| (board?'../app/gameplay/word-match/word-match':'../app/gameplay/writing-desk/writing-desk'))
  let page
  global.Page=config=>{page={...config,guideStarted:true,visible:true,open:true,mode,
    setData(patch,done){Object.assign(this.data,patch);done?.()}}}
  delete require.cache[file]
  require(file)
  t.after(()=>{page.onUnload();Object.assign(global,original)})
  if(!board&&!legacy){
    page.initMatchControls()
    page.mission={book:'book',desk}
    const item={id:'q',kind:mode==='match'?'pair':'choice',deadline:125,cards:[],cleared:[]}
    const run={id:'round',game:mode,lesson:{unit_no:1},status:'active',revision:0,now:100,item,done:0,total:1}
    page.setData({question:item,missionRound:run,matchMission:mode==='match',missionRemaining:25})
  }
  return {page,played}
}

function apply(page,verdict,word,patch={},action='answer'){
  const old=page.data.missionRound
  const last={verdict,audio_url:word&&path(word)}
  page.applyMission({...old,last,revision:old.revision+1,...patch},{action})
}

test('29 款游戏的结算反馈按本次作答播放，刷新结果不重播',t=>{
  assert.equal(games.length,29)
  for(const {id} of games){
    const {page,played}=pageFor(t,id)
    const graded=!isComparison(id)
    apply(page,'correct',graded?id:null,{status:'passed',item:null,done:1})
    assert.deepEqual(played.map(p=>p.src),[graded?base+path(id):track(id,'clap')],id)
    played[0].end()
    assert.equal(played.at(-1).src,track(id,'clap'))
    const count=played.length
    page.applyMission(page.data.missionRound)
    assert.equal(played.length,count)
  }
})

test('教材与同桌 PK 连消逐词播报，先读完最后一对再鼓掌',t=>{
  for(const desk of [false,true]){
    const {page,played}=pageFor(t,'match',{desk,music:true})
    apply(page,'placed','apple')
    const [music,first]=played
    assert.ok(music.paused)
    assert.equal(first.src,base+path('apple'))
    apply(page,'placed','rabbit')
    apply(page,'correct','pencil',{item:null,status:'passed',done:1})
    assert.equal(played.length,2)
    first.end()
    first.fail()
    assert.equal(played[2].src,base+path('rabbit'))
    played[2].end()
    assert.equal(played[3].src,base+path('pencil'))
    played[3].end()
    assert.equal(played[4].src,track('match','clap'))
    assert.ok(music.destroyed)
  }
})

test('分步拼词、答错、超时、静音不播答案，手动听下一题会中止上一题',t=>{
  const {page,played}=pageFor(t,'word-rebuild')
  apply(page,'placed','answer')
  apply(page,'incorrect','answer')
  apply(page,'timeout','answer',{},'expire')
  assert.ok(played.every(p=>!p.src.startsWith(base)))
  page.toggleMatchSound()
  apply(page,'correct','muted')
  assert.equal(played.length,3)
  page.toggleMatchSound()
  apply(page,'correct','first',{item:{id:'next',kind:'choice',clips:[path('next')]}})
  const first=played.at(-1)
  assert.equal(first.src,base+path('first'))
  assert.equal(page.requiredAudio(),false)
  page.play({currentTarget:{dataset:{index:0}}})
  assert.ok(first.destroyed)
  assert.equal(played.at(-1).src,base+path('next'))
  first.end()
  assert.equal(page.requiredAudio(),false)
  page.onHide()
  assert.ok(played.at(-1).destroyed)
})

test('关闭声音和切后台清理连消队列，录音失败回退原音效',t=>{
  const {page,played}=pageFor(t,'match')
  apply(page,'placed','cat')
  played[0].fail()
  assert.equal(played[1].src,track('match','correct'))
  for(const stop of [()=>page.toggleMatchSound(),()=>page.onHide()]){
    apply(page,'placed','dog')
    apply(page,'placed','duck')
    const current=played.at(-1)
    stop()
    assert.ok(current.destroyed)
    current.end()
    assert.equal(played.at(-1),current)
    if(!page.data.matchSound)page.toggleMatchSound()
  }
})

test('整册消消乐与农场在最后一对也读英文，兼容只有词形录音的旧接口',async t=>{
  for(const gardenPractice of [false,true]){
    const {page,played}=pageFor(t,'match',{board:true})
    const round={id:'round',total:2,matched:0,cards:[],elapsed:0}
    page.setData({round,textbook:true,gardenPractice,lesson:{words:[{forms:[{en:'cat',audio_url:path('cat')}]}]}})
    page.prepareCues()
    page.missedCards=new Set()
    page.saveRecall=()=>{}
    let matched=0
    t.mock.method(api,gardenPractice?'post':'updateMatchBoard',async()=>{
      matched++
      return {verdict:'correct',matched_word:matched===1?'cat':'dog',audio_url:matched===2?path('dog'):null,
        round:{...round,matched,complete:matched===2}}
    })
    await page.move(['a','b'])
    await page.move(['c','d'])
    assert.ok(page.data.round.complete)
    assert.equal(played[0].src,base+path('cat'))
    assert.equal(played.length,1)
    played[0].end()
    assert.equal(played[1].src,base+path('dog'))
    played[1].end()
    assert.equal(played[2].src,track('match','clap'))
  }
})

test('独立练习只读判对的录音，失败仍可继续作答',async t=>{
  for(const textbook of [true,false]){
    const {page,played}=pageFor(t,'sentence-gap')
    page.mission=null
    page.setData({config:{textbook},question:{ticket:'q',kind:'typed'},typed:'apple'})
    t.mock.method(api,textbook?'textbookCheck':'writingCheck',async()=>({verdict:'correct',audio_url:path('example')}))
    await page.submit()
    assert.equal(played[0].src,base+path('example'))
    played[0].fail()
    assert.equal(page.data.busy,false)
    assert.equal(page.data.feedback.verdict,'correct')
    assert.equal(played[1].src,track('sentence-gap','correct'))
  }
})

test('旧版章节按义项定位单词，消消乐与配对均支持连消',async t=>{
  for(const mode of ['clear','pair','spell']){
    const {page,played}=pageFor(t,mode,{legacy:'../app/pages/play/play'})
    const round={mode,status:'active',board:mode==='spell'?null:[],current:{id:'q',kind:mode}}
    const previewWords=['read-present','read-past'].map(sense_id=>({sense_id,en:'read',audio_url:path(sense_id)}))
    page.setData({round,kind:mode,previewWords,motion:'quiet'})
    const replies=previewWords.slice().reverse()
    page.change=async()=>({round,correct:true,word:{sense_id:replies.shift().sense_id}})
    await page.send({})
    assert.equal(played[0].src,base+path('read-past'))
    if(round.board){
      await page.send({})
      assert.equal(played.length,1)
      played[0].end()
      assert.equal(played[1].src,base+path('read-present'))
    }
    page.onHide()
    assert.ok(played.at(-1).destroyed)
  }
})

test('教材地图恢复旧关卡，只播刚答对且已确认的录音',async t=>{
  const {page,played}=pageFor(t,'match',{legacy:'../app/pages/course-route/course-route'})
  page.bookId='book'
  const round={id:'route',status:'active',revision:0,done:0,total:2,item:{kind:'match'}}
  page.setData({round,playing:true})
  t.mock.method(api,'post',async()=>({round:{...round,revision:1,last:{verdict:'correct',audio_url:path('apple')}}}))
  await page.submit('match',{cards:['a','b']})
  assert.equal(played[0].src,base+path('apple'))
  page.onHide()
  assert.ok(played[0].destroyed)
})
