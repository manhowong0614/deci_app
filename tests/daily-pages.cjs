const assert=require('node:assert/strict')
const {api,open,tap,dialogs}=require('./mini-pages.cjs')
const pages=[],downloads=new Map()
let failDownload=false
wx.downloadFile=async options=>{
  if(failDownload){options.fail();return}
  const response=await fetch(options.url),bytes=await response.arrayBuffer()
  assert(bytes.byteLength>100,'audio resource was empty')
  const path='/tmp/audio-'+downloads.size+'.wav';downloads.set(path,bytes)
  options.success({statusCode:response.status,tempFilePath:path})
}
wx.createInnerAudioContext=()=>({onCanplay(fn){this.ready=fn},onEnded(fn){this.end=fn},onError(fn){this.error=fn},destroy(){},
  set src(value){this.value=value;queueMicrotask(()=>this.ready?.())},play(){queueMicrotask(()=>this.end?.())}})
async function page(url='/pages/daily/daily'){const p=await open(url);pages.push(p);return p}
async function main(){
  await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN)
  let p=await page()
  assert.equal(p.data.home.enrolled,false)
  p.selectGrade({detail:{value:5}})
  const modal=wx.showModal;let enrollmentText
  wx.showModal=options=>{if(options.title.includes('报名'))enrollmentText=options.content;return modal(options)}
  await p.enroll();assert(enrollmentText.includes('500'));assert(enrollmentText.includes('12'))
  assert.equal(p.data.home.balance,360);assert.equal(p.data.home.grade,6)
  p.openRules();await p.acceptRules()
  assert.equal((await api.get('/daily')).round_id,null,'reading the rules is not an entry')
  failDownload=true;p.requestStart();await p.acceptRules()
  assert.equal((await api.get('/daily')).round_id,null)
  assert(dialogs.pop().includes('音频下载失败'))
  failDownload=false;p.requestStart();await p.acceptRules()
  assert.equal(p.data.round.state,'active');assert.equal(downloads.size,3)
  const rid=p.data.round.id
  // Server commits twice (second is idempotent), but both HTTP responses are
  // lost. The visible retry must preserve the original payload AND key.
  const request=wx.request;let attempts=0,first
  wx.request=opts=>{
    if(!opts.url.endsWith('/answers'))return request(opts)
    if(!first)first={body:structuredClone(opts.data),key:opts.header['Idempotency-Key']}
    assert.deepEqual(opts.data,first.body);assert.equal(opts.header['Idempotency-Key'],first.key)
    attempts++
    return request({...opts,success:res=>attempts<=2?opts.fail():opts.success(res)})
  }
  await p.choose(tap({id:'a'}));assert.equal(p.data.pending,true);assert(p.pendingWrite)
  assert(dialogs.pop().includes('无法连接'))
  await p.retry();wx.request=request
  assert.equal(p.data.round.answered,1);assert.equal(p.data.round.next_pending,true)
  await p.next();assert.equal(p.data.question.id,'q2')
  p.onHide();p=await page('/pages/daily/daily?id='+rid)
  assert.equal(p.data.round.answered,1)
  for(let guard=0;p.data.round.state==='active';guard++){
    assert(guard<20)
    if(p.data.round.next_pending){await p.next();continue}
    const q=p.data.question
    if(q.kind==='spelling'){
      const answer={q8:'gas',q9:'need',q10:'map'}[q.id],used=new Set()
      for(const letter of answer){
        const key=q.keys.find(k=>k.letter===letter&&!used.has(k.id));used.add(key.id)
        await p.key(tap({id:key.id}))
        if(p.data.question?.id===q.id&&p.data.letters.length===1){await p.key(tap({id:key.id}));assert.equal(p.data.letters.length,1)}
      }
    }else{
      if(q.kind==='listening'){await p.listen();assert.equal(p.data.question.played,true)}
      await p.choose(tap({id:'a'}))
    }
  }
  assert.equal(p.data.round.state,'completed');assert.equal(p.data.round.result.correct,10)
  assert.equal(p.data.round.result.balance,413);assert.equal(p.data.review.length,10)
  assert.equal(p.data.round.ranking.stars,null)
  await p.filterReview();assert.equal(p.data.review.length,0)
  await p.share();assert(!p.data.shareText.includes('/10'));assert(!p.data.shareText.includes(' 秒'))
  p.toggleShare({currentTarget:{dataset:{field:'shareScore'}},detail:{value:true}})
  await p.share();assert(p.data.shareText.includes('10/10'));assert(!p.data.shareText.includes(' 秒'))
  assert.equal(p.onShareAppMessage().path,'/pages/daily/daily')
  await p.tab(tap({panel:'boards'}));assert.equal(p.data.board.me.rank,1)
  const direct=await page('/pages/daily/daily?view=board&day='+p.data.home.day+'&grade=6')
  assert.equal(direct.data.panel,'boards')
  assert.equal(direct.data.board.me.rank,1)
  p.scope(tap({id:'month'}));await p.loadBoard();assert.equal(p.data.board.scope,'month')
  p.scope(tap({id:'final'}));await p.loadBoard();assert.equal(p.data.boardCalendar.length,7)
  p.boardDay({detail:{value:'2026-11-25'}});p.scope(tap({id:'final_day'}));await p.loadBoard();assert.equal(p.data.board.scope,'final_day')
  await p.tab(tap({panel:'history'}));assert.equal(p.data.history.length,1)
  await p.loadRound(tap({id:rid}));assert.equal(p.data.review.length,10)
  await p.tab(tap({panel:'home'}));assert.equal(p.data.recent.at(-1).status,'perfect')
  p.selectUpgrade({detail:{value:0}});await p.upgrade()
  assert.equal(p.data.home.grade,6);assert.equal(p.data.home.grade_change.grade,7)
  p.onHide()
  await api.useDevelopmentToken(process.env.DECI_TEST_TOKEN_TWO)
  const other=await page();other.selectGrade({detail:{value:5}});await other.enroll();await other.start()
  await other.choose(tap({id:'a'}));await other.abandon()
  assert.equal(other.data.round.state,'abandoned');assert.equal(other.data.round.result,null)
  assert.equal(other.data.review.length,1);assert.equal(other.data.review[0].solution,undefined)
  assert.deepEqual(dialogs,[])
  console.log('PASS daily enrollment, preload failure, retry, 10 questions, recovery, reports, boards, privacy, upgrade and abandon')
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{for(const p of pages)p.onUnload()})
