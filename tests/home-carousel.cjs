const isOssImage=value=>/^https:\/\/[^/]+\/deci\/images\/[a-f0-9]{64}\.(?:png|jpg|svg|webp)$/.test(value)
const test=require('node:test'),assert=require('node:assert/strict')
const {api,open,tap,navigate}=require('./mini-pages.cjs')
const {homeBanners}=require('../app/lib/home-banners')
const fs=require('node:fs')

test('banners show live learning, reward, companion and contest states without inventing progress',()=>{
  const banners=homeBanners({learning:{title:'继续上次学习',detail:'仓鼠消消乐',label:'继续学习'},bookTitle:'三年级英语',unit:{name:'Unit 1'},overview:{today:6},goal:10,hub:{review:{available:3}},
    lottery:{can_draw:false,receipt:{coins:30}},stationHome:{adopted:true,days:4,day_counted:true,story:'C01',plans:[{code:'C01',title:'树屋第一盏灯'}]},dailyHome:{state:'completed'}})
  assert.deepEqual(banners.map(item=>item.id),['learning','lottery','station','contest'])
  assert.equal(new Set(banners.map(item=>item.image)).size,4)
  assert(banners.every(item=>isOssImage(item.image)))
  assert(banners[0].status.includes('6 / 10'));assert(banners[0].detail.includes('Unit 1'))
  assert(banners[1].detail.includes('30 金币'));assert.equal(banners[1].cta,'查看今日奖励')
  assert.equal(banners[2].title,'树屋第一盏灯');assert(banners[2].detail.includes('4 个成长日'))
  assert.equal(banners[3].cta,'查看今日战报')
  const guest=homeBanners({guestPreview:true})
  assert.equal(guest[0].cta,'登录并开始')
  assert(!JSON.stringify(guest).includes('undefined'))
})

test('carousel controls, lifecycle and links use the existing real pages',async()=>{
  const original={get:api.get,all:api.all}
  let guest=false
  api.all=async()=>[]
  api.get=async path=>{
    if(path==='/me'){
      if(guest)throw Object.assign(new Error('请登录'),{code:'LOGIN_REQUIRED'})
      return {book_id:'book-a',unit_id:'unit-a',preferences:{daily_goal:10}}
    }
    if(path==='/books')return {items:[{id:'book-a',units:[{id:'unit-a',name:'Unit 1',groups:1},{id:'unit-b',name:'Unit 2',groups:1}]}]}
    if(path==='/check-in/today')return {state:'pending'}
    if(path==='/rounds/active')return null
    if(path==='/training/home')return {active:null,review:{available:3}}
    if(path==='/me/overview')return {today:6}
    if(path==='/lottery')return {can_draw:true}
    if(path==='/daily')return {state:'ready'}
    if(path==='/station')return {adopted:false,preview:{title:'小得的第一份故事'}}
    throw new Error(path)
  }
  try{
    const page=await open('/pages/home/home')
    assert(!page.data.showWelcome)
    assert.equal(page.data.banners.length,4)
    page.bannerChange({detail:{current:2}});assert.equal(page.data.bannerIndex,2)
    page.selectBanner(tap({index:3}));assert.equal(page.data.bannerIndex,3)
    page.selectBanner(tap({index:20}));assert.equal(page.data.bannerIndex,3)
    page.toggleBanner();assert.equal(page.data.bannerPaused,true)
    page.bannerTouchStart();assert.equal(page.data.bannerTouching,true)
    page.bannerTouchEnd();assert.equal(page.data.bannerTouching,false)
    page.onHide();assert.equal(page.data.bannerVisible,false);assert(!page.data.showWelcome)
    await page.onShow();assert.equal(page.data.bannerVisible,true);assert.equal(page.data.bannerPaused,true)
    page.openBanner(tap({id:'learning'}));assert(navigate().includes('unit=unit-a'))
    page.chooseUnit({detail:{value:1}});assert(page.data.banners[0].detail.includes('Unit 2'))
    page.openBanner(tap({id:'lottery'}));assert.equal(navigate(),'/pages/lottery/lottery')
    page.openBanner(tap({id:'station'}));assert.equal(navigate(),'/pages/station/station')
    page.openBanner(tap({id:'contest'}));assert.equal(navigate(),'/pages/daily/daily')
    page.setData({dailyHome:{state:'completed',round_id:'finished-round'}})
    page.openBanner(tap({id:'contest'}));assert.equal(navigate(),'/pages/daily/daily?id=finished-round')
    guest=true;await page.reload()
    assert.equal(page.data.stationHome,null)
    assert.equal(page.data.banners[0].cta,'登录并开始')
    assert.equal(page.data.learning.action,'signin')
    assert.equal(page.data.learning.progress,undefined)
    assert.equal(page.data.bannerIndex,0)
    const beforeSignin=navigate()
    for(const action of [()=>page.startLearning(),()=>page.wallet(),()=>page.reviewShortcut(),()=>page.openBanner(tap({id:'contest'}))]){
      page.closeAuth();action();assert.equal(page.data.authOpen,true);assert.equal(navigate(),beforeSignin)
    }
    const newHome=await open('/pages/home/home');assert(!newHome.data.showWelcome);newHome.onUnload()
    page.onUnload()
  }finally{Object.assign(api,original)}
})
