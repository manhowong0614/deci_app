// Requires an already opened WeChat DevTools automation port (no upload).
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const {setTimeout:delay}=require('node:timers/promises')
const automator=require(process.env.DECI_AUTOMATOR_MODULE||'miniprogram-automator')
const out=path.resolve(__dirname,'../.tmp/course-match-devtools')
const route='/gameplay/word-match/word-match'
const expected={'hello':'你好（问候语）','your':'你的；你们的','what':'什么','name':'名字','nice':'令人愉快的，令人高兴的','meet':'见到，看到'}

async function until(check){
  for(let i=0;i<60;i++){const value=await check();if(value)return value;await delay(150)}
  throw new Error('Mini-program page did not reach the expected state')
}

async function main(){
  await fs.mkdir(out,{recursive:true})
  const mini=await automator.connect({wsEndpoint:process.env.DECI_AUTOMATOR_WS||'ws://127.0.0.1:9432'})
  console.log('DevTools connected')
  try{
    const current=await mini.currentPage()
    const page=current?.path===route.slice(1)?current:await mini.navigateTo(route)
    console.log('Mini-program page reached')
    await until(async()=>!(await page.data('loading')))
    assert.equal(await page.data('error'),'')
    if((await page.data('round')).matched>0){
      const id=(await page.data('round')).id
      await (await page.$('.restart')).tap()
      await until(async()=>(await page.data('round')).id!==id)
    }
    assert.equal(await page.data('round.total'),6)
    assert.equal((await page.$$('.match-grid .tile')).length,12)
    await mini.screenshot({path:path.join(out,'start.png')})
    const tapCard=async label=>{
      const cards=await page.data('round.cards')
      const index=cards.findIndex(c=>c.label===label)
      assert.ok(index>=0,label)
      await (await page.$$('.match-grid .tile'))[index].tap()
    }
    await tapCard('hello')
    await tapCard('什么')
    await until(async()=>(await page.data('round.mistakes'))===1&&!(await page.data('pending')))
    await (await page.$('.hint')).tap()
    await until(async()=>await page.data('wordsOpen'))
    assert.equal((await page.$$('.words-entry')).length,6)
    assert.equal(await page.data('round.hints_used'),0)
    await (await page.$('.words-head button')).tap()
    await until(async()=>!(await page.data('wordsOpen')))
    for(const [i,[en,zh]] of Object.entries(expected).entries()){
      await tapCard(zh)
      await tapCard(en)
      await until(async()=>(await page.data('round.matched'))===i+1&&!(await page.data('pending')))
    }
    assert.equal(await page.data('round.complete'),true)
    assert.equal((await page.$$('.review-form')).length,7)
    assert.equal(await page.data('lesson.words[0].forms[1].ipa'),'haɪ')
    await mini.screenshot({path:path.join(out,'complete.png')})
    const id=await page.data('round.id')
    await (await page.$('.result .primary')).tap()
    await until(async()=>(await page.data('round.id'))!==id&&!(await page.data('pending')))
    assert.equal(await page.data('round.matched'),0)
    console.log('DevTools: 12 cards; wrong match, hint, 6/6 completion, IPA review and replay verified')
  }finally{await mini.disconnect()}
}
const stop=setTimeout(()=>{console.error('Native DevTools verification timed out');process.exit(2)},45000)
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>clearTimeout(stop))
