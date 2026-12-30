const test=require('node:test')
const assert=require('node:assert/strict')
const create=require('../app/core/page')
const api=require('../app/lib/api')
const model=require('../app/core/study')
const {render}=require('../app/core/screens')
const games=require('../app/lib/published-games')
const manifest=require('../app/app.json')
const words=['curious','discover','quiet','beautiful','library'].map((en,i)=>({
  en,zh:['好奇的，求知欲强的','发现','安静的','美丽的','图书馆'][i],sense_id:'test.'+i,unit_id:3,
  phonetic:'ˈkjʊəriəs',audio_url:'/deci/audio/'+i,source_word_id:i+1
}))
const dates=model.day

test('启动页与分享使用同一条品牌口号，加载失败时仍展示错误',t=>{
  const old=global.wx
  t.after(()=>{global.wx=old})
  global.wx={getStorageSync:()=>null}
  const page=create(1)
  page.onLoad()
  page.layout=()=>({})
  page.setData=patch=>Object.assign(page.data,patch)
  const slogan='让每一个单词，以不同的方式与你相遇。'
  page.loading()
  assert.ok(JSON.stringify(page.data.nodes).includes(slogan))
  assert.equal(page.onShareAppMessage().title,'得词 · '+slogan)
  page.loading('内容加载失败')
  assert.match(JSON.stringify(page.data.nodes),/内容加载失败/)
  assert.ok(!JSON.stringify(page.data.nodes).includes(slogan))
})

test('三档复习按自然日计算，组结算幂等，生词、练习、游戏分离',()=>{
  const s=model.empty(),g=model.begin('new',words,1)
  words.forEach(()=>model.introduce(g,false,true))
  assert.equal(g.phase,7)
  for(const n of [0,1,2,2,2])model.grade(g,n)
  model.finish(s,g,'2026-12-31')
  model.finish(s,g,'2026-12-31')
  const t=model.schedule(s,words,'2027-01-01')
  assert.equal(t.review.length,4)
  assert.equal(t.fresh.length,0)
  assert.equal(s.days['2026-12-31'].skills.认读[1],5)
  const second={...words[0],zh:'古怪的'}
  model.skill(s,second,'拼写',false,'curios')
  assert.equal(model.schedule(s,[second],dates()).fresh.length,1)
  assert.equal(games.games.length,29)
  assert.deepEqual(manifest.tabBar.list.map(x=>x.text),['今日','词库','我的'])
})

