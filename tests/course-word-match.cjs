// Drives the real mini-program page logic against the local HTTP and course database.
const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
const fs=require('node:fs')
const path=require('node:path')

if(!process.env.DECI_TEST_BASE)process.env.DECI_TEST_BASE='http://127.0.0.1:9004/deci/v1'
const {tap}=require('./mini-pages.cjs')
let definition
global.Page=config=>{definition=config}
require('../app/gameplay/word-match/word-match')
const pronunciation=[]
wx.getWindowInfo=()=>({statusBarHeight:24})
wx.getMenuButtonBoundingClientRect=()=>({top:28,height:32})
wx.createInnerAudioContext=()=>({onError(){},stop(){},destroy(){},play(){pronunciation.push(this.src)}})

async function loaded(){
  const page={...definition,data:structuredClone(definition.data),setData(state){Object.assign(this.data,state)}}
  page.onLoad()
  page.onShow()
  try{
    for(let i=0;i<100&&page.data.loading;i++)await delay(30)
    assert.equal(page.data.loading,false)
    assert.equal(page.data.error,'')
    return page
  }catch(error){ page.onUnload(); throw error }
}

test('首课消消乐界面、错配、提示、完成、IPA、续局及重玩',async()=>{
  const manifest=require('../app/app.json')
  assert.ok(manifest.subPackages.find(p=>p.root==='gameplay').pages.includes('word-match/word-match'))
  assert.match(fs.readFileSync(path.join(__dirname,'../app/pages/home/home.wxml'),'utf8'),/bindtap="freeCourse"/)
  const page=await loaded()
  try{
    const before=page.data.round.id
    assert.equal(page.data.round.total,6)
    assert.equal(page.data.round.cards.length,12)
    assert.equal(page.data.round.matched,0)
    const find=label=>page.data.round.cards.find(c=>c.label===label).id
    page.tapCard(tap({id:find('hello')}))
    await page.tapCard(tap({id:find('什么')}))
    assert.equal(page.data.round.mistakes,1)
    assert.equal(page.data.round.matched,0)
    assert.ok(pronunciation.at(-1).endsWith('/fx-incorrect'))
    assert.equal(page.channels.incorrect.volume,.95)
    assert.equal(page.channels.music.volume,.035)
    page.hint()
    assert.equal(page.data.wordsOpen,true)
    assert.equal(page.data.lesson.words.length,6)
    assert.equal(page.data.round.hints_used,0)
    assert.deepEqual(page.data.marked,{})
    page.closeWords()
    assert.equal(page.data.wordsOpen,false)
    page.hint()
    assert.equal(page.data.wordsOpen,true)
    page.closeWords()
    const expected={'hello':'你好（问候语）','your':'你的；你们的','what':'什么','name':'名字','nice':'令人愉快的，令人高兴的','meet':'见到，看到'}
    for(const [i,[en,zh]] of Object.entries(expected).entries()){
      page.tapCard(tap({id:find(zh)}))
      await page.tapCard(tap({id:find(en)}))
      assert.equal(page.data.round.matched,i+1)
    }
    assert.equal(page.data.round.complete,true)
    assert.equal(page.data.percent,100)
    assert.ok(pronunciation.some(url=>url.endsWith('/fx-music')))
    assert.ok(pronunciation.some(url=>url.endsWith('/fx-correct')))
    assert.ok(pronunciation.some(url=>url.endsWith('/fx-incorrect')))
    assert.ok(pronunciation.some(url=>url.endsWith('/fx-clear')))
    assert.deepEqual(page.data.lesson.words[0].forms.map(f=>f.ipa),['heˈloʊ','haɪ'])
    page.wordAudio(tap({audio:page.data.lesson.words[0].forms[1].audio_url}))
    assert.match(pronunciation.at(-1),/\/course-preview\/media\/rec-02$/)
    const restored=await loaded()
    try{
      assert.equal(restored.data.round.id,before)
      assert.equal(restored.data.round.complete,true)
      await restored.repeat()
      assert.notEqual(restored.data.round.id,before)
      assert.equal(restored.data.round.matched,0)
    }finally{restored.onUnload()}
  }finally{page.onUnload()}
})

test('Unit 1 四个课次词量正确、局面和选课提示分开保存',async()=>{
  const page=await loaded()
  try{
    assert.deepEqual(page.data.openLessons.map(x=>[x.lesson_no,x.match_pairs]),[[1,6],[2,5],[3,7],[4,5]])
    const first=page.data.round.id
    await page.pickLesson(tap({lesson:2}))
    assert.equal(page.data.error,'')
    const second=page.data.round.id
    assert.notEqual(second,first)
    assert.equal(page.data.round.lesson_no,2)
    assert.deepEqual(page.data.lesson.words.map(x=>x.en),['I','from','you','this','he'])
    assert.equal(page.data.round.cards.length,10)
    const find=label=>page.data.round.cards.find(c=>c.label===label).id
    page.tapCard(tap({id:find('I')}))
    await page.tapCard(tap({id:find('我')}))
    assert.equal(page.data.round.matched,1)
    await page.pickLesson(tap({lesson:3}))
    assert.equal(page.data.round.lesson_no,3)
    assert.equal(page.data.round.cards.length,14)
    assert.equal(page.data.round.matched,0)
    page.hint()
    assert.equal(page.data.wordsOpen,true)
    assert.ok(page.data.lesson.words.some(x=>x.en==='morning'))
    page.closeWords()
    await page.pickLesson(tap({lesson:4}))
    assert.equal(page.data.round.cards.length,10)
    assert.equal(page.data.round.lesson_no,4)
    await page.pickLesson(tap({lesson:2}))
    assert.equal(page.data.round.id,second)
    assert.equal(page.data.round.matched,1)
    await page.pickLesson(tap({lesson:1}))
    assert.equal(page.data.round.id,first)
    assert.equal(page.data.lesson.original_audio,'not_supplied')
    assert.equal(page.data.lesson.listening_open,false)
  }finally{page.onUnload()}
})
