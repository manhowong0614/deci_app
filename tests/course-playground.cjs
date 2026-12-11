const assert=require('node:assert/strict')
const test=require('node:test')
const {setTimeout:delay}=require('node:timers/promises')
process.env.DECI_TEST_BASE||='http://127.0.0.1:9004/deci/v1'
const {api,tap}=require('./mini-pages.cjs')
let definition,allows=false,serial=0,breakAudio=false
global.Page=config=>{definition=config}
require('../app/gameplay/course-playground/course-playground')

const request=wx.request,calls=[],removed=[]
wx.request=o=>{calls.push(o);return request(o)}
wx.requirePrivacyAuthorize=({success,fail})=>allows?success():fail()
wx.authorize=({scope,success})=>{assert.equal(scope,'scope.record');success()}
wx.openSetting=()=>{}
wx.getFileSystemManager=()=>({unlink({filePath}){removed.push(filePath)}})
wx.getRecorderManager=()=>({
  onStart(cb){this.started=cb},onStop(cb){this.finished=cb},onError(cb){this.failed=cb},
  start(){this.started()},stop(){this.finished({tempFilePath:`temp://report-${++serial}.mp3`,duration:1200})},
})
async function wave(url){
  const res=await fetch(url,{headers:{Range:'bytes=0-34'}})
  assert.equal(res.status,206,`${res.status} ${url}`)
  assert.match(res.headers.get('content-type'),/^audio\//)
  const data=Buffer.from(await res.arrayBuffer());assert.equal(data.subarray(0,4).toString(),'RIFF')
  return res.headers.get('etag')
}
wx.createInnerAudioContext=()=>({
  onEnded(cb){this.end=cb},onError(cb){this.fail=cb},destroy(){this.closed=true},
  async play(){
    if(breakAudio){breakAudio=false;this.fail();return}
    try{if(!this.src.startsWith('temp://'))await wave(this.src)}
    catch(e){this.fail();this.failure=e;return}
    if(!this.closed)this.end()
  },
})
async function until(f){
  for(let i=0;i<300;i++){if(f())return;await delay(20)}
  throw Error('没有进入预期游戏状态')
}
async function page(game){
 const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch)}}
 await p.onLoad({game})
 assert.equal(p.data.error,'');assert.equal(p.data.run.game,game)
 return p
}
function put(p,value){return p.type({detail:{value}})}
async function hear(p,i){
  p.hearStation(tap({i}));await until(()=>p.data.run.item.played.includes(i)&&!p.data.busy)
}

test('声音侦察队播放真实音频，完整听过三台，找异项，退出续玩并完成',async()=>{
 let p=await page('sound-scout')
 try{
  const id=p.data.run.id
  assert.equal(p.data.run.total,4)
  breakAudio=true;p.hearStation(tap({i:0}));assert.match(p.data.notice,/声音没有播完/)
  assert.deepEqual(p.data.run.item.played,[])
  await hear(p,0)
  p.onUnload();p=await page('sound-scout');assert.equal(p.data.run.id,id);assert.deepEqual(p.data.run.item.played,[0])
  while(!p.data.run.complete){
   const step=p.data.run.done
   const ids=await Promise.all(p.data.run.item.clips.map(url=>wave(api.resource(url))))
   const odd=ids.findIndex(x=>ids.filter(y=>x===y).length===1);assert(odd>=0)
   for(const i of [0,2,1])if(!p.data.run.item.played.includes(i))await hear(p,i)
   await p.vote(tap({i:(odd+1)%3}));assert.equal(p.data.run.done,step)
   assert.match(p.data.notice,/再听听/)
   await p.vote(tap({i:odd}));assert.equal(p.data.run.done,step+1)
   assert.equal(p.data.win.station,['A','B','C'][odd]);p.next()
  }
  assert.equal(p.data.run.review.length,4)
 }finally{p.onUnload()}
})

test('单词密码门整词输入，首字母提示恢复，错拼不跳题，回执重试及开门动画状态',async()=>{
 let p=await page('word-vault')
 const words={'什么':'what','你的；你们的':'your','名字':'name','令人愉快的，令人高兴的':'nice','见到，看到':'meet'}
 try{
  const id=p.data.run.id
  assert.equal(p.data.run.total,5)
  assert.equal(put(p,'3你x!'), 'x')
  await p.unlock();assert.equal(p.data.run.done,0)
  await p.reveal();assert(p.data.run.item.initial)
  p.onUnload();p=await page('word-vault');assert.equal(p.data.run.id,id);assert(p.data.run.item.initial)
  put(p,'xxxx');await p.unlock();assert.equal(p.data.run.done,0);assert.match(p.data.notice,/没打开门/)
  const original=api.coursePreview
  let replayKey
  api.coursePreview=async(method,path,body)=>{
   const answer=await original(method,path,body)
   if(body?.action==='unlock'){
    if(replayKey)assert.equal(body.request_key,replayKey)
    else{replayKey=body.request_key;throw Error('test: saved response lost')}
   }
   return answer
  }
  try{
   put(p,words[p.data.run.item.clue]);await p.unlock();assert(p.data.pending)
   await p.send();assert.equal(p.data.run.done,1);assert(p.data.win.line);p.next()
  }finally{api.coursePreview=original}
  while(!p.data.run.complete){
   const word=words[p.data.run.item.clue];assert(word,p.data.run.item.clue)
   put(p,word);await p.unlock();assert.equal(p.data.win.line,word);p.next()
  }
  assert.equal(p.data.run.review.length,5)
  await p.restart();assert.equal(p.data.run.done,0);assert.notEqual(p.data.run.id,id)
 }finally{p.onUnload()}
})

