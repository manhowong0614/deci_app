const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {image}=require('../app/lib/image-assets')
const wxs=require('../app/lib/image-assets.wxs')
const {activeTheme}=require('../app/lib/appearance')
const {presentResult}=require('../app/gameplay/shared/course-result')
const {viewport}=require('../app/lib/lobby-layout')
const app=require('../app/app.json')
const dir=path.resolve(__dirname,'../app')
const routes=app.pages.concat(app.subPackages.flatMap(group=>group.pages.map(page=>group.root+'/'+page)))

test('晴空草地素材在 JS 与 WXS 中指向同一 OSS 对象，小程序目录无图片文件',()=>{
  const files=fs.readdirSync(dir,{recursive:true})
  assert.deepEqual(files.filter(f=>/\.(png|jpe?g|webp|svg|gif|avif)$/i.test(f)),[])
  const assets=new Set()
  for(const f of files.filter(f=>/\.(js|wxml|wxs)$/.test(f)&&!f.includes('image-assets.'))){
    const source=fs.readFileSync(path.join(dir,f),'utf8')
    for(const [key] of source.matchAll(/\/assets\/sky\/[a-z-]+\.png/g))assets.add(key)
  }
  assert.ok(assets.size>=15)
  for(const key of assets){
    assert.match(image(key),/^https:\/\/[^/]+\.aliyuncs\.com\/deci\/images\/[a-f0-9]{64}\.png$/)
    assert.equal(wxs.image(key),image(key))
  }
})

