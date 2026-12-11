const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const published=require('../app/lib/published-games'),{api,open,navigate,tap}=require('./mini-pages.cjs')
test('six abilities each have three distinct games; the legacy 24-game registry stays off',()=>{
 assert.equal(published.games.length,18)
 assert.equal(new Set(published.games.map(g=>g.route)).size,18)
 assert.deepEqual(published.groups.map(g=>[g.label,g.games.length]),[['认词',3],['听力',3],['拼写',3],['口语',3],['词组',3],['句子',3]])
 assert.deepEqual(published.groups.flatMap(g=>g.games.map(game=>game.route)).sort(),published.games.map(g=>g.route).sort())
 assert.equal(published.first.title,'首课试练 · 单词消消乐')
 assert.deepEqual(require('../app/lib/training').games,[])
 const manifest=require('../app/app.json')
 const pages=manifest.subPackages.find(p=>p.root==='gameplay').pages
 assert(manifest.preloadRule['pages/home/home'].packages.includes('gameplay'))
 assert(fs.existsSync('app/assets/themes/xiaode-reading.png'))
 for(const game of published.games){
  const page=game.route.split('?')[0];assert(pages.includes(page.replace('/gameplay/','')),game.id)
  assert(!game.title.includes('栗栗'),game.id)
  const markup=fs.readFileSync(`app${page}.wxml`,'utf8')
  assert(markup.includes('/assets/themes/xiaode-reading.png'),game.id)
  assert(!markup.includes('lili-rescue')&&!markup.includes('栗栗'),game.id)
 }
 assert.equal(require('../app/gameplay/phrase-claw/phrase-claw.json').navigationStyle,'default')
 assert(!fs.existsSync('app/lib/game-session.js'));assert(!fs.existsSync('app/gameplay/session'))
 const w=fs.readFileSync('app/pages/home/home.wxml','utf8');assert(w.includes('bindtap="freeCourse"'));assert(w.includes('bindtap="useTool"'));assert(!/全部 24|featured-games|openCoursePractice/.test(w))
})
test('guests can open all learning tool game entries; old game starts never mutate the API',async()=>{
 const old={get:api.get,post:api.post};let writes=0;api.get=async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})};api.post=async()=>{writes++}
 let p;try{
  p=await open('/pages/home/home');p.openCourseMatch();assert.equal(navigate(),published.first.route)
  for(const game of published.groups.flatMap(group=>group.games)){
   p.showModules();assert.equal(p.data.moduleOpen,true)
   assert(p.data.tools.some(item=>item.id===game.id&&item.name===game.name))
   p.useTool(tap({id:game.id}));assert.equal(navigate(),game.route)
   assert.equal(p.data.moduleOpen,false);assert.equal(p.data.authOpen,false)
  }
  await assert.rejects(require('../app/lib/training').start({game:'R01'}),/已下线/);assert.equal(writes,0)
 }finally{Object.assign(api,old);p?.onUnload?.()}
})
test('local preview compile modes load the main package before navigating',async()=>{
 const old={get:api.get};api.get=async()=>{throw Object.assign(Error('请登录'),{code:'LOGIN_REQUIRED'})}
 let p
 try{
  for(const [preview,id] of Object.entries(published.previews)){
   p=await open('/pages/home/home?preview='+preview)
   p.onReady()
   assert.equal(navigate(),published.entries[id].route)
   p.onUnload()
  }
 }finally{Object.assign(api,old);p?.onUnload?.()}
})
