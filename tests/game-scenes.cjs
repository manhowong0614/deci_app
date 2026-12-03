const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {create}=require('../app/lib/game-session')
const {games}=require('../app/lib/training')
const {sceneFor}=require('../app/lib/game-scenes')
function page(){global.wx={getStorageSync:()=>null};return {...create(),data:{},setData(p){Object.assign(this.data,p)}}}
test('all approved games have scene artwork and the game subpackage stays below 2 MiB',()=>{
  assert.equal(games.length,24)
  for(const g of games){const s=sceneFor(g.id);assert.equal(s.id,g.id);assert.equal(s.steps.length,3);assert(fs.existsSync(path.join(__dirname,'../app',s.asset)))}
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
test('cargo drag only fills its hit slot and makes no formal submission before confirmation',()=>{
  const p=page();p.setData({scenes:[{index:0,slots:[{key:'link'}],choices:[{id:'from',label:'from'}]}],sceneValues:{},sceneLabels:{},draggingChunk:{label:'from'}})
  p.dragSource={scene:0,id:'from'};p.dragBoxes=[{scene:0,key:'link',left:10,right:100,top:10,bottom:100}]
  p.dragCargoEnd({changedTouches:[{clientX:50,clientY:50}]})
  assert.deepEqual(p.data.sceneValues,{0:{link:'from'}});assert.equal(p.pendingAction,undefined);assert.equal(p.data.draggingChunk,null)
  p.dragSource={scene:0,id:'from'};p.setData({draggingChunk:{label:'from'},sceneValues:{}})
  p.dragCargoEnd({type:'touchcancel',changedTouches:[{clientX:50,clientY:50}]});assert.deepEqual(p.data.sceneValues,{})
})
