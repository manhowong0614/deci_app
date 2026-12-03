const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {api,open,tap,navigate}=require('./mini-pages.cjs')

const day='2026-12-03'
const odds=[40,30,20,8,2]
const prizes=[6,10,16,30,60].map((coins,i)=>({id:'coins-'+coins,coins,chance_bp:odds[i]*100,color:'#ffae1b'}))
const view={day,server_time:1796269500,next_at:1796294400,balance:112,can_draw:true,odds_version:'wheel-1',prizes,receipt:null}
const done={...view,balance:142,can_draw:false,receipt:{id:'proof',prize_id:'coins-30',coins:30,odds_version:'wheel-1'}}
const profile={growth:{xp:0,level:1,to_next_level:100},preferences:{},balance:112,member_until:0,server_time:1}

test('draw is server-authoritative, retries the same day, and refreshes wallet',async()=>{
  const orig={get:api.get,post:api.post}
  let page,profilePage,current=view,replies=0
  api.get=async path=>{
    if(path==='/lottery')return current
    if(path==='/me')return profile
    if(path==='/me/overview')return {}
    if(path==='/shop')return {items:[]}
    if(path==='/wallet')return {balance:142,entries:[{id:'win',reason:'lottery:'+day,amount:30}]}
    if(path==='/clinic/preview')return {}
    throw new Error(path)
  }
  api.post=async (path,body)=>{
    assert.equal(path,'/lottery/draw')
    assert.deepEqual(body,{day})
    replies++
    current=done
    if(replies===1)throw Object.assign(new Error('lost reply'),{network:true})
    return done
  }
  try{
    profilePage=await open('/pages/profile/profile')
    profilePage.use(tap({id:'lottery'}))
    assert.equal(navigate(),'/pages/lottery/lottery')
    page=await open(navigate())
    page.setData({motion:'quiet'})
    assert.equal(page.data.showRules,true)
    page.toggleRules()
    assert.equal(page.data.showRules,false)
    page.toggleRules()
    assert.deepEqual(page.data.prizes.map(x=>x.probability),['40%','30%','20%','8%','2%'])
    await page.draw()
    assert(page.data.notice.includes('未确认'))
    assert.equal(page.data.awardOpen,false)
    assert.equal(page.data.state.balance,112)
    await Promise.all([page.draw(),page.draw()])
    assert.equal(page.data.state.balance,142)
    assert.equal(page.data.state.receipt.coins,30)
    assert.equal(page.data.rotation,108)
    assert.equal(page.data.state.can_draw,false)
    assert.equal(page.data.awardOpen,true)
    assert.equal(page.data.awardReceipt.coins,30)
    page.closeAward()
    assert.equal(page.data.awardOpen,false)
    await page.draw()
    assert.equal(replies,2)
    await page.reload()
    assert.equal(page.data.state.receipt.id,'proof')
    assert.equal(page.data.awardOpen,false)
    page.wallet()
    assert.equal(navigate(),'/pages/shop/shop')
    const wallet=await open(navigate())
    assert.equal(wallet.data.entries[0].label,'每日抽奖 · '+day)
    wallet.onUnload()
    assert(JSON.parse(fs.readFileSync('app/app.json','utf8')).pages.includes('pages/lottery/lottery'))
  }finally{page?.onUnload();profilePage?.onUnload();Object.assign(api,orig)}
})

test('normal motion does not spin or display a win until the server confirms',async()=>{
  const orig={get:api.get,post:api.post}
  let page,release
  api.get=async()=>view
  api.post=()=>new Promise(resolve=>{release=resolve})
  try{
    page=await open('/pages/lottery/lottery')
    page.setData({motion:'full'})
    const draw=page.draw()
    assert.equal(page.data.pending,true)
    assert.equal(page.data.rotation,0)
    assert.equal(page.data.state.receipt,null)
    assert.equal(page.data.awardOpen,false)
    release(done)
    await draw
    assert.equal(page.data.rotation,1548)
    assert.equal(page.data.rolling,true)
    assert.equal(page.data.state.balance,112)
    assert.equal(page.data.awardOpen,false)
    await new Promise(resolve=>setTimeout(resolve,1860))
    assert.equal(page.data.rotation,108)
    assert.equal(page.data.state.balance,142)
    assert.equal(page.data.pending,false)
    assert.equal(page.data.awardOpen,true)
    assert.equal(page.data.awardReceipt.id,'proof')
  }finally{page?.onUnload();Object.assign(api,orig)}
})

test('midnight conflict reloads without making another draw',async()=>{
  const orig={get:api.get,post:api.post}
  let page,reads=0,writes=0
  api.get=async()=>++reads===1?view:{...view,day:'2026-12-04'}
  api.post=async()=>{
    writes++
    throw Object.assign(new Error('day changed'),{status:409,code:'DAY_CHANGED'})
  }
  try{
    page=await open('/pages/lottery/lottery')
    await page.draw()
    assert.equal(page.data.state.day,'2026-12-04')
    assert.equal(page.data.state.can_draw,true)
    assert.equal(writes,1)
    assert(page.data.notice.includes('再点一次'))
    assert.equal(page.data.awardOpen,false)
  }finally{page?.onUnload();Object.assign(api,orig)}
})

test('returning after an in-flight draw shows its confirmed award once, historical receipts stay quiet',async()=>{
  const orig={get:api.get,post:api.post}
  let page,release,current=view
  api.get=async()=>current
  api.post=()=>new Promise(resolve=>{release=resolve})
  try{
    page=await open('/pages/lottery/lottery')
    const draw=page.draw()
    page.onHide()
    current=done;release(done);await draw
    assert.equal(page.data.awardOpen,false)
    await page.onShow()
    assert.equal(page.data.awardOpen,true)
    assert.equal(page.data.awardReceipt.coins,30)
    page.awardWallet()
    assert.equal(navigate(),'/pages/shop/shop')
    assert.equal(page.data.awardOpen,false)
    await page.reload()
    assert.equal(page.data.awardOpen,false)
    const revisited=await open('/pages/lottery/lottery')
    assert.equal(revisited.data.awardOpen,false)
    revisited.onUnload()
  }finally{page?.onUnload();Object.assign(api,orig)}
})

