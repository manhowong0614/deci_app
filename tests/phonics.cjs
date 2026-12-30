const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const api=require('../app/lib/api')
const focus=require('../app/lib/audio-focus')
const {letters,courses,entries,question}=require('../app/phonics/catalog')
const progress=require('../app/phonics/progress')
const tap=dataset=>({currentTarget:{dataset}})
test('重读和非重读的卷舌元音分别使用对应录音',()=>{
  const clip=name=>fs.readFileSync(path.join(__dirname,'../app/phonics/audio/ph-'+name+'.mp3'))
  assert.notDeepEqual(clip('ar'),clip('er'))
  assert.notDeepEqual(clip('schwa'),clip('uh'))
})
function selectFilter(page,kind,index){
  page.toggleFilter(tap({kind}))
  page.pickFilter(tap({kind,index}))
}
let seed=0

function device(t){
  const prior={wx:global.wx,Page:global.Page,getApp:global.getApp,getCurrentPages:global.getCurrentPages}
  const apiBase='https://example.test/'+(++seed)
  const files=new Map(),stack=[],urls=[],sounds=[],removed=[]
  const recorder={
    onStart(fn){this.begin=fn},onStop(fn){this.end=fn},onError(fn){this.fail=fn},
    start(options){this.options=options;this.begin()},
    stop(){this.end({duration:1100,tempFilePath:'wxfile://take.mp3'})}
  }
  global.getApp=()=>({globalData:{}})
  global.getCurrentPages=()=>stack
  global.wx={
    getStorageSync:k=>files.get(k),setStorageSync:(k,v)=>files.set(k,v),
    getExtConfigSync:()=>({apiBase}),showToast(){},
    navigateTo:({url})=>urls.push(url),redirectTo:({url})=>urls.push(url),
    navigateBack:({delta})=>urls.push(delta),
    createInnerAudioContext:()=>({
      onEnded(fn){this.end=fn},onError(fn){this.fail=fn},
      play(){sounds.push(this)},stop(){},destroy(){this.closed=true}
    }),
    authorize:({success})=>success(),getRecorderManager:()=>recorder,
    getFileSystemManager:()=>({unlink:({filePath})=>removed.push(filePath)})
  }
  function open(name,q={}){
    const route='phonics/learn/'+name
    let page
    global.Page=config=>{page={...config,route,data:structuredClone(config.data),
      setData(patch,cb){Object.assign(this.data,patch);cb?.()}}}
    const file=require.resolve('../app/'+route)
    delete require.cache[file]
    stack.at(-1)?.onHide()
    require(file)
    stack.push(page)
    page.onLoad(q)
    page.onShow()
    return page
  }
  t.after(()=>{
    for(const page of stack)page.onUnload()
    Object.assign(global,prior)
  })
  return {open,stack,urls,sounds,files,removed,recorder}
}

