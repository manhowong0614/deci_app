const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {geometry,state,back}=require('../app/lib/student-nav')
const app=require('../app/app.json')

test('every registered route gets a reserved capsule area and an actionable navigation policy',()=>{
  const profile=geometry({windowWidth:320,statusBarHeight:47},{left:225,top:54,height:32})
  assert.deepEqual(profile,{status:47,body:46,reserve:103,height:93})
  assert.deepEqual(geometry({windowWidth:320,statusBarHeight:20},{left:0,top:0,height:0}),{status:20,body:44,reserve:92,height:64})
  const routes=[...app.pages,...app.subPackages.flatMap(p=>p.pages.map(route=>p.root+'/'+route))]
  assert.equal(new Set(routes).size,routes.length)
  assert(routes.includes('pages/garden/garden')&&routes.includes('pages/inbox/inbox'))
  assert.equal(app.window.navigationStyle,'custom')
  function includesNav(file,visited=new Set()){
    if(visited.has(file))return false
    visited.add(file)
    if(path.basename(file)==='student-nav.wxml')return true
    const markup=fs.readFileSync(file,'utf8')
    return [...markup.matchAll(/<include\s+src="([^"]+)"/g)].some(([,relative])=>includesNav(path.resolve(path.dirname(file),relative),visited))
  }
  for(const route of routes){
    const file=path.resolve('app',route+'.wxml')
    const config=JSON.parse(fs.readFileSync(path.resolve('app',route+'.json'),'utf8'))
    if(config.navigationStyle==='default'){
      assert.ok(config.navigationBarTitleText,route)
      continue
    }
    if(route==='pages/session/session'){
      assert.match(fs.readFileSync(path.resolve('app',route+'.js'),'utf8'),/redirectTo\(\{url:'\/gameplay\/word-match\/word-match'/)
      continue
    }
    if(route==='gameplay/word-match/word-match'){
      const markup=fs.readFileSync(file,'utf8')
      assert.match(markup,/padding-top:\{\{top\}\}px/)
      assert.match(markup,/bindtap="goBack"/)
      continue
    }
    const nav=state({route,data:{}},profile)
    assert.equal(nav.height,93)
    assert.equal(nav.back,!app.tabBar.list.some(tab=>tab.pagePath===route))
    assert.ok(nav.title)
    if(route==='pages/home/home'){
      const markup=fs.readFileSync(file,'utf8')
      assert.match(markup,/right:\{\{studentNav.reserve\}\}px/)
      assert.match(markup,/bindtap="continueCourse"/)
      assert.match(markup,/bindtap="freeCourse"/)
    }else assert(includesNav(file),route)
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
    back(view('pages/mall/detail'));assert.deepEqual(calls.splice(0),['/pages/mall/mall'])
    back(view('pages/shop/shop'));assert.deepEqual(calls.splice(0),['/pages/mall/mall'])
    back(view('pages/course-route/course-route'));assert.deepEqual(calls.splice(0),['/pages/home/home'])
    global.getCurrentPages=()=>[{},{}]
    back(game);assert.deepEqual(calls.splice(0),['back','/pages/home/home'])
    global.wx.navigateBack=opts=>{calls.push('back');opts.success()}
    back(game);assert.deepEqual(calls.splice(0),['back'])
  }finally{Object.assign(global,previous)}
})

test('dictionary and wallet deep links identify their actual level in the header',()=>{
  const title=(route,query)=>state({route,query,data:{}}).title
  const dictionary='pages/dictionary/dictionary'
  assert.equal(title(dictionary,{id:'42'}),'词条详情')
  assert.equal(title(dictionary,{book:'classroom',unit:'1'}),'教材词表')
  assert.equal(title(dictionary,{view:'words',slug:'vocabulary'}),'词书词表')
  assert.equal(title(dictionary,{view:'words'}),'查词')
  assert.equal(title('pages/shop/shop',{view:'ledger'}),'金币收支明细')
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
