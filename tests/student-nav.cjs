const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {geometry,state,back}=require('../app/lib/student-nav')
const app=require('../app/app.json')

test('every student route gets a reserved capsule area and an actionable navigation policy',()=>{
  const profile=geometry({windowWidth:320,statusBarHeight:47},{left:225,top:54,height:32})
  assert.deepEqual(profile,{status:47,body:46,reserve:103,height:93})
  assert.deepEqual(geometry({windowWidth:320,statusBarHeight:20},{left:0,top:0,height:0}),{status:20,body:44,reserve:92,height:64})
  const routes=[...app.pages,...app.subPackages.flatMap(p=>p.pages.map(route=>p.root+'/'+route))]
  assert.equal(routes.filter(route=>route!=='pages/operations/operations').length,20)
  assert.equal(app.window.navigationStyle,'custom')
  function includesNav(file,visited=new Set()){
    if(visited.has(file))return false
    visited.add(file)
    if(path.basename(file)==='student-nav.wxml')return true
    const markup=fs.readFileSync(file,'utf8')
    return [...markup.matchAll(/<include\s+src="([^"]+)"/g)].some(([,relative])=>includesNav(path.resolve(path.dirname(file),relative),visited))
  }
  for(const route of routes){
    const nav=state({route,data:{}},profile)
    if(route==='pages/operations/operations'){assert.equal(nav,null);continue}
    assert.equal(nav.height,93)
    assert.equal(nav.back,route!=='pages/home/home')
    assert.ok(nav.title)
    assert(includesNav(path.resolve('app',route+'.wxml')),route)
  }
})

test('stackless student pages return to a usable tab and active gameplay never abandons the round',()=>{
  const calls=[],previous={wx:global.wx,getCurrentPages:global.getCurrentPages}
  global.wx={
    navigateBack(opts){calls.push('back');opts.fail()},
    switchTab({url,complete}){calls.push(url);complete()},
    redirectTo({url,complete}){calls.push(url);complete()}
  }
  const view=(route,extra={},methods={})=>({route,data:{studentNav:{back:true},...extra},...methods})
  try{
    global.getCurrentPages=()=>[{}]
    const game=view('gameplay/session/session',{round:{state:'active'}})
    back(game);assert.deepEqual(calls.splice(0),['/pages/home/home'])
    assert.equal(game.data.round.state,'active')
    back(view('pages/settings/settings'));assert.deepEqual(calls.splice(0),['/pages/profile/profile'])
    back(view('pages/dictionary/dictionary'));assert.deepEqual(calls.splice(0),['/pages/library/library'])
    back(view('pages/clinic/clinic'));assert.deepEqual(calls.splice(0),['/pages/shop/shop'])
    global.getCurrentPages=()=>[{},{}]
    back(game);assert.deepEqual(calls.splice(0),['back','/pages/home/home'])
    global.wx.navigateBack=opts=>{calls.push('back');opts.success()}
    back(game);assert.deepEqual(calls.splice(0),['back'])
  }finally{Object.assign(global,previous)}
})

test('open station sessions save drafts, and map details and training options close in place',()=>{
  const calls=[],previous={wx:global.wx,getCurrentPages:global.getCurrentPages}
  global.wx={switchTab(){calls.push('home')}}
  const station={route:'pages/station/station',data:{studentNav:{back:true},session:{kind:'task'}},exitSession(){calls.push('save-draft-and-exit')}}
  const route={route:'pages/route/route',data:{studentNav:{back:true},gapPanel:{}},closeGap(){calls.push('close-gap');this.data.gapPanel=null},setData(patch){Object.assign(this.data,patch)}}
  const training={route:'pages/training/training',data:{studentNav:{back:true},optionsOpen:true},closeOptions(){calls.push('close-options')}}
  try{
    back(station);back(route);back(training)
    assert.deepEqual(calls,['save-draft-and-exit','close-gap','close-options'])
    assert.equal(route.data.studentNav.title,'闯关地图')
  }finally{Object.assign(global,previous)}
})
