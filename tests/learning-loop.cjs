const test=require('node:test')
const assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')

test('wallet redeems then equips collectibles and keeps base review free',async()=>{
  const orig={get:api.get,post:api.post}
  const row={id:'room-dusk',title:'树屋落日灯',price:60,owned:false,equipped:false}
  let balance=70
  api.get=async path=>{
    if(path==='/wallet')return {balance,entries:[],summary:{earned:70,spent:70-balance,refunds:0}}
    if(path==='/shop')return {items:[],exchange:[row],refresh_day:'2026-12-07',suggested:null}
    if(path==='/clinic/preview')return {}
    throw new Error(path)
  }
  api.post=async(path,body)=>{
    assert.equal(path,'/shop/exchange/room-dusk')
    if(body.action==='redeem'){assert.equal(body.price,60);row.owned=true;balance-=60}
    if(body.action==='equip')row.equipped=true
    return {}
  }
  try{
    const page=await open('/pages/shop/shop?offer=room-dusk')
    assert.equal(page.data.summary.earned,70)
    assert.equal(page.data.focused,'room-dusk')
    await page.collect(tap({id:row.id}))
    assert(page.data.collectibles[0].owned)
    assert.equal(page.data.balance,10)
    await page.collect(tap({id:row.id}))
    assert(page.data.collectibles[0].equipped)
    page.review()
    assert.equal(navigate(),'/pages/library/library')
    assert.equal(getApp().globalData.libraryTab,2)
  }finally{Object.assign(api,orig)}
})
test('family weekly report renders calendar data and routes to free reviews',async()=>{
  const get=api.get
  api.get=async path=>path==='/me'?{member_until:864000,server_time:1,preferences:{}}:
    {start:'2026-11-27',end:'2026-12-03',days:[{day:'2026-12-03',rounds:1}],weak_words:[{word:'map',focus:'音形'}]}
  let page
  try{
    page=await open('/pages/account/account?view=member')
    assert.equal(page.data.report.days[0].shortDay,'12-03')
    page.weak()
    assert.equal(navigate(),'/pages/training/training?view=reviews')
    page.freeWrong()
    assert.equal(navigate(),'/pages/library/library')
  }finally{page?.onUnload();api.get=get}
})

test('weekly report keeps null accuracy distinct from zero and uses observed activity for chart heights',()=>{
  const {weeklyView}=require('../app/lib/weekly-report')
  const view=weeklyView({active_days:3,prior_active_days:1,accuracy:0,days:[
    {day:'2026-12-02',rounds:1,observed:4,accuracy:null},{day:'2026-12-03',rounds:2,observed:8,accuracy:0}]})
  assert.equal(view.accuracyLabel,'0%')
  assert.match(view.days[0].accuracyLabel,/尚无/)
  assert.equal(view.days[1].accuracyLabel,'0%')
  assert.deepEqual(view.days.map(day=>day.height),[50,100])
  assert.match(view.comparison,/多学了 2 天/)
  assert.equal(weeklyView({accuracy:null}).accuracyLabel,'—')
})

test('report never loads without entitlement, clears a revoked report and hides on expiry',async()=>{
  const get=api.get
  const me={member_until:0,server_time:100,trial_used:false,preferences:{}}
  let reads=0,denied=false,page
  api.get=async path=>{
    if(path==='/me')return me
    assert.equal(path,'/me/report');reads++
    if(denied)throw Object.assign(new Error('体验已结束'),{code:'ENTITLEMENT_REQUIRED'})
    return {days:[],weak_words:[],accuracy:null}
  }
  try{
    page=await open('/pages/account/account?view=member')
    assert.equal(reads,0);assert.equal(page.data.report,null)
    me.member_until=864100;me.trial_used=true
    await page.reload();assert(page.data.report)
    denied=true;await page.reload();assert.equal(page.data.report,null)
    assert.equal(page.data.remaining,0);assert.equal(page.data.pageError,'')
    denied=false;me.member_until=100.025
    await page.reload();assert(page.data.report)
    await new Promise(resolve=>setTimeout(resolve,40))
    assert.equal(page.data.report,null)
    me.member_until=864100;await page.reload();assert(page.data.report)
    page.onHide();assert.equal(page.data.report,null)
    me.member_until=99;await page.onShow();assert.equal(page.data.report,null)
  }finally{page?.onUnload();api.get=get}
})

test('weekly report never reappears if hidden while a request is in flight',async()=>{
  const get=api.get
  let finish,page,slow=false
  api.get=async path=>path==='/me'?{member_until:864000,server_time:1,preferences:{}}:
    slow?new Promise(resolve=>{finish=resolve}):{days:[]}
  try{
    page=await open('/pages/account/account?view=member')
    slow=true
    const refresh=page.reload()
    await Promise.resolve();page.onHide()
    finish({days:[]});await refresh
    assert.equal(page.data.report,null)
  }finally{page?.onUnload();api.get=get}
})

test('changed exchange offers refresh before retry and double taps cannot debit twice',async()=>{
  const original={get:api.get,post:api.post}
  let offered=60,finish,writes=0
  api.get=async path=>path==='/wallet'?{balance:100,entries:[]}:path==='/shop'?{items:[],exchange:[{id:'room-dusk',price:offered,title:'树屋落日灯'}]}:{}
  api.post=async()=>{writes++;offered=80;throw Object.assign(new Error('报价已更新'),{code:'OFFER_CHANGED'})}
  try{
    const page=await open('/pages/shop/shop')
    await page.collect(tap({id:'room-dusk'}))
    assert.equal(page.data.collectibles[0].price,80)
    api.post=async()=>{writes++;await new Promise(resolve=>{finish=resolve});return {}}
    const first=page.collect(tap({id:'room-dusk'}))
    await Promise.resolve();await Promise.resolve()
    await page.collect(tap({id:'room-dusk'}))
    finish();await first
    assert.equal(writes,2)
    assert.equal(page.data.exchanging,'')
  }finally{Object.assign(api,original)}
})

