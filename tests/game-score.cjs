const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
const {groups,games}=require('../app/lib/published-games')
const {songs,track}=require('../app/gameplay/shared/score-assets')
const score=require('../app/gameplay/shared/game-score')
const controls=require('../app/gameplay/shared/course-match')

function setup(t,settings={}){
  const original=global.wx,channels=[]
  const page={...controls,mode:'courier',data:{question:{}},setData(patch){Object.assign(this.data,patch)}}
  global.wx={getStorageSync:()=>settings,createInnerAudioContext(){
    const player={plays:0,paused:false,onError(fn){this.error=fn},onEnded(fn){this.end=fn},
      play(){this.plays++;this.paused=false},pause(){this.paused=true},destroy(){this.destroyed=true}}
    channels.push(player)
    return player
  }}
  page.initMatchControls()
  t.after(()=>{page.hideMatchControls();global.wx=original})
  return {page,channels}
}

test('六个分类恰好覆盖全部 29 款游戏，每款有五条各自独立的 HTTPS 音轨',()=>{
  assert.deepEqual(groups.map(g=>g.lobbyLabel),['认词','听音','拼词','跟读','搭配','组句'])
  assert.deepEqual(groups.map(g=>g.games.length),[4,5,5,2,5,8])
  assert.deepEqual(games.map(g=>g.id).sort(),Object.keys(songs).sort())
  const urls=new Set()
  for(const {id} of games){
    assert.ok(songs[id].bpm>=66&&songs[id].bpm<=108)
    for(const cue of ['music','incorrect','correct','clear','clap']){
      const path=track(id,cue)
      assert.match(path,/^https:\/\/[a-z\d.-]+\/deci\/game-audio\/v1\/[a-f\d]{64}\.mp3$/)
      urls.add(path)
    }
  }
  assert.equal(urls.size,145)
})

test('教材朗读和录音优先，连续点读不会提前恢复音乐，切后台时释放通道',async t=>{
  const {page,channels}=setup(t)
  score.start(page)
  score.start(page)
  assert.equal(channels.length,1)
  const [player]=channels
  assert.equal(player.loop,true)
  assert.equal(player.src,track(page.mode,'music'))
  page.playMatchSound('correct')
  assert.equal(channels[1].src,track(page.mode,'correct'))
  score.silence(page)
  assert.ok(channels[1].destroyed)
  assert.equal(player.volume,0)
  assert.equal(player.paused,true)
  score.release(page)
  score.silence(page)
  page.data.recording=true
  score.start(page)
  await wait(500)
  assert.equal(player.plays,1)
  page.data.recording=false
  score.release(page)
  await wait(500)
  assert.equal(player.plays,2)
  score.silence(page)
  score.release(page)
  page.hideMatchControls()
  await wait(500)
  assert.ok(player.destroyed)
  assert.equal(channels.length,2)
  assert.ok(!page.musicRunning)
})

test('用户关闭音乐时仅播放音效，静音开关不重置语音优先级',t=>{
  const {page,channels}=setup(t,{background_music:false})
  score.start(page)
  page.playMatchSound('incorrect')
  assert.equal(channels.length,1)
  assert.equal(channels[0].src,track('courier','incorrect'))
  score.silence(page)
  page.toggleMatchSound()
  assert.ok(page.voiceBusy)
  assert.equal(page.data.matchSound,false)
  page.playMatchSound('correct')
  assert.equal(channels.length,1)
})

test('用户可只听音乐，加载失败不反复重试，结算后不再创建播放器',t=>{
  const {page,channels}=setup(t,{game_sound:false})
  page.playMatchSound('correct')
  page.data.guideCard=true
  score.start(page)
  assert.equal(channels.length,0)
  page.data.guideCard=null
  score.start(page)
  channels[0].error()
  score.start(page)
  assert.equal(channels.length,1)
  assert.ok(channels[0].destroyed)
  score.leave(page)
  page.data.complete=true
  score.start(page)
  assert.equal(channels.length,1)
})