test('49 个产品视图可用真实页面事件进入，日夜布局无丢失节点',async t=>{
  const old={wx:global.wx,getApp:global.getApp}
  const storage=new Map(),visited=new Set(),links=[]
  const book={id:'pep',edition:'人教版',volume:'七年级上册',units:[{id:3,name:'Unit 3 · My School',word_count:5}]}
  let owner='lin'
  const app={globalData:{}}
  global.getApp=()=>app
  global.wx={
    getStorageSync:k=>structuredClone(storage.get(k)),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),
    getWindowInfo:()=>({statusBarHeight:47,windowWidth:390,windowHeight:844,screenHeight:844,safeArea:{top:47,bottom:810}}),
    getMenuButtonBoundingClientRect:()=>({height:33,top:53,left:287}),
    createInnerAudioContext:()=>({play(){},stop(){},destroy(){},onError(){},onEnded(){}}),
    showToast:({title})=>assert.fail(title),switchTab:({url})=>links.push(url),navigateTo:({url})=>links.push(url),
    navigateBack:()=>links.push('back'),showActionSheet:({success})=>success({tapIndex:1})
  }
  t.after(()=>Object.assign(global,old))
  t.mock.method(api,'learner',()=>owner)
  t.mock.method(api,'get',async path=>{
    if(path==='/me')return {nickname:'Lin',server_time:100}
    if(path==='/books')return {items:[book,{...book,id:'two',volume:'八年级上册'}]}
    if(path==='/inbox')return {unread:1,items:[{id:'message',title:'学习提醒',at:100,detail:'练习',unread:true}]}
    if(path==='/dictionary/words')return {items:words}
    if(path.startsWith('/dictionary/words/')){
      const w=words[Number(path.split('/').at(-1))-1]
      return {translations:[{gloss_zh:w.zh,sense_no:1},{gloss_zh:'第二义项',sense_no:2}],
        sentences:[{sentence_en:'I am '+w.en+' about the stars.',gloss_zh:'我对星星很好奇。',sense_no:1},
          {sentence_en:'What a curious sight!',gloss_zh:'好奇怪的景象！',sense_no:2,
            source_label:'教材原句',source_page:24,audio_url:'/deci/audio/second'}],
        phrases:[{phrase_en:'be curious about',gloss_zh:'对……好奇',audio_url:'/deci/audio/phrase'}]}
    }
    throw Error(path)
  })
  t.mock.method(api,'all',async()=>words)
  t.mock.method(api,'put',async()=>({}))
  function check(nodes,depth=0){
    assert.ok(depth<=7,'模板层数不足')
    for(const x of nodes){
      assert.ok(!x.icon||!x.icon.includes('NaN'))
      assert.doesNotMatch(x.text||'',/undefined|NaN/)
      if(x.nodes)check(x.nodes,depth+1)
    }
  }
  async function mount(action,root=0){
    const p=create(root)
    p.setData=function(patch){
      Object.assign(this.data,patch)
      if(!patch.screen)return
      visited.add(patch.screen)
      check(patch.nodes)
      check(render(p,true))
      assert.ok(JSON.stringify(patch.nodes).length<900000)
    }
    p.onLoad({action})
    await p.reload()
    return p
  }
  async function tap(p,...actions){
    for(const a of actions){
      const key=String(a)
      function find(nodes){return nodes.some(x=>x.a===key||x.nodes&&find(x.nodes))}
      assert.ok(find(p.data.nodes),'找不到 '+p.view+' → '+key)
      await p.tap({currentTarget:{dataset:{action:key}}})
    }
  }
  // The normal home flow is reading. Exercise the optional quiz path below
  // under a different learner, including pre-existing recall preferences.
  owner='reader'
  let reader=await mount('2')
  await tap(reader,'book:0',4,'minus','minus','minus','plan')
  reader=await mount('continue')
  for(let i=0;i<words.length;i++){
    assert.equal(reader.view,5)
    assert.equal(reader.focus.en,words[i].en)
    assert.equal(reader.cue,null)
    assert.doesNotMatch(JSON.stringify(reader.data.nodes),/组内回忆|查看释义|核对答案|正确率|dc-input/)
    if(i===2){
      reader.onUnload()
      const today=await mount('',1)
      assert.equal(today.plan.fresh.length,0)
      assert.equal(today.plan.log.learn.length,2)
      assert.match(JSON.stringify(today.data.nodes),/quiet/)
      assert.doesNotMatch(JSON.stringify(today.data.nodes),/组内回忆/)
      reader=await mount('resume')
      assert.equal(reader.focus.en,words[i].en)
    }
    await tap(reader,'next')
    assert.equal(reader.plan.log.learn.length,i+1)
  }
  assert.equal(reader.state.session,null)
  assert.deepEqual(reader.plan.log.skills,{})
  assert.equal(reader.lists.mastered.length,0)
  assert.equal(reader.lists.wrong.length,0)
  assert.equal(links.at(-1),'/pages/home/home')
  for(const word of reader.lists.learned)word.next=dates(-1)
  reader.save()
  reader=await mount('continue')
  assert.equal(reader.view,5)
  assert.equal(reader.group.mode,'review')
  await tap(reader,'known','next')
  assert.equal(reader.view,5)
  assert.equal(reader.lists.mastered.length,1)
  assert.equal(reader.plan.log.review.length,2)
  assert.deepEqual(reader.plan.log.skills,{})
  owner='lin'
  await mount('',1)
  let p=await mount('2')
  await tap(p,'book:0',4,'plan')
  p=await mount('39')
  await tap(p,'toggle:inlinePractice')
  await mount('',1)
  p=await mount('continue')
  assert.match(p.data.metrics,/Deci Latin.*Deci Hei.*--font-word:"Deci Display"/)
  const card=JSON.stringify(p.data.nodes)
  assert.doesNotMatch(card,/更多释义与用法|New word|Today|dc-track|"a":"6"/)
  assert.match(card,/第二义项.*好奇怪的景象.*常用搭配.*be curious about/)
  assert.match(card,/教材原句 · 第 24 页/)
  assert.equal(card.split('我对星星很好奇。').length,2)
  await tap(p,49,'fontEn:1')
  assert.match(p.data.metrics,/Deci Serif.*Deci Hei/)
  assert.doesNotMatch(p.data.metrics,/Deci Display/)
  await tap(p,'fontZh:0','back')
  assert.equal(p.view,5)
  assert.match(p.data.metrics,/Deci Serif.*Deci Song/)
  assert.equal(p.group.index,0)
  const audio=t.mock.method(p,'playAudio',()=>{})
  await tap(p,'example:1')
  assert.equal(audio.mock.calls.at(-1).arguments[0],'/deci/audio/second')
  await tap(p,'phraseClip:0')
  assert.equal(audio.mock.calls.at(-1).arguments[0],'/deci/audio/phrase')
  audio.mock.restore()
  await tap(p,20)
  p.input({currentTarget:{dataset:{name:'note'}},detail:{value:'例句'}})
  await tap(p,'note','save','next')
  p.onUnload()
  const home=await mount('',1)
  assert.equal(home.view,46)
  assert.doesNotMatch(JSON.stringify(home.data.nodes),/Welcome|Resume|已保存|得词/)
  assert.match(JSON.stringify(home.data.nodes),/discover/)
  p=await mount('resume')
  assert.equal(p.group.index,1)
  await tap(p,'next','next','next','next')
  async function resumeQuestion(page){
    const {view,group,focus,cue}=page
    page.onUnload()
    const today=await mount('',1)
    const hero=today.data.nodes.find(n=>n.c.includes('dc-focusWord'))
    assert.equal(hero.nodes[0].text,focus.en)
    assert.equal(hero.a,'resume')
    const resumed=await mount('resume')
    assert.equal(resumed.view,view)
    assert.equal(resumed.group.index,group.index)
    assert.deepEqual(resumed.cue,cue)
    return resumed
  }
  p=await resumeQuestion(p)
  assert.equal(p.cue.type,'context')
  assert.equal(p.cue.en.replace('______',p.cue.term),p.cue.original.en)
  assert.ok(!JSON.stringify(p.data.nodes).includes(p.cue.term))
  const answer=value=>p.input({currentTarget:{dataset:{name:'answer'}},detail:{value}})
  answer(p.group.items[1].en)
  await tap(p,'reveal')
  assert.equal(p.group.attempt.ok,false)
  assert.doesNotMatch(JSON.stringify(p.data.nodes),/grade:2/)
  await tap(p,'grade:0','reveal','grade:1')
  for(let i=0;i<3;i++){
    answer(p.cue.term)
    await tap(p,'reveal')
    assert.equal(p.group.attempt.ok,true)
    await tap(p,'grade:2')
  }
  assert.equal(p.view,13)
  assert.deepEqual(p.plan.log.skills.语境,[3,4])
  await tap(p,'retryGroup')
  // Shuffling can otherwise clear both errors before the wrong-word list is exercised.
  await tap(p,'option:'+p.options.findIndex(x=>x!==p.solution),'submit')
  await tap(p,'option:'+p.options.indexOf(p.solution),'submit')
  assert.equal(p.view,36)
  await tap(p,'back','continue',15,38)
  const library=await mount('',17)
  assert.doesNotMatch(JSON.stringify(library.data.nodes),/My library|dc-title|得词/)
  await mount('',37)
  p=await mount('18')
  p.term='curious'
  await tap(p,'search','result:0','sense:1',6,'back','vocab',16)
  assert.equal(p.view,16)
  p=await mount('21')
  await tap(p,22,'selectList','trainSelection')
  assert.equal(p.view,25)
  p=await mount('23')
  await tap(p,'selectUnit','pick:0','free')
  assert.equal(p.group.mode,'free')
  for(const type of [26,27,29,30,31,32,35]){
    p=await mount('25')
    await tap(p,type===29?29:'quiz:'+type)
    assert.equal(p.view,type)
    if(type===27)await tap(p,'skip','retry')
  }
  p=await mount('25')
  await tap(p,33,'exam','examQuiz')
  p=await mount('39')
  assert.match(p.data.metrics,/Deci Serif.*Deci Song/)
  await tap(p,49,'fontReset','back')
  assert.match(p.data.metrics,/Deci Latin.*Deci Hei/)
  await tap(p,'theme')
  assert.equal(p.data.theme,'night')
  for(const n of [40,41,42,43])p=await mount(String(n))
  await tap(p,'games:0','play')
  assert.match(links.at(-1),/gameplay/)
  p=await mount('2')
  await tap(p,'book:1')
  const s=p.state
  for(const w of Object.values(s.words))if(w.learned)w.next=dates(-1)
  p.save()
  p=await mount('9')
  await tap(p,47,'batchPlan')
  p=await resumeQuestion(p)
  await tap(p,'reveal','grade:1')
  assert.deepEqual([...visited].sort((a,b)=>a-b),Array.from({length:49},(_,i)=>i+1))
  owner='another'
  const other=await mount('',1)
  assert.equal(other.view,45)
  assert.match(other.data.metrics,/Deci Latin.*Deci Hei/)
})

