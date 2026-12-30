// The v2 ledger is independent of game rewards and of legacy /spaced-review rounds.
const pad=x=>String(x).padStart(2,'0')
function day(offset=0,base=new Date()){
  const d=new Date(base)
  d.setDate(d.getDate()+offset)
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
}
const dateOf=d=>new Date(d+'T12:00:00')
const shift=(d,i)=>day(i,dateOf(d))
function week(d=day()){
  const start=(dateOf(d).getDay()+6)%7
  return Array.from({length:7},(_,i)=>shift(d,i-start))
}
function empty(){
  return {goal:5,limit:15,preset:1,theme:'system',auto:true,example:true,recall:true,inlinePractice:false,speed:1,
    book:null,unit:0,paused:{},words:{},days:{},session:null,exam:null}
}
function record(s,d=day()){
  return s.days[d]||(s.days[d]={learn:[],review:[],seconds:0,skills:{}})
}
function canonical(w){
  if(w.planKey)return w.planKey
  // Keep distinct senses apart even when the headword and spelling are identical.
  return JSON.stringify([w.en.trim().toLowerCase(),(w.pos||'').trim(),w.zh.trim()])
}
function remember(s,w){
  const id=canonical(w)
  if(!s.words[id]){
    const {en,zh,pos,source,sense,book,unit,ipa,audio,locale}=w
    s.words[id]={en,zh,pos,planKey:w.planKey,source,sense,book,unit,ipa,audio,locale,skills:{},errors:{},streak:0,miss:0,reviews:0}
  }
  return s.words[id]
}
function schedule(s,pool,d=day()){
  const log=s.days[d]||{learn:[],review:[],seconds:0}
  const today=day(),now=Date.now()/1000
  const due=Object.values(s.words).filter(w=>w.next&&w.next<=d&&!s.paused[w.book]&&
    (d!==today||!w.nextAt||w.nextAt<=now))
    .sort((a,b)=>a.next.localeCompare(b.next)||b.miss-a.miss)
  const unread=pool.filter(w=>!s.words[canonical(w)]?.learned)
  const fresh=unread.slice(0,Math.max(0,s.goal-log.learn.length))
  const review=due.slice(0,Math.max(0,s.limit-log.review.length))
  const done=log.learn.length+log.review.length
  return {log,due,review,fresh,unread,done,total:done+fresh.length+review.length}
}
function skill(s,w,type,correct,answer='',d=day(),retry=false){
  const r=remember(s,w)
  for(const target of retry?[r]:[r,record(s,d)]){
    const counts=target.skills[type]||(target.skills[type]=[0,0])
    counts[1]++
    if(correct)counts[0]++
  }
  if(correct)delete r.errors[type]
  else r.errors[type]={answer,date:d}
}
function begin(mode,items,preset){
  return {mode,items:items.slice(0,5),preset,index:0,phase:mode==='review'?10:5,results:[],seconds:0}
}
// A reading bookmark is one word. Old installations may have a half-finished
// exercise group: keep actual answers and return to the word on the home screen.
function startReading(s,mode,word,d=day()){
  const old=s.session
  if(old&&!old.reading){
    const results=old.results.slice()
    if(old.attempt&&!results.some(x=>x.index===old.index)){
      results.push({index:old.index,attempt:old.attempt,grade:old.attempt.ok?2:0})
    }
    if(results.length){
      finish(s,{...old,phase:13,results},d)
      for(const {index,attempt} of [...results,...(old.drill?.extra||[])]){
        if(!attempt?.due)continue
        const r=remember(s,old.items[index])
        r.nextAt=attempt.due
        r.next=day(0,new Date(attempt.due*1000))
      }
    }
  }
  return {...begin(mode,[word],1),phase:5,reading:true}
}
function read(s,g,known,d=day()){
  if(!g.reading||g.committed)return
  const w=g.items[0],r=remember(s,w),log=record(s,d),id=canonical(w)
  const list=g.mode==='review'?log.review:log.learn
  if(!list.includes(id)){
    list.push(id)
    if(g.mode==='review')r.reviews++
  }
  log.seconds+=g.seconds
  r.learned=r.learned||d
  // Reading advances reminders only. Keep errors, accuracy and graded streaks.
  if(known)r.familiar=true
  const intervals=[1,2,4,7,15,30]
  if(!r.next||r.next<d||r.next===d&&(!r.nextAt||r.nextAt<=Date.now()/1000)){
    r.next=shift(d,known?30:intervals[Math.min(r.readCount||0,intervals.length-1)])
    r.readCount=(r.readCount||0)+1
    delete r.nextAt
  }
  g.committed=true
  s.session=null
}
function advance(g){
  if(++g.index===g.items.length){g.index=0;g.phase=13}
}
function introduce(g,known,recall){
  if(known||!recall)g.results.push({index:g.index,grade:known?2:null,skipped:true})
  if(++g.index<g.items.length)return
  g.index=0
  g.phase=7
  skipKnown(g)
}
function skipKnown(g){
  while(g.phase===7&&g.results.some(r=>r.index===g.index))advance(g)
}
function grade(g,value){
  const attempt=g.attempt
  const grade=attempt?.answer&&!attempt.ok?Math.min(1,value):value
  g.results.push({index:g.index,grade,attempt})
  delete g.attempt
  g.phase=g.mode==='review'?10:7
  advance(g)
  skipKnown(g)
}
// Commit a complete group once. A paused or abandoned group never consumes a quota.
function finish(s,g,d=day()){
  if(g.phase!==13||g.committed)return
  g.committed=true
  if(g.mode==='free')return
  const log=record(s,d)
  log.seconds+=g.seconds
  for(const {index,grade,skipped,attempt} of g.results){
    const w=g.items[index],r=remember(s,w),id=canonical(w)
    const list=g.mode==='review'?log.review:log.learn
    if(!list.includes(id))list.push(id)
    if(g.mode==='review')r.reviews++
    r.learned=r.learned||d
    r.last=grade
    if(grade!=null&&grade<2)delete r.familiar
    r.miss+=grade===0?1:0
    r.streak=grade===2?r.streak+1:0
    delete r.nextAt
    const interval=grade===2?[1,3,7,14,30][Math.min(4,r.streak-1)]:grade===1?2:1
    r.next=grade===null&&g.drill?null:shift(d,interval)
    if(attempt?.skill){
      if(attempt.answer)skill(s,w,attempt.skill,attempt.ok,attempt.answer,d)
      else if(grade<2&&!r.errors[attempt.skill])r.errors[attempt.skill]={date:d,answer:'',self:true}
      else if(grade===2&&r.errors[attempt.skill]?.self)delete r.errors[attempt.skill]
    }else if(!skipped)skill(s,w,'认读',grade===2,['忘了','模糊','记得'][grade],d)
  }
}
function report(s,d=day()){
  const dates=week(d),skills={},counts=[]
  let learned=0,review=0,seconds=0
  for(const date of dates){
    const r=s.days[date]
    counts.push(r?r.learn.length+r.review.length:0)
    if(!r)continue
    learned+=r.learn.length
    review+=r.review.length
    seconds+=r.seconds
    for(const [name,[right,total]] of Object.entries(r.skills)){
      const a=skills[name]||(skills[name]=[0,0])
      a[0]+=right
      a[1]+=total
    }
  }
  return {dates,counts,learned,review,minutes:Math.round(seconds/60),skills}
}
module.exports={pad,day,dateOf,shift,week,empty,canonical,remember,schedule,skill,begin,startReading,read,introduce,grade,finish,report}
