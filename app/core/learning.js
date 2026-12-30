// Only omit a single, attested form. Never guess inflections.
const normalize=s=>s.trim().replace(/’/g,"'").toLowerCase()
function span(line,form){
  if(!line||!form?.trim())return
  const escaped=form.trim().replace(/[.*+?^{}$()|[\]\\]/g,'\\$&').replace(/['’]/g,"['’]")
  const match=new RegExp("(^|[^a-zA-Z'’-])("+escaped+")(?=$|[^a-zA-Z'’-])",'i').exec(line)
  if(match)return {start:match.index+match[1].length,term:match[2]}
}
function blank(e,head){
  if(!e?.en||!e.zh)return
  const hit=span(e.en,e.form||head)
  if(!hit)return
  const left=e.en.slice(0,hit.start),right=e.en.slice(hit.start+hit.term.length)
  if(!/[a-z]/i.test(left+right)||span(right,hit.term)||span(left,head)||span(right,head)||span(e.zh,head))return
  return {en:left+'______'+right,zh:e.zh,term:hit.term,source:e.source,page:e.page,original:e}
}
// A visual comparison only. Keep the exact words, spacing and punctuation
// of each sentence. A repeated sequence is not a dictionary collocation.
function sharedEnd(e,examples,head){
  if(e.number==null)return 0
  const hit=span(e.en,e.form||head)
  if(!hit)return 0
  const tail=e.en.slice(hit.start+hit.term.length)
  const tokens=tail.match(/^(?:\s+[a-zA-Z'’-]+)+/)?.[0].match(/\s+[a-zA-Z'’-]+/g)||[]
  let length=0
  for(const other of examples){
    if(other.number!==e.number||other.en===e.en)continue
    const match=span(other.en,other.form||head)
    if(!match||normalize(match.term)!==normalize(hit.term))continue
    const rest=other.en.slice(match.start+match.term.length)
    let n=0,i=0
    for(const token of tokens){
      if(!rest.startsWith(token,n)||/[a-zA-Z'’-]/.test(rest[n+token.length]||''))break
      n+=token.length
      i++
    }
    if(i>=2&&/^\s+[a-z]/i.test(tail.slice(n))&&/^\s+[a-z]/i.test(rest.slice(n)))length=Math.max(length,n)
  }
  return length?hit.start+hit.term.length+length:0
}
function contexts(w){
  const entries=w.entries||[]
  const selected=entries.find(x=>x.zh===w.zh&&x.pos===w.pos)||entries.find(x=>x.zh===w.zh)
  const examples=w.examples?.length?w.examples:w.example?[w.example]:[]
  if(!entries.length)return examples
  if(!selected)return []
  return examples.filter(e=>e.number==null||selected.number==null?
    entries.length===1:e.number===selected.number)
}
function cloze(w,turn=0){
  const prompts=contexts(w).map(e=>blank(e,w.en)).filter(Boolean)
  return prompts.length?prompts[turn%prompts.length]:null
}
function phraseGap(w,turn=0){
  // The phrase feed has a headword link but no sense ID.
  if(w.entries?.length>1||w.entries?.length===1&&w.entries[0].zh!==w.zh)return null
  const prompts=(w.phrases||[]).map(([en,zh,audio],index)=>{
    const gap=blank({en,zh,audio},w.en)
    return gap&&{...gap,index}
  }).filter(Boolean)
  return prompts.length?prompts[turn%prompts.length]:null
}
function recall(w,group,memory){
  const word={type:'word',title:'想一想它的意思'}
  if(!group.preset)return word
  const reviews=memory?.reviews||0
  const errors=memory?.errors||{}
  const gap=cloze(w,reviews+1)
  const phrase=phraseGap(w,reviews)
  const sentence=gap&&{type:'context',title:'补全原句',skill:'语境',...gap}
  const usage=phrase&&{type:'phrase',title:'补全搭配',skill:'语境',...phrase}
  const dictation=w.audio&&{type:'listen',title:'听音拼写',skill:'拼写',term:w.en}
  const spelling={type:'spell',title:'看义拼写',skill:'拼写',term:w.en}
  if(errors.拼写&&!errors.拼写.corrected)return dictation||spelling
  if(errors.语境&&(sentence||usage))return sentence||usage
  if(group.mode==='review'){
    if(memory?.last===0)return word
    if(memory?.streak>=2)return reviews%2?dictation||spelling:usage||sentence||spelling
    return sentence||usage||word
  }
  if(group.preset===2)return usage||sentence||dictation||spelling
  return sentence||usage||word
}
module.exports={normalize,span,blank,sharedEnd,contexts,cloze,phraseGap,recall}
