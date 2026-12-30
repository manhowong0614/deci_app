// Textbook groups use the signed learner feed. Only references and attempts are saved.
const api=require('../lib/api')
const {canonical,day,skill}=require('./study')
const modes={confusion:'辨一辨',recognition:'看义选词',collocation:'补全搭配',inflection:'变词形',context:'补全原句',dictation:'听音写词',spell:'看义拼写'}
const skillOf=mode=>({dictation:'拼写',spell:'拼写',recognition:'认读'})[mode]||'语境'
const path=w=>'/vocabulary/'+encodeURIComponent(w.book)
const unit=w=>Number(String(w.unit).split('/u').pop())
const target=w=>typeof w.sense==='string'&&w.sense.startsWith('deyan.')?w.sense.slice(6):null
const changed=()=>Object.assign(Error('教材题目已更新，请重新载入本组'),{code:'REVIEW_CHANGED'})
const sources={book:'教材原句',supplement:'其他教材拓展',other_unit:'同册跨单元拓展',original:'得词原创'}
const valid=t=>t.id&&modes[t.mode]&&(t.mode!=='dictation'||t.audio)
function taskFor(d,index,group){
  const memory=d.layers.memory,all=memory.tasks.filter(valid)
  if(d.learning_stage==='review'||group.mode==='review'){
    return all.find(t=>t.id===memory.next_task)||all[0]
  }
  const order=group.preset===2?['inflection','context','dictation','collocation','spell']:
    [['confusion','recognition','context'],['confusion','inflection'],['collocation','context'],
      ['confusion','inflection'],['dictation']][index]
  const unseen=all.filter(t=>!memory.abilities?.[t.mode])
  const candidates=unseen.length?unseen:all
  return order.map(mode=>candidates.find(t=>t.mode===mode)).find(Boolean)||candidates[0]
}
function asWord(w,d,task){
  const {recognition,decoding,context,usage}=d.layers
  const voice=recognition.pronunciation['en-US']
  const examples=context.examples.map(e=>({id:e.id,en:e.en,zh:e.zh,form:e.form,source:sources[e.source_kind],
    audio:e.audio,page:e.page,number:d.sense_no,book:e.source_kind==='book'}))
  const example=examples.find(e=>e.book&&e.id!==task?.source_id)||examples.find(e=>e.book)||examples[0]
  if(context.original_lesson?.en){
    const {en,zh}=context.original_lesson
    if(!examples.some(e=>e.en===en))examples.push({en,zh,source:'得词原创',number:d.sense_no})
  }
  const forms=[...(usage.entry_forms||[])]
  for(const f of usage.inflections||[])if(f.form&&!forms.some(x=>x.text===f.form))forms.push({text:f.form,label:f.label})
  const parts=decoding.phonics?.parts
  return {...w,planKey:canonical(w),pos:d.pos,audio:voice.audio,ipa:voice.ipa,locale:'en-US',examples,example:example||examples[0],
    entries:[{zh:w.zh,pos:d.pos,number:d.sense_no}],parts:parts?.map(x=>({letter:x.letter,sound:x.sound})),
    learning:{forms,usage:usage.notes||[]},usage,phrases:(usage.collocations||[]).map(x=>[x.phrase,'']),
    family:(usage.family||[]).filter(x=>x.related?.term).map(x=>[x.related.term,x.related.zh])}
}
function sequence(g,refs){
  const steps=[],done=new Set(g.results.map(x=>x.index))
  const ask=i=>{
    if(i>=refs.length||done.has(i))return
    if(refs[i].task)steps.push({i,phase:g.mode==='review'?10:7})
    else if(g.mode==='review')steps.push({i,phase:5})
  }
  if(g.phase===5){
    // Resume a pre-upgrade reading group at the current word.
    for(let i=g.index;i<refs.length;i++){
      steps.push({i,phase:5})
      if(i===1)ask(0)
      if(i===3)ask(1)
    }
  }
  for(const i of [0,1,3,2,4])if(!steps.some(x=>x.i===i&&x.phase!==5))ask(i)
  return steps
}
function progress(g){
  const r=g.drill
  if(!r||g.phase===5)return [g.index+1,g.items.length]
  const questions=r.steps.filter(s=>s.phase!==5)
  return [questions.findIndex(s=>s.i===g.index)+1,questions.length]
}
function sync(g){
  const r=g.drill,step=r.steps[r.cursor]
  if(!step){g.phase=13;return}
  g.index=step.i
  g.phase=step.phase+(g.attempt?1:0)
}
async function sense(w,lists,saved){
  const url=path(w)
  let row=saved
  if(!row){
    const key=url+'#'+unit(w)
    if(!lists.has(key))lists.set(key,api.get(url,{unit:unit(w)}).catch(e=>{lists.delete(key);throw e}))
    const data=await lists.get(key)
    row=data.senses?.find(x=>x.target_id===target(w)&&x.term===w.en&&x.zh===w.zh&&x.unit===unit(w))
    if(!row)return null
  }
  const d=await api.get(url,{sense_id:row.sense_id})
  if(d.edition!==w.book||d.target_id!==target(w)||d.sense_id!==row.sense_id||d.revision!==row.revision||
    d.term!==w.en||d.zh!==w.zh||d.unit!==unit(w))throw changed()
  return d
}
// Reading needs only the displayed sense. Never select a task or mask its example.
async function readWord(p,w){
  if(!target(w)||!w.book||!(unit(w)>0))return null
  if(!p.readingLists)p.readingLists=new Map()
  try{
    const d=await sense(w,p.readingLists)
    return d&&asWord(w,d)
  }catch(e){
    if(e.code==='REVIEW_CHANGED')p.readingLists.clear()
    if(e.code==='LOGIN_REQUIRED')throw e
    return null
  }
}
async function prepare(p,g){
  if(p.loadedDrill===g)return
  if(!g.drill&&(g.mode==='free'||!g.preset||g.results.some(r=>r.attempt)||
     ![5,10].includes(g.phase)||!g.items.every(w=>target(w)&&w.book&&unit(w)>0)))return
  const lists=new Map()
  const loadSense=async(w,i)=>{
    const saved=g.drill?.refs[i]
    const d=await sense(w,lists,saved)
    if(!d)return null
    const tasks=d.layers.memory.tasks.filter(valid)
    const t=saved?tasks.find(x=>x.id===saved.task):taskFor(d,i,g)
    if(saved?.task&&!t)throw changed()
    return {d,t,tasks,word:asWord(w,d,t)}
  }
  let records
  try{records=await Promise.all(g.items.map(loadSense))}
  catch(e){
    if(e.code==='REVIEW_CHANGED')throw e
    if(e.status!==404)throw e
    if(g.drill)throw changed()
    return // An older edition without the vocabulary feed retains its dictionary flow.
  }
  if(records.some(x=>!x))return
  if(!g.drill){
    const refs=records.map(({d,t})=>({sense_id:d.sense_id,revision:d.revision,task:t?.id}))
    const steps=sequence(g,refs)
    g.drill={steps,refs,cursor:0}
    sync(g)
  }
  p.loadedDrill=g
  p.drills=records
  records.forEach((r,i)=>p.material.set(g.items[i],r.word))
}
function advance(g,known){
  const r=g.drill
  if(g.phase===5){
    if(known||!r.refs[g.index].task){
      g.results.push({index:g.index,grade:known?2:null,skipped:true})
      r.steps=r.steps.filter((s,j)=>j<=r.cursor||s.i!==g.index)
    }
  }else{
    const attempt=g.attempt
    const result={index:g.index,grade:attempt.ok?2:0,attempt}
    if(r.extra)r.extra.push(result)
    else g.results.push(result)
    delete g.attempt
  }
  r.cursor++
  sync(g)
}
function retry(p){
  const g=p.group,r=g.drill
  const missed=g.results.filter(x=>x.attempt&&!x.attempt.ok)
  let steps=missed.map(x=>({phase:7,i:x.index}))
  if(!steps.length){
    const i=p.drills.findIndex((x,j)=>g.results.some(y=>y.index===j&&y.attempt?.ok)&&
      x.t?.choices&&x.tasks.some(t=>t.mode==='inflection'&&t.source_id===x.t.source_id))
    if(i<0)return
    const rec=p.drills[i]
    rec.t=rec.tasks.find(t=>t.mode==='inflection'&&t.source_id===rec.t.source_id)
    r.refs[i].task=rec.t.id
    steps=[{phase:7,i}]
  }
  Object.assign(r,{steps,cursor:0,extra:[]})
  sync(g)
  return p.groupStep()
}
async function answer(p,index,skip){
  const g=p.group
  if(![7,10].includes(g.phase))return
  const {t,d}=p.drills[g.index],r=g.drill
  const text=r.pending?.text||(skip?'':t.choices?t.choices[index]:p.answer.trim())
  if(!skip&&!text)throw Error('请作答或选择「想不起来」')
  const attempt={answer:text||'',ok:false,skill:skillOf(t.mode),mode:t.mode}
  if(!skip||r.pending){
    r.pending=r.pending||{text,key:api.newKey()}
    p.save()
    let result
    try{
      result=await api.postOnce(path(g.items[g.index])+'/answers',{
        revision:d.revision,sense_id:d.sense_id,task_id:t.id,text
      },r.pending.key)
    }catch(e){
      if(e.status>=400&&e.status<500&&e.code!=='REVIEW_CHANGED'){
        delete r.pending
        p.save()
      }
      p.draw()
      throw e
    }
    Object.assign(attempt,{ok:result.correct,expected:result.expected,explanation:result.explanation,
      due:result.progress?.due_at})
    delete r.pending
  }
  g.attempt=attempt
  sync(g)
  return p.groupStep()
}
function finishDrill(p,g){
  if(!g.drill)return
  // Preserve each ability's own clock, including when an early retry is correct.
  for(const [i,item] of g.items.entries()){
    const record=p.state.words[canonical(item)]
    const attempts=[...g.results,...(g.drill.extra||[])].filter(x=>x.index===i&&x.attempt?.due)
    if(!record||!attempts.length)continue
    const due=new Map()
    const {abilities}=p.drills[i].d.layers.memory
    for(const {mode} of p.drills[i].tasks){
      if(abilities[mode]?.due_at)due.set(mode,abilities[mode].due_at)
    }
    for(const {attempt:a} of attempts)due.set(a.mode,a.due)
    record.nextAt=Math.min(...due.values())
    record.next=day(0,new Date(record.nextAt*1000))
  }
  if(!g.drill.extra||g.drill.logged)return
  for(const {index,attempt:a} of g.drill.extra){
    if(a.answer)skill(p.state,g.items[index],a.skill,a.ok,a.answer,day(),true)
  }
  g.drill.logged=true
}
module.exports={modes,readWord,prepare,advance,retry,answer,finishDrill,sequence,taskFor,progress}