test('新版学习页使用共享日夜主题，其他页面保留已购皮肤，夜间与已购皮肤不套用白天配色',()=>{
  const theme=activeTheme({})
  assert.deepEqual(['sky','key','warm','ink'].map(k=>theme.day[k]),['#c0e3f5','#a9cd65','#fcf5d2','#25452e'])
  assert.notEqual(theme.day.ink,theme.night.ink)
  assert.notEqual(activeTheme({shopTheme:'dawn'}).day.key,theme.day.key)
  for(const route of routes){
    const w=fs.readFileSync(path.join(dir,route+'.wxml'),'utf8')
    if(['pages/home/home','pages/library/library','core/me','core/flow'].includes(route)){
      assert.match(w,/include src=".*layout.wxml"/,route)
      assert.match(fs.readFileSync(path.join(dir,route+'.wxss'),'utf8'),/theme.wxss/,route)
      const theme=fs.readFileSync(path.join(dir,'core/theme.wxss'),'utf8')
      assert.match(theme,/dc-day\{.*--base:#FAF8F2/)
      assert.match(theme,/dc-night\{.*--base:#151719/)
      continue
    }
    assert.match(w,/!(deciNight|night)&&!shopTheme\?'sky-day'/,route)
    assert.match(w,/is="forest-scene"|\/assets\/sky\/meadow\.png/,route)
  }
})

test('390 × 844 首页采用样板的位置和高度，未选教材不预占进度位置',()=>{
  const v=viewport(390,800,34,46,true)
  assert.deepEqual([v.cardTop+44,v.cardHeight,v.speechTop+44,v.speechWidth,v.logoHeight],[528,179,181,186,98])
  const guest=viewport(390,800,34,46,false)
  assert.equal(guest.cardTop+guest.cardHeight,v.cardTop+v.cardHeight)
  assert.ok(guest.cardHeight<v.cardHeight)
})

test('结算只显示本次可计算的时长，不为恢复会话或异常时钟编造用时',()=>{
  const run={lesson:{unit_no:3,lesson_no:6},game:'match',mode:'formal',status:'passed',now:163,
    result:{lesson_passed:true,answers_total:8,answers_correct:7,unit_progress:{done:6,total:8}}}
  const result=presentResult(run,100)
  assert.deepEqual([result.elapsed,result.accuracy,result.unitPercent],['01:03',88,75])
  assert.equal(presentResult(run,null).elapsed,'')
  assert.equal(presentResult(run,164).elapsed,'')
})

test('教材卡先展示教材和进度再提供闯关，保留切换、闯关和布局编辑操作',()=>{
  const w=fs.readFileSync(path.join(dir,'pages/home/classic.wxml'),'utf8')
  const order=['bindtap="openCoursePicker"','class="lobby-course-progress"','bindtap="continueCourse"'].map(x=>w.indexOf(x))
  assert.ok(order[0]>0&&order[0]<order[1]&&order[1]<order[2])
  assert.match(w,/bindlongpress="beginLayoutEdit"/)
})
function localPage(t,route){
  let page
  const previous={wx:global.wx,Page:global.Page}
  global.wx={getStorageSync:()=>null,pageScrollTo(){}}
  global.Page=cfg=>{page={...cfg,route,data:structuredClone(cfg.data),setData(d,cb){Object.assign(this.data,d);cb?.()}}}
  const file=require.resolve('../app/'+route)
  delete require.cache[file]
  require(file)
  t.after(()=>{page.onUnload?.();delete require.cache[file];Object.assign(global,previous)})
  return page
}
const tap=dataset=>({currentTarget:{dataset}})

test('田地操作层按选中的地块打开，返回只关弹层，切换集市不遗留遮罩',t=>{
  const page=localPage(t,'pages/garden/garden')
  page.onLoad({})
  page.setData({plots:[{index:1,status:'growing'},{index:2,status:'ready'}]})
  page.select(tap({status:'ready'}))
  assert.equal(page.data.selected.index,2)
  assert.equal(page.data.plotOpen,true)
  page.studentBack()
  assert.equal(page.data.plotOpen,false)
  page.select(tap({index:1}))
  assert.equal(page.data.selected.index,1)
  page.tabTo(tap({tab:'market',market:'orders'}))
  assert.equal(page.data.plotOpen,false)
  assert.equal(page.data.tab,'market')
})

test('教材路径按真实课次分段，未开放、复习、闯关节点分流',async t=>{
  const api=require('../app/lib/api')
  const page=localPage(t,'pages/course-route/course-route')
  const book={id:'primary',title:'课本',stage:'小学',edition:'人教版'}
  const lessons=Array.from({length:10},(_,i)=>({id:'L'+i,number:i+1,status:i<5?'passed':i===5?'current':'locked'}))
  const next={id:'L5',unit_id:'U3',lesson_no:6,unit_no:3}
  t.mock.method(api,'get',async p=>p==='/course-route-books'?{items:[book],selected:book.id}:{
    book,units:[{id:'U3',number:3,title:'动物朋友',status:'current',lessons,total:10,done:5}],next,total:10,done:5})
  page.onLoad({view:'map',book:book.id})
  await page.onShow()
  const rows=page.data.lessonPath.rows
  assert.deepEqual(rows.map(r=>r.nodes.length),[8,2])
  assert.deepEqual(rows.flatMap(r=>r.nodes.map(n=>n.id)),lessons.map(l=>l.id))
  let target=''
  page.startNext=()=>{target='start'}
  page.openReview=e=>{target=e.currentTarget.dataset.lessonId}
  const pin=lessonId=>page.openPathLesson(tap({unitId:'U3',lessonId}))
  pin('L8')
  assert.equal(target,'')
  assert.match(page.data.notice,/先通过/)
  pin('L2')
  assert.equal(target,'L2')
  pin('L5')
  assert.equal(target,'start')
})

const api=require('../app/lib/api')
const list=(items,cursor=null)=>({items,total:items.length,next_cursor:cursor,editions:1})
test('搜单词的键盘和按钮均提交最新输入，迟到的首屏与分页不会覆盖新结果',async t=>{
  const page=localPage(t,'pages/dictionary/dictionary')
  const requests=[]
  t.mock.method(api,'get',(path,params)=>new Promise(resolve=>requests.push({path,params,resolve})))
  page.onLoad({view:'words',slug:'pep-3a',label:encodeURIComponent('三年级上册')})
  const initial=page.onShow()
  assert.equal(page.data.loading,false)
  assert.equal(page.data.listTitle,'三年级上册')
  page.type({detail:{value:'ca'}})
  const first=page.search({detail:{value:'  cat '}})
  assert.equal(requests[1].path,'/dictionary/words')
  assert.deepEqual(requests[1].params,{book_slug:'pep-3a',q:'cat',limit:30,cursor:undefined})
  await page.search({detail:{value:{keyword:'cat'}}})
  assert.equal(requests.length,2)
  requests[1].resolve(list([{headword:'cat'}],'next'))
  await first
  requests[0].resolve(list([{headword:'apple'}]))
  await initial
  assert.equal(page.data.rows[0].headword,'cat')
  const paging=page.more()
  assert.equal(requests[2].params.cursor,'next')
  const second=page.search({detail:{value:{keyword:'dog'}}})
  assert.equal(page.data.cursor,null)
  assert.deepEqual(page.data.rows,[])
  assert.equal(requests[3].params.q,'dog')
  requests[3].resolve(list([{headword:'dog'}]))
  await second
  requests[2].resolve(list([{headword:'cattle'}]))
  await paging
  assert.deepEqual(page.data.rows,[{headword:'dog'}])
  const clear=page.clearSearch()
  assert.equal(requests[4].params.q,'')
  assert.equal(requests[4].params.book_slug,'pep-3a')
  requests[4].resolve(list([]))
  await clear
  assert.equal(page.data.term,'')
  assert.equal(page.data.draft,'')
})
test('搜词停顿自动提交，失败可用相同关键词重试，教材和单元范围不丢失',async t=>{
  const page=localPage(t,'pages/dictionary/dictionary')
  const requests=[]
  t.mock.method(api,'get',async(path,params)=>{
    requests.push({path,params})
    if(requests.length===1)throw Error('网络异常')
    return list([{en:'look up'}])
  })
  page.onLoad({book:'edition',unit:'u1'})
  page.type({detail:{value:'l'}})
  page.type({detail:{value:' look    up '}})
  await new Promise(resolve=>setTimeout(resolve,620))
  assert.equal(requests.length,1)
  assert.deepEqual(requests[0],{path:'/words',params:{book_id:'edition',unit_id:'u1',q:'look up',cursor:undefined}})
  assert.equal(page.data.refreshError,'网络异常')
  await page.reload()
  assert.deepEqual(requests[0],requests[1])
  assert.equal(page.data.refreshError,'')
  assert.equal(page.data.rows[0].en,'look up')
})
test('词典和闯关教材共用真实封面，保留册次并拒绝任意相对路径',t=>{
  localPage(t,'pages/dictionary/dictionary')
  const {sourceMaterial,selection}=require('../app/lib/materials')
  const {bookCover}=require('../app/lib/course-books')
  const cover_url='/deci/v1/course-preview/media/edition-3/book-cover'
  const book=sourceMaterial({book_slug:'edition-3',series_name:'北京版',title_zh:'三年级上册',
    category_id:'primary',word_count:120,cover_url})
  assert.equal(book.cover,api.resource(cover_url))
  assert.equal(book.cover,bookCover({id:'edition-3',cover_url}))
  assert.equal(selection([book],'primary').volumeCards[0].wordCount,120)
  assert.equal(bookCover({id:'new',cover_url:'/deci/v1/course-preview/media/book-cover'}),api.resource('/deci/v1/course-preview/media/book-cover'))
  assert.equal(bookCover({id:'new',cover_url:'../../unexpected'}),'')
})
test('首页和我的均在当前页邀请，分享按钮带邀请码，普通分享不带码',async t=>{
  const code='a'.repeat(32)
  const get=t.mock.method(api,'get',async()=>({coins:30,count:1,inviter_reward:30,new_reward:20}))
  const post=t.mock.method(api,'post',async()=>({code}))
  for(const route of ['pages/home/classic','pages/profile/profile']){
    const page=localPage(t,route)
    page.setData({me:{}})
    if(route.includes('home'))await page.tapLobbyEntry(tap({id:'share'}))
    else await page.inviteFriends()
    assert.equal(page.data.inviteOpen,true)
    assert.equal(page.data.invite.coins,30)
    assert.equal(page.onShareAppMessage({from:'button'}).path,'/pages/referral/referral?code='+code)
    assert.equal(page.onShareAppMessage({from:'menu'}).path,'/pages/home/home')
    page.studentBack()
    assert.equal(page.data.inviteOpen,false)
    assert.equal(page.onShareAppMessage({from:'button'}).path,'/pages/home/home')
  }
  assert.deepEqual(get.mock.calls.map(c=>c.arguments[0]),['/referrals','/referrals'])
  assert.deepEqual(post.mock.calls.map(c=>c.arguments[0]),['/referrals/share','/referrals/share'])
})
test('邀请弹窗处理访客、断网、重复点击和关闭后的延迟响应',async t=>{
  const page=localPage(t,'pages/profile/profile')
  const pending=[]
  t.mock.method(api,'get',()=>new Promise((resolve,reject)=>pending.push({resolve,reject})))
  await page.inviteFriends()
  assert.equal(page.data.authOpen,true)
  page.closeAuth()
  assert.equal(page.afterSignin,null)
  page.setData({me:{}})
  const first=page.inviteFriends()
  await page.inviteFriends()
  assert.equal(pending.length,1)
  pending[0].reject(Error('连接失败'))
  await first
  assert.equal(page.data.inviteError,'连接失败')
  const retry=page.inviteFriends()
  page.closeInvite()
  const reopened=page.inviteFriends()
  pending[2].resolve({code:'new'})
  await reopened
  pending[1].resolve({code:'old'})
  await retry
  assert.equal(page.data.invite.code,'new')
  assert.equal(page.data.inviteError,'')
})
test('同步蒙层隐藏独立标签栏，成功或失败后恢复，局部加载不遮挡页面',async t=>{
  const overlay=require('../app/lib/page-overlay')
  assert.equal(overlay.hidden({loading:true}),true)
  assert.equal(overlay.hidden({refreshing:true}),false)
  assert.equal(overlay.hidden({contentLoading:true}),false)
  const page=localPage(t,'pages/library/classic')
  const hidden=[]
  page.getTabBar=()=>({setOverlayHidden:value=>hidden.push(value)})
  const previous=global.getApp
  global.getApp=()=>({globalData:{}})
  t.after(()=>{global.getApp=previous})
  t.mock.method(api,'all',async()=>{throw Error('断网')})
  t.mock.method(api,'get',async()=>null)
  page.onLoad({})
  await page.onShow()
  assert.equal(page.data.pageError,'断网')
  assert.ok(hidden.includes(true))
  assert.equal(hidden.at(-1),false)
  api.all.mock.mockImplementation(async()=>[])
  await page.reload()
  assert.equal(page.data.pageError,'')
  assert.equal(hidden.at(-1),false)
})

test('圆形发音按钮可播放或停止，切换词条和退出页面释放音频',t=>{
  let component,ended,destroyed=0
  const previous={Component:global.Component,wx:global.wx}
  global.Component=cfg=>{component=cfg}
  global.wx={createInnerAudioContext:()=>({
    onPlay(fn){this.start=fn},onEnded(fn){ended=fn},onError(){},play(){this.start()},destroy(){destroyed++}
  })}
  const file=require.resolve('../app/components/pronounce/index')
  delete require.cache[file]
  require(file)
  const sound={...component.methods,data:{...component.data,src:'/deci/v1/course-preview/media/word',iconOnly:true},setData(data){Object.assign(this.data,data)}}
  t.after(()=>{sound.stopAudio();delete require.cache[file];Object.assign(global,previous)})
  sound.toggle()
  assert.equal(sound.data.playing,true)
  const firstEnd=ended
  sound.toggle()
  assert.equal(sound.data.playing,false)
  sound.toggle()
  firstEnd()
  assert.equal(sound.data.playing,true)
  component.properties.src.observer.call(sound)
  assert.equal(sound.data.playing,false)
  sound.toggle()
  component.pageLifetimes.hide.call(sound)
  assert.equal(sound.data.playing,false)
  assert.equal(destroyed,3)
})