test('选教材按学段、版本、册次联动，搜索跨学段，错版封面不会混用',async t=>{
  const p=create(0)
  const old=global.wx
  global.wx={getWindowInfo:()=>({windowWidth:390,statusBarHeight:44})}
  t.after(()=>{global.wx=old})
  const units=[{id:'one',word_count:42},{id:'two',word_count:35}]
  const books=Array.from({length:12},(_,i)=>({id:'primary'+i,edition:'小学同步英语'+i+'版',
    volume:'三年级上册',publisher:'甲出版社',stage:'primary',units}))
  books.push({id:'junior',edition:'乙版',volume:'七年级下册',stage:'junior',units},
    {id:'pending',edition:'待审',stage:'primary',volume:'四年级下册',catalog_only:true,units})
  const base='https://hdjustice2026.oss-cn-shenzhen.aliyuncs.com/deci/images/'
  const cover=base+'a'.repeat(64)+'.jpg'
  const entries=['primary0','unrelated'].map((id,i)=>({book_slug:id,category_id:'primary',
    series_name:'甲社',title_zh:'三年级上册',word_count:77,cover_url:i?cover.replaceAll('aaaa','bbbb'):cover}))
  const get=t.mock.method(api,'get',async path=>{
    if(path==='/books')return {items:books}
    assert.equal(path,'/dictionary/categories')
    return {items:[{series:[{sections:[{books:entries}]}]}]}
  })
  p.setData=patch=>Object.assign(p.data,patch)
  p.onLoad({})
  p.state.book={id:'junior',kind:'textbook',title:'七年级下册',group:'乙版',units}
  p.refresh()
  await p.act('2')
  assert.equal(p.stage,'junior')
  assert.equal(p.books.length,1)
  await p.act('stage:primary')
  await p.completeCovers(p.shelf)
  assert.equal(p.books.length,12)
  assert.equal(p.books[0].wordCount,77)
  assert.equal(p.books[0].cover,cover)
  assert.equal(p.books[1].cover,'')
  assert.ok(JSON.stringify(p.data.nodes).includes('expandEditions'))
  await p.act('expandEditions')
  await p.act('edition:12')
  assert.deepEqual(p.books.map(x=>x.id),['primary11'])
  await p.act('expandEditions')
  assert.ok(JSON.stringify(p.data.nodes).includes('edition:12'))
  await p.act('edition:0')
  p.coverError({currentTarget:{dataset:{cover}}})
  assert.ok(!JSON.stringify(p.data.nodes).includes(cover))
  const input=value=>p.input({currentTarget:{dataset:{name:'filter'}},detail:{value}})
  input('7年级 下册')
  assert.equal(p.stage,'all')
  assert.deepEqual(p.books.map(x=>x.id),['junior'])
  input('')
  assert.equal(p.stage,'primary')
  input('甲出版社 三年级')
  assert.equal(p.books.length,12)
  await p.act('stage:dictionary')
  assert.equal(p.books.length,2)
  await p.act('stage:current')
  assert.equal(p.books[0].id,'junior')
  assert.equal(get.mock.calls.length,2)
})

