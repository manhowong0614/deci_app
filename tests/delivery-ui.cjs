const isOssImage=value=>/^https:\/\/[^/]+\/deci\/images\/[a-f0-9]{64}\.(?:png|jpg|svg|webp)$/.test(value)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {games}=require('../app/lib/training'),{guideFor}=require('../app/lib/game-guide'),{create}=require('../app/lib/game-session'),{catalog}=require('../app/lib/game-catalog')
test('all four catalog categories expose only their matching game covers',()=>{
 const found=[]
 for(const [category,count] of [['H',5],['S',4],['R',9],['W',6]]){const c=catalog(category);assert.equal(c.catalogItems.length,count);for(const g of c.catalogItems){assert.equal(g.category,category);assert(isOssImage(g.cover));found.push(g.id)}}
 assert.equal(new Set(found).size,24)
})
test('each game starts with inline guidance and pauses submissions while optional help is open',async()=>{
 global.wx={getStorageSync:()=>null}
 for(const game of games){const g=guideFor({game:game.id,scoring:game.id[0]==='S'?'completion':'first'},game);assert.equal(g.steps.length,3);assert(g.steps.every(s=>s.text.length>8))}
 const p={...create(),data:{},setData(d){Object.assign(this.data,d)}}
 const r={id:'guide-only',game:'R01',state:'active',actual_count:1,items:[],board:{cards:[],cleared_card_ids:[]}}
 p.setData(p.present(r));assert.equal(p.data.guideOpen,false);assert.match(p.data.task.title,/点英文词/)
 p.showGuide();assert.equal(p.data.guideOpen,true)
 await p.action('answer',{answer:{ids:['a','b']}});assert.equal(p.pendingAction,undefined)
 p.beginGame();assert.equal(p.present(r).guideOpen,false)
})
test('main package and gameplay package both remain below 2 MiB',()=>{
 function size(dir){return fs.readdirSync(dir,{withFileTypes:true}).reduce((s,e)=>s+(e.isDirectory()?size(path.join(dir,e.name)):fs.statSync(path.join(dir,e.name)).size),0)}
 const game=size('app/gameplay');assert(game<2*1024*1024);assert(size('app')-game<2*1024*1024)
})