test('看图播报先录后听，权限拒绝、后台销毁声档、依序回听，不上传录音不评分',async()=>{
 let p=await page('picture-reporter')
 try{
  const id=p.data.run.id
  assert.equal(p.data.run.total,3)
  assert(!p.data.run.item.line)
  await p.record();assert(p.data.micHelp)
  allows=true
  await p.record();assert(p.data.recording)
  p.onHide();assert(removed.includes('temp://report-1.mp3'));p.onUnload()
  p=await page('picture-reporter');assert.equal(p.data.run.id,id)
  await p.record();await p.record();await until(()=>p.data.run.item.audio_url&&!p.data.busy)
  assert.equal(p.data.run.done,0)
  p.onUnload();assert(removed.includes('temp://report-2.mp3'))
  p=await page('picture-reporter');assert.equal(p.data.run.id,id);assert.equal(p.data.hasClip,false)
  while(!p.data.run.complete){
   const previous=p.data.run.done
   await p.record();await p.record();await until(()=>p.data.hasClip&&p.data.run.item.audio_url&&!p.data.busy)
   assert(!p.data.modelReady)
   p.hearOwn();await p.seal();assert.equal(p.data.run.done,previous)
   p.hearModel();await until(()=>p.data.modelReady&&!p.data.busy)
   p.hearOwn();await until(()=>p.data.compared&&!p.data.busy)
   await p.seal();assert.equal(p.data.run.done,previous+1);assert(p.data.win.line);p.next()
  }
  assert.equal(p.data.run.correct,null);assert.equal(p.data.run.review.length,3)
  for(const req of calls.filter(o=>['draft','heard','compare','seal'].includes(o.data?.action)&&o.data?.value?.clip_id)){
   assert.deepEqual(Object.keys(req.data.value).sort(),['clip_id','duration_ms'])
   assert(!JSON.stringify(req.data).includes('temp://'))
  }
  for(let n=1;n<=serial;n++)assert(removed.includes(`temp://report-${n}.mp3`))
 }finally{allows=false;p.onUnload()}
})

test('词组聚光灯标出整句中首尾词并校验范围，允许重选且结算保留原句',async()=>{
 const p=await page('phrase-spotlight')
 const spans={'坐下':[0,1],'一只大猫':[1,3],'照顾':[1,3],'弹钢琴':[2,4],'扫地':[2,4],
  '把红色和黄色混合':[1,4],'一道彩虹':[2,3],'许多首歌':[5,6]}
 const pick=i=>p.markWord(tap({i}))
 try{
  pick(0);pick(2);await p.spot();assert.equal(p.data.run.done,0);assert.match(p.data.notice,/没对准/)
  while(!p.data.run.complete){
   const item=p.data.run.item,range=spans[item.clue];assert(range,item.clue)
   pick(range[1]);pick(range[0]);await p.spot()
   assert(p.data.win,`${item.clue}: ${item.tokens.map(x=>x.label).join(' ')}`)
   assert.equal(p.data.win.words.filter(w=>w.lit).length,range[1]-range[0]+1);p.next()
  }
  assert.equal(p.data.run.review.length,p.data.run.total)
 }finally{p.onUnload()}
})

test('句子画板先调两个属性，数量即时渲染，画错保留选择，作品入册后可回看',async()=>{
 let p=await page('sentence-canvas')
 const solutions=[['class','6'],['ball','12'],['panda','15'],['cat','big'],['rabbit','old']]
 const pick=(group,id)=>p.setPaint(tap({group,id}))
 try{
  const id=p.data.run.id
  assert.equal(p.data.run.total,5)
  pick(0,'class');await p.paint();assert.equal(p.data.run.done,0)
  pick(1,'4');assert.equal(p.data.stamps.length,4);await p.paint();assert.equal(p.data.run.done,0);assert.equal(p.data.picks[1],'4')
  for(const [subject,detail] of solutions){
   pick(0,subject);pick(1,detail)
   const n=/^\d+$/.test(detail)?Number(detail):1
   assert.equal(p.data.stamps.length,n)
   await p.paint();assert.equal(p.data.win.stamps.length,n);p.next()
  }
  p.onUnload();p=await page('sentence-canvas')
  assert.equal(p.data.run.id,id);assert(p.data.run.complete)
  assert.deepEqual(p.data.run.review.map(r=>r.art),solutions)
 }finally{p.onUnload()}
})
