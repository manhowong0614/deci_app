const assert=require('node:assert/strict')
const {api,open,tap,navigate,dialogs}=require('./mini-pages.cjs')

async function main(){
  await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
  const book=process.env.DECI_TEST_BOOK,unit=process.env.DECI_TEST_UNIT
  const home=await open('/pages/home/home')
  home.trainingGame(tap({game:'H04'}))
  const training=await open(navigate())
  assert.equal(training.data.view,'map');assert.equal(training.data.game,'H04')
  const navigateTo=wx.navigateTo
  let listener,returned
  wx.navigateTo=options=>{listener=options.events?.materialSaved;navigateTo(options)}
  training.settings()
  wx.navigateTo=navigateTo
  assert.equal(typeof listener,'function')
  const settings=await open(navigate())
  assert.equal(settings.data.trainingGame.id,'H04')
  await settings.book(tap({i:settings.data.volumes.findIndex(v=>v.id===book)}))
  assert.equal(settings.data.materialPreviewOpen,true)
  assert.equal(settings.data.unit.id,unit)
  settings.getOpenerEventChannel=()=>({emit(event,value){assert.equal(event,'materialSaved');listener(value)}})
  wx.navigateBack=()=>{returned=training.onShow()}
  await settings.confirm(tap({}));await returned
  assert.equal((await api.get('/me')).book_id,book)
  assert.equal((await api.get('/me')).unit_id,unit)
  const game=await open(navigate())
  assert.equal(game.data.round.book_id,book)
  assert.equal(game.data.round.unit_id,unit)
  assert.equal(game.data.round.game,'H04')
  assert.equal(game.data.round.word_tier,'all')
  assert.equal(game.data.round.difficulty,'easy')
  assert.equal(game.data.guideOpen,false)
  game.beginGame()
  await game.action('play',{media_id:'prompt'})
  game.selectChoice(tap({id:'b'}));await game.primary()
  assert.equal(game.data.round.state,'settled');assert.equal(game.data.receipt.correct,1)
  await training.onShow()
  assert.equal((await api.get('/training/home')).active,null,'opening the training page again must not start another round')
  assert.deepEqual(dialogs,[])
  game.onUnload();settings.onUnload();training.onUnload();home.onUnload()
  console.log('PASS game selection -> save textbook -> same game without a tier -> settle')
}
main().catch(error=>{console.error(error);process.exitCode=1})