test('自然拼读分包包含 9 页、可播放的 57 个音频和 15 个 OSS 例词插图',()=>{
  const group=require('../app/app.json').subPackages.find(g=>g.root==='phonics')
  assert.equal(new Set(group.pages).size,9)
  for(const name of group.pages){
    for(const ext of ['js','wxml','json','wxss'])assert.ok(fs.existsSync(path.join(__dirname,'../app/phonics',name+'.'+ext)))
  }
  assert.equal(letters.length,26)
  assert.equal(Object.keys(entries).length,15)
  const keys=new Set(letters.map(l=>'abc-'+l.lower))
  for(const item of Object.values(entries)){
    assert.match(item.picture,/^https:\/\/.+\.aliyuncs\.com\//)
    keys.add(item.word)
    assert.equal(item.parts.map(p=>p.letter).join(''),item.word)
    assert.equal(item.parts[1].sound,courses[item.v].sound)
    for(const part of item.parts)keys.add(part.sound)
  }
  assert.equal(keys.size,57)
  for(const key of keys){
    const data=fs.readFileSync(path.join(__dirname,'../app/phonics/audio/'+key+'.mp3'))
    assert.ok(data.length>400&&(data.subarray(0,3).toString()==='ID3'||data[0]===255),key)
  }
  for(const course of courses)for(let i=0;i<3;i++){
    const {target,choices}=question(course,i,'listen')
    assert.equal(new Set(choices.map(c=>c.v)).size,3)
    assert.ok(choices.some(c=>c.word===target.word))
  }
})

test('无需登录即可任选元音、学字母和切换例词，未播放完或退出时不误记进度',t=>{
  const {open,urls,sounds,files}=device(t)
  const home=open('home')
  home.selectVowel(tap({v:4}))
  assert.equal(home.data.course.letter,'u')
  home.go(tap({view:'lesson'}))
  home.go(tap({view:'lesson'}))
  assert.equal(urls.length,1)
  assert.match(urls[0],/lesson\?v=4/)
  const lesson=open('lesson',{v:'4'})
  lesson.example(tap({index:1}))
  const bus=sounds.at(-1)
  lesson.example(tap({index:2}))
  bus.end()
  assert.equal(lesson.progressRecord.words.size,0)
  sounds.at(-1).end()
  assert.deepEqual([...lesson.progressRecord.words],['cup'])
  lesson.example(tap({index:0}))
  const sun=sounds.at(-1)
  const alphabet=open('letters')
  sun.end()
  alphabet.letterName(tap({index:4}))
  assert.match(sounds.at(-1).src,/abc-e.mp3$/)
  alphabet.shortVowel()
  assert.match(urls.at(-1),/lesson\?v=1/)
  const log=open('log')
  assert.equal(log.data.seen,1)
  assert.equal(log.data.rows[4].count,1)
  assert.ok([...files.keys()].some(k=>k.endsWith('.guest')))
  log.go(tap({view:'home'}))
  assert.equal(urls.at(-1),3)
})

test('快速滑过拆音轨道仍按顺序播放三个音和完整单词，可取消或切换',async t=>{
  const {open,sounds}=device(t)
  const page=open('blend')
  page.rail={left:0,width:310}
  page.startSlide({touches:[{clientX:23}]})
  assert.equal(page.data.draggingNow,true)
  page.endSlide({changedTouches:[{clientX:299}]})
  assert.equal(page.data.draggingNow,false)
  for(const [i,key] of ['ph-k','ph-ae','ph-t','cat'].entries()){
    assert.equal(sounds[i].src,'/phonics/audio/'+key+'.mp3')
    sounds[i].end()
    if(i<3)await new Promise(resolve=>setTimeout(resolve,112))
  }
  assert.deepEqual([...page.progressRecord.words],['cat'])
  assert.equal(page.data.cursor,0)
  page.startSlide({touches:[{clientX:23}]})
  page.cancelSlide()
  assert.ok(sounds.at(-1).closed)
  page.nextWord()
  assert.equal(page.data.item.word,'bag')
  assert.equal(focus.busy(),false)
})

test('跟读换词后回到原拆音页，学下一个音复用原课程页，不叠加重复页面',t=>{
  const {open,stack,urls}=device(t)
  open('home')
  const lesson=open('lesson')
  const blend=open('blend')
  const speak=open('speak')
  speak.nextWord()
  speak.toBlend()
  assert.equal(urls.at(-1),1)
  stack.pop().onUnload()
  blend.onShow()
  assert.equal(blend.data.item.word,'bag')
  const end=open('finish',{v:0,result:'111'})
  end.nextCourse()
  assert.equal(urls.at(-1),2)
  stack.pop().onUnload()
  stack.pop().onUnload()
  lesson.onShow()
  assert.equal(lesson.data.course.letter,'e')
  assert.equal(lesson.data.item.word,'pen')
})

test('辨音必须答对才能前进，首答错误在小结标出，下一课自由进入',t=>{
  const {open,urls,sounds}=device(t)
  const page=open('listen',{v:1})
  page.onReady()
  assert.match(sounds.at(-1).src,/ph-eh.mp3$/)
  page.choose(tap({word:page.data.choices.find(c=>c.v!==1).word}))
  page.advance()
  assert.equal(page.data.round,0)
  assert.ok(page.data.wrong)
  for(let i=0;i<3;i++){
    page.choose(tap({word:page.data.target.word}))
    assert.equal(page.data.finished,true)
    page.advance()
  }
  assert.match(urls[0],/result=011/)
  const end=open('finish',{v:1,mode:'listen',result:'011'})
  assert.equal(end.data.correct,2)
  assert.deepEqual(end.data.review.filter(r=>r.missed).map(r=>r.word),['pen'])
  end.nextCourse()
  assert.match(urls.at(-1),/lesson\?v=2/)
})

test('听音拼词支持放回、清空、提示、重复字母、错题复练和重玩',t=>{
  const {open}=device(t)
  const page=open('spell',{v:3})
  const pick=letter=>page.fill(tap({id:page.data.pool.find(p=>p.letter===letter&&!p.used).id}))
  page.hint()
  assert.equal(page.data.usedHelp,true)
  pick('p')
  page.fill(tap({id:page.data.picks[0]}))
  assert.equal(page.data.picks.length,1)
  page.remove(tap({index:0}))
  assert.equal(page.data.picks.length,0)
  for(const letter of 'top')pick(letter)
  page.check()
  assert.ok(page.data.wrong)
  page.clear()
  for(const letter of 'pot')pick(letter)
  page.check()
  page.advance()
  assert.equal(page.data.target.word,'mom')
  for(const letter of 'mom')pick(letter)
  assert.equal(new Set(page.data.picks).size,3)
  page.check()
  page.advance()
  assert.deepEqual(page.results,['0','1'])
  page.restart()
  assert.equal(page.data.round,0)
  assert.equal(page.data.picks.length,0)
  assert.deepEqual(page.results,[])
})

test('跟读拒绝授权仍可听范读，回听只读临时文件，退出或换词清理录音',async t=>{
  const {open,sounds,removed,recorder}=device(t)
  const page=open('speak')
  const authorize=wx.authorize
  wx.authorize=({fail})=>fail()
  await page.record()
  assert.equal(page.data.denied,true)
  page.playWord(tap({}))
  assert.match(sounds.at(-1).src,/cat.mp3$/)
  wx.authorize=authorize
  await page.record()
  assert.equal(recorder.options.duration,8000)
  assert.ok(page.data.recording)
  page.nextWord()
  assert.equal(page.data.item.word,'cat')
  await page.record()
  assert.equal(page.data.canReplay,true)
  page.replay()
  assert.equal(sounds.at(-1).src,'wxfile://take.mp3')
  page.nextWord()
  assert.ok(sounds.at(-1).closed)
  assert.equal(page.data.canReplay,false)
  assert.equal(removed.length,1)
  await page.record()
  page.onHide()
  assert.equal(removed.length,2)
  assert.equal(focus.busy(),false)
})

test('登录可主动合并访客记录，断网保留本机记录，恢复后按账号补传并去重',async t=>{
  const {open,files}=device(t)
  const page=open('log')
  progress.mark(page,'cat')
  let learner=17,offline=true
  const writes=[]
  t.mock.method(api,'learner',()=>learner)
  t.mock.method(api,'get',async url=>{
    assert.equal(url,'/me/phonics')
    if(offline)throw Error('offline')
    return {learner_id:learner,words:learner===17?['pen']:[]}
  })
  t.mock.method(api,'put',async (url,body)=>{writes.push({url,...body});return body})
  await progress.attach(page)
  assert.equal(page.data.seen,0)
  assert.equal(page.data.merge,true)
  await page.onAuthSuccess()
  assert.equal(page.data.unsynced,true)
  assert.equal(page.data.seen,1)
  assert.ok([...files.entries()].some(([key,words])=>key.endsWith('.17')&&words.includes('cat')))
  offline=false
  await page.sync()
  assert.equal(page.data.unsynced,false)
  assert.equal(page.data.seen,2)
  assert.deepEqual(writes,[{url:'/me/phonics',learner_id:17,words:['cat','pen']}])
  learner=18
  await progress.attach(page)
  assert.equal(page.data.seen,0)
  assert.equal(page.data.merge,false)
  progress.mark(page,'sun')
  progress.mark(page,'sun')
  await page.progressRecord.syncing
  assert.deepEqual(writes[1],{url:'/me/phonics',learner_id:18,words:['sun']})
  assert.equal(writes.length,2)
  learner=null
  await progress.attach(page)
  assert.equal(page.data.seen,0)
})

test('确认账号前完成的练习在离页后仍保存，上传期间新增单词不会漏传',async t=>{
  const {open}=device(t)
  const page=open('lesson')
  let learner='pending',identify,confirm
  const sent=[]
  t.mock.method(api,'learner',()=>learner)
  t.mock.method(api,'get',url=>url==='/me'?new Promise(resolve=>{identify=resolve}):Promise.resolve({learner_id:learner,words:[]}))
  t.mock.method(api,'put',async (_,body)=>{
    sent.push(body.words)
    if(sent.length===1)await new Promise(resolve=>{confirm=resolve})
    return body
  })
  const pending=progress.attach(page)
  progress.mark(page,'pig')
  page.onHide()
  learner=42
  identify({learner_id:learner})
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(sent,[['pig']])
  const next=open('blend')
  progress.mark(next,'big')
  confirm()
  await pending
  assert.deepEqual(sent,[['pig'],['pig','big']])
  assert.equal(progress.snapshot(next.progressRecord).unsynced,false)
})

test('学习记录只在勾选授权后联网，登录合并仅提交账号和单词列表，退出后恢复访客',async t=>{
  const {open}=device(t)
  const calls=[]
  wx.login=({success})=>success({code:'fake'})
  wx.request=({url,method,data,header,success})=>{
    const resource=url.slice(api.base().length)
    calls.push({resource,method,data,header})
    const responses={
      '/sessions':{access_token:'test',expires_at:Math.floor(Date.now()/1000)+300},
      '/me':{learner_id:234},
      '/me/phonics':method==='GET'?{learner_id:234,words:['hat']}:data,
      '/me/session/revoke':{}
    }
    success({statusCode:200,data:responses[resource]})
  }
  const page=open('log')
  progress.mark(page,'cat')
  page.sync()
  assert.ok(page.data.authOpen)
  await page.confirmAuth()
  assert.equal(calls.length,0)
  page.changeAuthAgreement({detail:{value:['agree']}})
  await page.confirmAuth()
  assert.equal(page.data.authError,'')
  assert.equal(page.data.guest,false)
  assert.equal(page.data.seen,2)
  assert.equal(api.learner(),234)
  const write=calls.find(c=>c.method==='PUT')
  assert.equal(write.resource,'/me/phonics')
  assert.equal(write.header.Authorization,'Bearer test')
  assert.ok(write.header['Idempotency-Key'])
  assert.deepEqual(write.data,{learner_id:234,words:['cat','hat']})
  await api.signOut()
  page.onHide()
  page.onShow()
  assert.equal(page.data.seen,0)
  assert.equal(page.data.guest,true)
})

const turn=()=>new Promise(resolve=>setImmediate(resolve))
function material(id){
  const base={book:id,title:'英语 '+id,units:[{no:1,label:'Unit 1'},{no:2,label:'Unit 2'}],
    rules:{split:'分离式元音',blend:'辅音组合',short:'短元音',consonant:'基础辅音'},sounds:{},items:[]}
  function item(word,unit,patterns){
    const parts=patterns.map(([letter,positions,rule,...phones])=>{
      for(const k of phones)base.sounds[k]={ipa:k,tip:'跟读'}
      return {letter,positions,rule,phones}
    })
    const ipa=parts.map(p=>p.phones.join('')).join('')
    base.items.push({word,unit,parts,ipa,surface:word,zh:'教材词',id:word.padEnd(40,'a'),audio:'/deci/v1/course-preview/media/'+word})
  }
  item('cake',1,[['c',[0],'consonant','k'],['a_e',[1,3],'split','ei'],['k',[2],'consonant','k']])
  item('ship',1,[['sh',[0,1],'blend','sh'],['i',[2],'short','ih'],['p',[3],'consonant','p']])
  item('box',2,[['b',[0],'consonant','b'],['o',[1],'short','ah'],['x',[2],'consonant','k','s']])
  item('queen',2,[['qu',[0,1],'blend','k','w'],['ee',[2,3],'blend','ii'],['n',[4],'consonant','n']])
  return base
}

test('拼读首页区分首次学习与停留在第一词，播放和继续学习指向同一个教材词',async t=>{
  const {open,stack,urls,sounds}=device(t)
  t.mock.method(api,'coursePreview',async()=>material('home-design'))
  const home=open('home',{book:'home-design'})
  await turn()
  const back=()=>{stack.pop().onUnload();home.onShow()}
  assert.equal(home.data.hasCursor,false)
  assert.equal(home.data.seen,0)
  assert.equal(home.data.item.surface,'cake')
  open('lesson',{i:0})
  back()
  assert.equal(home.data.hasCursor,true)
  assert.equal(home.data.seen,0)
  open('lesson',{i:3})
  back()
  assert.equal(home.data.item.surface,'queen')
  home.playWord(tap({word:home.data.item.word}))
  assert.match(sounds.at(-1).src,/media\/queen$/)
  assert.equal(home.data.playing,'queen')
  sounds.at(-1).end()
  assert.equal(home.data.seen,1)
  assert.equal(home.data.item.surface,'queen')
  home.go(tap({view:'lesson'}))
  assert.match(urls.at(-1),/lesson\?i=3$/)
})

test('专项练习显示实际已答题数，切换范围独立恢复，回到基础发音清掉教材提示',async t=>{
  const {open,stack}=device(t)
  t.mock.method(api,'coursePreview',async()=>material('training-home'))
  const home=open('home',{book:'training-home'})
  await turn()
  assert.deepEqual(home.data.menu.map(m=>m.view),['letters','blend','listen','spell'])
  assert.ok(home.data.menu.every(m=>m.subtitle&&m.cover.startsWith('https://')))
  const listen=open('listen')
  listen.choose(tap({word:'cake'}))
  stack.pop().onUnload()
  home.onShow()
  assert.deepEqual(home.data.paused,{listen:'已答 1 题'})
  selectFilter(home,'unit',2)
  assert.equal(home.data.item.surface,'box')
  assert.deepEqual(home.data.paused,{})
  selectFilter(home,'unit',0)
  assert.equal(home.data.paused.listen,'已答 1 题')
  home.basic()
  assert.equal(home.data.fromBook,false)
  assert.deepEqual(home.data.paused,{})
})

test('按首页教材选单元和规则，字母例词、合读和辨词共享同一范围',async t=>{
  const {open,sounds}=device(t)
  const mock=t.mock.method(api,'coursePreview',async()=>material('book-a'))
  const home=open('home',{book:'book-a'})
  await turn()
  assert.equal(mock.mock.calls[0].arguments[1],'/phonics?book=book-a')
  assert.equal(home.data.available,4)
  selectFilter(home,'unit','1')
  assert.deepEqual(home.data.course.words,['cake','ship'])
  const lettersPage=open('letters')
  assert.deepEqual(lettersPage.data.names,['cake'])
  lettersPage.letterName(tap({index:18}))
  assert.deepEqual(lettersPage.data.names,['ship'])
  const page=open('blend')
  assert.equal(page.data.item.parts[1].letter,'a_e')
  page.part(tap({index:1}))
  assert.match(sounds.at(-1).src,/ph-ei.mp3$/)
  page.playWord(tap({}))
  assert.match(sounds.at(-1).src,/media\/cake$/)
  sounds.at(-1).end()
  const listen=open('listen')
  assert.deepEqual(listen.data.choices.map(x=>x.word).sort(),['cake','ship'])
  assert.equal(listen.data.wordCount,2)
  listen.choose(tap({word:'cake'}))
  listen.advance()
  assert.equal(listen.data.target.word,'ship')
  const log=open('log')
  assert.equal(log.data.seen,1)
  assert.equal(log.data.total,2)
})

test('单元和发音规则联动统计，禁选空范围，切换菜单或点返回不改变学习位置',async t=>{
  const {open,urls}=device(t)
  const source=material('filters')
  source.items.push({...source.items[0]})
  const preview=t.mock.method(api,'coursePreview',async()=>source)
  const home=open('home',{book:'filters'})
  await turn()
  const initial=home.scope
  home.toggleFilter(tap({kind:'unit'}))
  assert.equal(home.data.filter.all.count,4)
  assert.ok(home.data.filter.all.selected)
  assert.deepEqual(home.data.filter.items.map(item=>item.count),[2,2])
  home.toggleFilter(tap({kind:'rule'}))
  assert.equal(home.data.filter.kind,'rule')
  assert.deepEqual(home.data.filter.items.map(item=>item.count),[1,2,2,4])
  home.pickFilter(tap({kind:'unit',index:2}))
  assert.equal(home.data.filter.kind,'rule')
  home.studentBack()
  assert.equal(home.data.filter,null)
  assert.equal(home.scope,initial)
  assert.equal(urls.length,0)
  selectFilter(home,'unit',2)
  home.toggleFilter(tap({kind:'rule'}))
  assert.equal(home.data.filter.all.count,2)
  assert.equal(home.data.filter.items[0].count,0)
  home.pickFilter(tap({kind:'rule',index:1}))
  assert.equal(home.data.ruleIndex,0)
  assert.ok(home.data.filter)
  home.pickFilter(tap({kind:'rule',index:2}))
  assert.equal(home.data.filter,null)
  assert.equal(home.data.available,1)
  assert.equal(home.data.item.word,'queen')
  home.toggleFilter(tap({kind:'unit'}))
  assert.equal(home.data.filter.all.count,2)
  assert.equal(home.data.filter.anchor,'ph-unit-2')
  assert.ok(home.data.filter.items[1].selected)
  home.toggleFilter(tap({kind:'unit'}))
  assert.equal(home.data.filter,null)
  selectFilter(home,'unit',0)
  assert.equal(home.data.ruleIndex,2)
  assert.equal(home.data.available,2)
  selectFilter(home,'rule',0)
  assert.equal(home.data.available,4)
  assert.equal(preview.mock.calls.length,1)
})

test('下拉菜单跟随当前屏幕位置，关闭后忽略迟到的布局回调',async t=>{
  const {open}=device(t)
  t.mock.method(api,'coursePreview',async()=>material('menu'))
  const home=open('home',{book:'menu'})
  await turn()
  const pending=[]
  wx.createSelectorQuery=()=>({
    select(selector){assert.equal(selector,'.ph-filter');return this},
    boundingClientRect(cb){pending.push(cb);return this},exec(){}
  })
  home.toggleFilter(tap({kind:'unit'}))
  home.toggleFilter(tap({kind:'rule'}))
  pending[1]({top:187.6})
  pending[0]({top:220})
  assert.equal(home.data.filter.kind,'rule')
  assert.match(home.data.filterStyle,/--ph-anchor:188px/)
  home.onResize({size:{windowWidth:320,windowHeight:568}})
  assert.equal(home.data.filter,null)
  home.toggleFilter(tap({kind:'rule'}))
  home.onHide()
  home.onShow()
  pending[2]({top:250})
  assert.equal(home.data.filter,null)
})

test('切换教材按册保留进度，窄范围单词也能独立训练、结算，空范围不回填样例',async t=>{
  const {open,urls}=device(t)
  const books=require('../app/lib/course-books')
  let chosen={id:'a'}
  t.mock.method(books,'guestSelection',()=>chosen)
  t.mock.method(api,'coursePreview',async()=>material(chosen.id))
  const home=open('home')
  await turn()
  progress.mark(home,'ship')
  assert.equal(home.data.seen,1)
  chosen={id:'b'}
  // A previously valid selection can be empty after the textbook changes.
  const textbook=require('../app/phonics/textbook')
  require('../app/phonics/study').remember(textbook.select(textbook.makeBook(material('b'),'b'),2,1))
  home.refreshBook=true
  home.onShow()
  await turn()
  assert.equal(home.data.bookTitle,'英语 b')
  assert.equal(home.data.seen,0)
  assert.ok(home.data.noWords)
  home.go(tap({view:'blend'}))
  assert.equal(urls.length,0)
  selectFilter(home,'unit',1)
  assert.equal(home.data.available,1)
  const listen=open('listen')
  assert.ok(listen.data.initial)
  listen.choose(tap({word:'c'}))
  listen.advance()
  assert.match(urls.at(-1),/finish\?mode=listen$/)
  const finish=open('finish',{mode:'listen'})
  assert.equal(finish.data.correct,1)
  assert.equal(finish.data.wordCount,1)
})

test('教材拼词按拼写顺序处理分离元音和连续字母组合，x 合读时依次播两个音',async t=>{
  const {open,sounds,stack}=device(t)
  t.mock.method(api,'coursePreview',async()=>material('sample'))
  const home=open('home',{book:'sample'})
  await turn()
  selectFilter(home,'unit',1)
  const spell=open('spell')
  assert.deepEqual(spell.data.pieces,['c','a','k','e'])
  for(const letter of spell.data.pieces)spell.fill(tap({id:spell.data.pool.find(x=>x.letter===letter).id}))
  spell.check()
  assert.ok(spell.data.finished)
  spell.advance()
  assert.deepEqual(spell.data.pieces,['sh','i','p'])
  stack.pop().onUnload()
  home.onShow()
  selectFilter(home,'unit',2)
  const blend=open('blend')
  blend.part(tap({index:2}))
  assert.equal(sounds.at(-1).src,'/phonics/audio/ph-k.mp3')
  assert.equal(blend.track.queue[0].key,'ph-s')
})

test('本机联调只在开发版模拟器生效，真机、体验版和正式版使用公网地址',t=>{
  device(t)
  wx.getExtConfigSync=()=>({})
  for(const envVersion of ['develop','trial','release']){
    wx.getAccountInfoSync=()=>({miniProgram:{envVersion}})
    for(const platform of ['devtools','ios','android']){
      wx.getDeviceInfo=()=>({platform})
      const local=envVersion==='develop'&&platform==='devtools'
      assert.equal(api.base(),local?'http://127.0.0.1:9004/deci/v1':'https://wenhao.ciyouji.cn/deci/v1')
    }
  }
})

test('开发者工具和真机默认走同一 HTTPS 服务，拼读数据与音频同源，404 不跨环境回退',async t=>{
  device(t)
  const root='https://wenhao.ciyouji.cn/deci/v1'
  wx.getExtConfigSync=()=>({})
  const urls=[]
  wx.request=options=>{
    urls.push(options.url)
    options.success({statusCode:200,data:material('demo')})
  }
  for(const platform of ['devtools','ios','android']){
    wx.getDeviceInfo=()=>({platform})
    assert.equal(api.base(),root)
    const data=await api.coursePreview('GET','/phonics?book=demo')
    assert.equal(urls.at(-1),root+'/course-preview/phonics?book=demo')
    assert.equal(api.resource(data.items[0].audio),root+'/course-preview/media/cake')
  }
  wx.getDeviceInfo=()=>({platform:'devtools'})
  wx.request=options=>{
    urls.push(options.url)
    options.success({statusCode:404,data:{}})
  }
  for(const apiBase of [undefined,'https://test.invalid/deci/v1/']){
    wx.getExtConfigSync=()=>({apiBase})
    const before=urls.length
    await assert.rejects(api.coursePreview('GET','/phonics?book=demo'),{status:404})
    assert.deepEqual(urls.slice(before),[(apiBase?'https://test.invalid/deci/v1':root)+'/course-preview/phonics?book=demo'])
  }
})

test('教材词序连续，选词可直达第四词，跨页前后移动并按单元、规则、账号恢复',async t=>{
  const {open,urls,stack}=device(t)
  t.mock.method(api,'coursePreview',async()=>material('continuous'))
  const home=open('home',{book:'continuous'})
  await turn()
  assert.deepEqual(home.data.course.words,['cake','ship','box','queen'])
  assert.equal(home.data.wordCount,4)
  home.jump({detail:{value:'3'}})
  assert.match(urls.at(-1),/lesson\?i=3$/)
  const lesson=open('lesson',{i:'3'})
  assert.equal(lesson.data.item.word,'queen')
  lesson.previousWord()
  assert.equal(lesson.data.item.word,'box')
  const blend=open('blend')
  assert.equal(blend.data.item.word,'box')
  blend.nextWord()
  assert.equal(blend.data.item.word,'queen')
  stack.pop().onUnload()
  lesson.onShow()
  assert.equal(lesson.data.item.word,'queen')
  const home2=open('home',{book:'continuous'})
  await turn()
  assert.equal(home2.data.item.word,'queen')
  selectFilter(home2,'rule',2)
  assert.deepEqual(home2.data.course.words,['ship','queen'])
  selectFilter(home2,'unit',2)
  assert.deepEqual(home2.data.course.words,['queen'])
  const home3=open('home',{book:'continuous'})
  await turn()
  assert.equal(home3.data.ruleIndex,2)
  assert.equal(home3.data.unitIndex,2)
  selectFilter(home3,'unit',0)
  selectFilter(home3,'rule',0)
  assert.equal(home3.data.item.word,'queen')
  const log=open('log')
  assert.deepEqual(log.data.rows.map(r=>r.label),home3.data.course.words)
  log.go(tap({view:'lesson',i:2}))
  assert.match(urls.at(-1),/lesson\?i=2$/)
  t.mock.method(api,'learner',()=>222)
  t.mock.method(api,'get',async()=>({learner_id:222,words:[]}))
  const home4=open('home',{book:'continuous'})
  await turn()
  assert.equal(home4.data.item.word,'cake')
})

test('冷启动自动读取教材时，并行加载词库，确认账号后恢复筛选和单词位置',async t=>{
  const {open}=device(t)
  const books=require('../app/lib/course-books')
  t.mock.method(books,'current',async()=>({id:'autobook'}))
  const preview=t.mock.method(api,'coursePreview',async()=>material('autobook'))
  let learner=123,resolveAccount
  t.mock.method(api,'learner',()=>learner)
  t.mock.method(api,'get',async path=>{
    if(path==='/me')await new Promise(resolve=>{resolveAccount=resolve})
    return {learner_id:learner,words:[]}
  })
  const first=open('home')
  await turn()
  selectFilter(first,'unit',2)
  open('lesson',{i:1})
  learner='pending'
  const home=open('home')
  await turn()
  assert.equal(preview.mock.calls.length,2)
  assert.equal(home.data.waitingBook,true)
  learner=123
  resolveAccount()
  await turn()
  assert.equal(home.data.unitIndex,2)
  assert.equal(home.data.item.word,'queen')
})

test('听音辨词不在第三题结算，提前查看小结和退出后保留错题及首答统计',async t=>{
  const {open,urls}=device(t)
  t.mock.method(api,'coursePreview',async()=>material('review'))
  open('home',{book:'review'})
  await turn()
  const listen=open('listen')
  listen.choose(tap({word:listen.data.choices.find(x=>x.word!=='cake').word}))
  const resumed=open('listen')
  assert.equal(resumed.data.missed,true)
  resumed.choose(tap({word:'cake'}))
  resumed.advance()
  resumed.choose(tap({word:'ship'}))
  resumed.endPractice()
  assert.match(urls.at(-1),/finish\?mode=listen$/)
  const early=open('finish',{mode:'listen'})
  assert.equal(early.data.partial,true)
  assert.equal(early.data.answered,2)
  assert.equal(early.data.correct,1)
  assert.equal(early.data.review[0].missed,true)
  early.nextCourse()
  assert.match(urls.at(-1),/learn\/listen$/)
  const current=open('listen')
  assert.equal(current.data.round,2)
  assert.equal(current.data.target.word,'box')
  current.choose(tap({word:'box'}))
  const prior=urls.length
  current.advance()
  assert.equal(urls.length,prior)
  assert.equal(current.data.target.word,'queen')
  current.choose(tap({word:'queen'}))
  current.advance()
  const end=open('finish',{mode:'listen'})
  assert.equal(end.data.correct,3)
  assert.equal(end.data.partial,false)
  assert.equal(end.data.review.length,4)
  assert.equal(open('listen').data.round,0)
})

test('听音拼词连续跨过第三词，长范围小结无需把逐词结果拼入页面地址',async t=>{
  const {open,urls}=device(t)
  const book=material('many')
  const row=book.items[0]
  for(let i=0;i<115;i++){
    const word='cake'+String.fromCharCode(97+Math.floor(i/26),97+i%26)
    book.items.push({...row,id:word,word,surface:word})
  }
  t.mock.method(api,'coursePreview',async()=>book)
  const home=open('home',{book:'many'})
  await turn()
  let page=open('spell')
  for(let i=0;i<home.data.available;i++){
    if(i===4){
      page=open('spell')
      assert.equal(page.data.round,4)
    }
    assert.equal(page.data.target.word,book.items[i].word)
    for(const letter of page.data.pieces){
      const {id}=page.data.pool.find(x=>!x.used&&x.letter===letter)
      page.fill(tap({id}))
    }
    page.check()
    assert.equal(page.data.finished,true)
    page.advance()
    assert.equal(urls.length,i===book.items.length-1?1:0)
  }
  assert.equal(urls[0],'/phonics/learn/finish?mode=spell')
  const end=open('finish',{mode:'spell'})
  assert.equal(end.data.correct,119)
  assert.equal(end.data.review.length,119)
  assert.equal(end.data.partial,false)
})
