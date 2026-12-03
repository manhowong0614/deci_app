const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {api,open,tap,navigate}=require('./mini-pages.cjs')

test('homepage replaces theme games with 24 games and preserves selections without a published bank',async()=>{
  const originalGet=api.get,originalAll=api.all
  let selectedBook='book-a',published=false
  api.all=async()=>[]
  api.get=async path=>{
    if(path==='/me')return {book_id:selectedBook,unit_id:'unit-a',preferences:{}}
    if(path==='/books')return {items:[{id:'book-a',units:[{id:'unit-a',groups:1}]}]}
    if(path==='/check-in/today')return {state:'pending'}
    if(path==='/rounds/active')return {source:'chapter',mode:'clear'}
    if(path==='/training/home')return {active:null,review:{available:0}}
    if(path.endsWith('/map'))return {units:[{unit_id:'unit-a',title:'Unit A',published,unlocked:published}]}
    throw new Error('Unexpected request: '+path)
  }
  try{
    const home=await open('/pages/home/home')
    assert.deepEqual(home.data.animalLanes.map(l=>l.items.length),[5,4,9,6])
    assert.equal(home.data.featuredGames.length,6)
    assert.equal(new Set(home.data.featuredGames.map(g=>g.showcase)).size,6)
    assert(home.data.featuredGames.every(g=>fs.existsSync('app'+g.cover)))
    assert.equal(home.data.active,null)
    home.contest();assert.equal(navigate(),'/pages/daily/daily')
    for(const game of home.data.animalLanes.flatMap(l=>l.items)){
      home.trainingGame(tap({game:game.id}))
      const catalog=await open(navigate())
      assert.equal(catalog.query.game,game.id)
      assert.equal(catalog.data.selected.id,game.id)
      assert.equal(catalog.data.view,'map')
      assert.equal(catalog.data.games.length,24)
    }
    const markup=fs.readFileSync('app/pages/home/home.wxml','utf8')
    assert(!markup.includes('bindtap="modeTap"'))
    assert(!markup.includes('class="home-heading"'))
    assert(!markup.includes('class="current-material"'))
    assert(markup.includes('game-catalog.wxml'))
    home.filterGames(tap({category:'R'}));assert.equal(home.data.catalogItems.length,9)
    home.searchGames({detail:{value:'仓鼠'}});assert.deepEqual(home.data.catalogItems.map(g=>g.id),['R01'])
    home.filterGames(tap({category:'W'}));assert.equal(home.data.catalogItems.length,0)
    home.clearSearch();assert.equal(home.data.catalogItems.length,6)
    selectedBook=null
    const noBook=await open('/pages/home/home')
    noBook.trainingGame(tap({game:'W06'}))
    const catalog=await open(navigate())
    assert.equal(catalog.data.selected.id,'W06')
    assert(catalog.data.notice.includes('选择教材'))
  }finally{api.get=originalGet;api.all=originalAll}
})
