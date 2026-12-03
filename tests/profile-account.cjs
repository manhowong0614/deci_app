const test=require('node:test')
const assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')

test('guest mode never requests wx.login and consent gates explicit sign-in',async()=>{
  const original={login:wx.login,request:wx.request,navigateBack:wx.navigateBack}
  const calls=[]
  wx.login=({success})=>{calls.push('wx.login');success({code:'fixture'})}
  wx.request=opts=>{
    calls.push(opts)
    opts.success({statusCode:200,data:opts.url.endsWith('/sessions')
      ?{access_token:'short-lived-grant',expires_at:Date.now()/1000+7200}:{preferences:{},signed_out:true}})
  }
  wx.navigateBack=()=>calls.push('closed')
  try{
    const home=await open('/pages/home/home')
    assert.equal(home.data.guestPreview,true)
    const profile=await open('/pages/profile/profile')
    assert.equal(profile.data.guest,true)
    assert.deepEqual(calls,[])
    profile.use(tap({id:'wrong'}))
    assert.equal(navigate(),'/pages/signin/signin')
    const p=await open(navigate())
    await p.login()
    assert.equal(calls.length,0)
    assert(p.data.pageError.length>0)
    p.toggle()
    await p.login()
    assert.equal(calls[0],'wx.login')
    const data=calls.find(call=>call.url?.endsWith('/sessions')).data
    assert.equal(data.agreement,'deci-1')
    assert(data.device_id.length>=20)
    assert(calls.includes('closed'))
    await api.signOut()
    assert(calls.some(call=>call.url?.endsWith('/me/session/revoke')))
    await assert.rejects(api.get('/me'),e=>e.code==='LOGIN_REQUIRED')
    assert.equal(calls.filter(call=>call==='wx.login').length,1)
  }finally{
    for(const name of Object.keys(original)){if(original[name])wx[name]=original[name];else delete wx[name]}
  }
})

test('settings save functional preferences and profile shortcuts use real pages',async()=>{
  const get=api.get,put=api.put
  const prefs={daily_goal:10,game_sound:true,background_music:true,encouragement:true,voice_style:'auto'}
  const me={book_id:'demo',stage:'primary',nickname:'Learner',avatar:'owl',preferences:prefs,
    member_until:0,server_time:1,growth:{xp:0,level:1,to_next_level:100}}
  api.get=async path=>{
    if(path==='/me')return me
    if(path==='/books')return {items:[{id:'demo',edition:'Example',volume:'1'}]}
    if(path==='/me/reminder')return {available:false,checkin:false}
    if(path==='/me/overview')return {mastered:3,today:5,streak:2,achievements:1}
    if(path==='/shop')return {items:[]}
    throw new Error(path)
  }
  api.put=async(path,body)=>{assert.equal(path,'/me/preferences');return Object.assign(prefs,body)}
  try{
    const settings=await open('/pages/settings/settings')
    assert.equal(settings.data.savedTitle,'Example · 1')
    await settings.sound({...tap({id:'game_sound'}),detail:{value:false}})
    assert.equal(settings.data.prefs.game_sound,false)
    settings.material()
    assert(navigate().endsWith('settings?view=material'))
    const profile=await open('/pages/profile/profile')
    assert.equal(profile.data.stats.mastered,3)
    assert.equal(profile.data.goalPercent,50)
    assert.equal(profile.data.goalRemaining,5)
    assert.equal(profile.data.goalReached,false)
    prefs.daily_goal=5
    await profile.reload()
    assert.equal(profile.data.goalPercent,100)
    assert.equal(profile.data.goalRemaining,0)
    assert.equal(profile.data.goalReached,true)
    profile.use(tap({id:'wrong'}))
    assert.equal(getApp().globalData.libraryTab,2)
    assert.equal(navigate(),'/pages/library/library')
    profile.use(tap({id:'friends'}))
    assert.equal(navigate(),'/pages/friends/friends')
  }finally{api.get=get;api.put=put;delete getApp().globalData.libraryTab}
})

test('logout during login revokes the late session and never restores consent',async()=>{
  const original={login:wx.login,request:wx.request}
  const isolated=()=>{delete require.cache[require.resolve('../app/lib/api')];return require('../app/lib/api')}
  const client=isolated(),calls=[]
  let release
  wx.login=({success})=>success({code:'late-code'})
  wx.request=opts=>{
    calls.push(opts)
    if(opts.url.endsWith('/sessions'))release=()=>opts.success({statusCode:200,data:{access_token:'late',expires_at:Date.now()/1000+7200}})
    else opts.success({statusCode:200,data:{signed_out:true}})
  }
  try{
    const login=client.signIn(true)
    await new Promise(resolve=>setImmediate(resolve))
    await client.signOut()
    release()
    await assert.rejects(login,e=>e.code==='LOGIN_REQUIRED')
    assert.equal(wx.getStorageSync('deci.auth.consent'),null)
    assert(calls.some(c=>c.url.endsWith('/me/session/revoke')&&c.header.Authorization==='Bearer late'))
    await assert.rejects(client.get('/me'),e=>e.code==='LOGIN_REQUIRED')
  }finally{Object.assign(wx,original)}
})

test('saved consent restores login; logout discards late reads and reports revoke failures',async()=>{
  const original={login:wx.login,request:wx.request}
  delete require.cache[require.resolve('../app/lib/api')]
  const client=require('../app/lib/api')
  wx.setStorageSync('deci.auth.consent',{version:client.agreement,base:client.base(),device:'saveddevice1234567890'})
  wx.setStorageSync('deci.ui.playback',{game_sound:false})
  let release,logins=0
  wx.login=({success})=>{logins++;success({code:'restore-code'})}
  wx.request=opts=>{
    if(opts.url.endsWith('/sessions'))opts.success({statusCode:200,data:{access_token:'restored',expires_at:Date.now()/1000+7200}})
    else if(opts.url.endsWith('/me/session/revoke'))opts.fail()
    else release=()=>opts.success({statusCode:200,data:{nickname:'old-account'}})
  }
  try{
    const read=client.get('/me')
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(logins,1)
    await assert.rejects(client.signOut(),e=>e.network)
    release()
    await assert.rejects(read,e=>e.code==='LOGIN_REQUIRED')
    assert.equal(wx.getStorageSync('deci.ui.playback'),null)
    await assert.rejects(client.get('/me'),e=>e.code==='LOGIN_REQUIRED')
  }finally{Object.assign(wx,original)}
})