test('旧计划和自学书架按教材 ID 使用同一张 OSS 原版封面',()=>{
  const {kit}=require('../app/core/ui')
  const {bookCover}=require('../app/lib/course-books')
  const covers=require('../app/lib/course-covers')
  const id='primary-en-3641977a92d1'
  const expected='https://hdjustice2026.oss-cn-shenzhen.aliyuncs.com/deci/images/ed3afa86ea6ac1dbd9d8573117afc11d20c02b5815bc64201810c724c88c4475.jpg'
  assert.ok(Object.keys(covers).length>=260)
  for(const name of Object.values(covers))assert.match(name,/^[a-f0-9]{64}\.(jpg|png)$/)
  const old={id,title:'三年级上册'}
  assert.equal(kit(false).cover(old).cover,expected)
  assert.equal(kit(true).cover({...old,cover:'outdated'}).cover,expected)
  assert.equal(bookCover({...old,self_study:true}),expected)
  assert.equal(kit(false,new Set([expected])).cover(old).cover,undefined)
  assert.equal(kit(false).cover({...old,id:'missing'}).cover,undefined)
})

test('默认中英文字体和词头字重在启动时全局加载，下载失败保留系统回退',t=>{
  const old=global.wx,fonts=[]
  t.after(()=>{global.wx=old})
  global.wx={
    request:({url,success,fail})=>{
      assert.match(url,/^https:\/\/hdjustice2026\.oss-cn-shenzhen\.aliyuncs\.com\/deci\/fonts\/[a-f0-9]{64}\.woff$/)
      if(!fonts.length)success({statusCode:200,data:new ArrayBuffer(67256)})
      else fail()
    },
    arrayBufferToBase64:()=> 'd09GRg==',
    loadFontFace:face=>fonts.push(face)
  }
  require('../app/lib/typography').loadFonts()
  assert.deepEqual(fonts.map(f=>f.family),['Deci Latin','Deci Hei','Deci Display'])
  assert.equal(fonts[2].desc.weight,'800')
  assert.ok(fonts.every(f=>f.global))
  assert.match(fonts[0].source,/data:font\/woff;base64/)
  assert.match(fonts[1].source,/https:/)
  const {loadFonts}=require('../app/lib/typography')
  loadFonts({fontZh:0,fontEn:1})
  loadFonts({fontZh:0,fontEn:0})
  assert.deepEqual(fonts.map(f=>f.family),['Deci Latin','Deci Hei','Deci Display','Deci Serif','Deci Song'])
})

test('拼读只采用本册、本单元、同义同音的已发布拆分',()=>{
  const {soundParts}=require('../app/core/catalog')
  const book='primary-en-3641977a92d1'
  const word={en:'ask',zh:'问',ipa:'/æsk/',unit:book+'/u02',book}
  const data={book,sounds:{ae:{ipa:'æ'},s:{ipa:'s'},k:{ipa:'k'}},items:[
    {word:'ask',unit:2,zh:'问',ipa:'æsk',parts:[
      {letter:'a',phones:['ae']},{letter:'s',phones:['s']},{letter:'k',phones:['k']}
    ]}
  ]}
  assert.deepEqual(soundParts(word,data).map(x=>x.letter+':'+x.sound),['a:æ','s:s','k:k'])
  for(const mismatch of [{book:'other'},{unit:3},{zh:'要求'},{ipa:'ɑːsk'}]){
    assert.deepEqual(soundParts({...word,...mismatch},data),[])
  }
  assert.deepEqual(soundParts(word,{...data,sounds:{}}),[])
  assert.deepEqual(soundParts(word,null),[])
})
