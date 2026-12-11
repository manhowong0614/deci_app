const isOssImage=value=>/^https:\/\/[^/]+\/deci\/images\/[a-f0-9]{64}\.(?:png|jpg|svg|webp)$/.test(value)
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {create}=require('../app/lib/game-session')
const {games}=require('../app/lib/training')
const {sceneFor}=require('../app/lib/game-scenes')
function page(){global.wx={getStorageSync:()=>null};return {...create(),data:{},setData(p){Object.assign(this.data,p)}}}
test('all approved games have scene artwork and the game subpackage stays below 2 MiB',()=>{
  assert.equal(games.length,24)
  for(const g of games){const s=sceneFor(g.id);assert.equal(s.id,g.id);assert.equal(s.steps.length,3);assert(isOssImage(s.asset))}
  function size(dir){return fs.readdirSync(dir,{withFileTypes:true}).reduce((n,f)=>n+(f.isDirectory()?size(path.join(dir,f.name)):fs.statSync(path.join(dir,f.name)).size),0)}
  assert(size(path.join(__dirname,'../app/gameplay'))<2*1024*1024)
})
test('board keeps cleared slots stable and English selection can switch or deselect without grading',()=>{
  const p=page(),cards=[{id:'en-a',side:'en',label:'journey'},{id:'zh-a',side:'zh',label:'旅程'},{id:'en-b',side:'en',label:'bridge'},{id:'zh-b',side:'zh',label:'桥梁'}]
  const r={game:'R01',state:'active',actual_count:2,items:[],board:{cards,cleared_card_ids:['en-b','zh-b']}}
  p.setData(p.present(r));assert.equal(p.data.cards.length,2);assert.equal(p.data.boardSlots.length,4);assert.equal(p.data.boardSlots[2].cleared,true)
  p.card({currentTarget:{dataset:{id:'en-a'}}});assert.deepEqual(p.data.selectedCards,['en-a'])
  p.card({currentTarget:{dataset:{id:'en-a'}}});assert.deepEqual(p.data.selectedCards,[])
  assert.equal(p.pendingAction,undefined)
})
test('long vocabulary cards use a smaller text size without changing tile dimensions',()=>{
  const p=page(),cards=[{id:'a',side:'en',label:'map'},{id:'b',side:'en',label:'comprehend'}]
  const r={game:'R01',state:'active',actual_count:2,items:[],board:{cards,cleared_card_ids:[]}}
  const [short,long]=p.present(r).boardSlots
  assert.equal(short.fontSize,46)
  assert(long.fontSize<=32&&long.fontSize>=26)
})
test('cargo drag only fills its hit slot and makes no formal submission before confirmation',()=>{
  const p=page();p.setData({scenes:[{index:0,slots:[{key:'link'}],choices:[{id:'from',label:'from'}]}],sceneValues:{},sceneLabels:{},draggingChunk:{label:'from'}})
  p.dragSource={scene:0,id:'from'};p.dragBoxes=[{scene:0,key:'link',left:10,right:100,top:10,bottom:100}]
  p.dragCargoEnd({changedTouches:[{clientX:50,clientY:50}]})
  assert.deepEqual(p.data.sceneValues,{0:{link:'from'}});assert.equal(p.pendingAction,undefined);assert.equal(p.data.draggingChunk,null)
  p.dragSource={scene:0,id:'from'};p.setData({draggingChunk:{label:'from'},sceneValues:{}})
  p.dragCargoEnd({type:'touchcancel',changedTouches:[{clientX:50,clientY:50}]});assert.deepEqual(p.data.sceneValues,{})
})
test('cargo can move between slots without duplicating a word block',()=>{
  const p=page()
  p.setData({scenes:[{index:0,slots:[{key:'first'},{key:'second'}],choices:[{id:'take',label:'take'},{id:'part',label:'part'}]}],sceneValues:{},sceneLabels:{},focusedCargo:null})
  const block=id=>({currentTarget:{dataset:{scene:0,id}}})
  const slot=key=>({currentTarget:{dataset:{scene:0,key}}})
  p.loadCargo(block('take'));p.loadCargo(block('take'))
  assert.deepEqual(p.data.sceneValues[0],{first:'take'})
  p.cargoSlot(slot('second'));p.loadCargo(block('take'))
  assert.deepEqual(p.data.sceneValues[0],{second:'take'})
  assert.deepEqual(p.data.sceneLabels[0],{second:'take'})
  p.loadCargo(block('part'))
  assert.deepEqual(p.data.sceneValues[0],{second:'take',first:'part'})
})
