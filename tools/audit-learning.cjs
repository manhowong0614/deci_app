// Pipe an array of deci.student.v1 publication indexes (omit $.audio).
// Only coverage and identifiers leave the audit. Never export lesson text.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {cloze,phraseGap,recall,span,sharedEnd}=require('../app/core/learning')
const rows=[],gaps=[],totals=new Array(12).fill(0)
const books=JSON.parse(fs.readFileSync(0,'utf8')).sort((a,b)=>a.book.title.localeCompare(b.book.title,'zh-CN'))
for(const book of books){
  assert.equal(book.schema,'deci.student.v1')
  const counts=totals.map(()=>0)
  const phrases=Object.values(book.items).filter(x=>(x.category||x.kind)==='phrase'&&!x.usage_only)
  for(const [key,r] of Object.entries(book.items)){
    if(!r.category||r.usage_only)continue
    const first=r.senses[0]
    const examples=r.senses.flatMap(s=>s.examples.map(id=>({...book.contexts[id],number:s.number,form:s.matched_forms?.[id]})))
    const w={en:r.en,zh:first.zh,pos:first.pos,audio:first.asset,ipa:first.ipa,entries:r.senses,examples,
      phrases:phrases.filter(x=>x.unit===r.unit&&x.en.toLowerCase()!==r.en.toLowerCase()&&span(x.en,r.en)).map(x=>[x.en,x.zh])}
    const quiz=cloze(w),phrase=phraseGap(w)
    const flags=book.auditFlags?.[key]
    const data=[true,!!(w.zh&&w.ipa&&w.audio),!!r.phonics?.parts?.length,
      !!examples.length,first.examples.length>1,!!w.phrases.length,!!quiz,!!phrase,r.senses.length>1,
      examples.some(e=>sharedEnd(e,examples,w.en)),flags?.[0],flags?.[1]]
    data.forEach((ok,i)=>{if(ok){counts[i]++;totals[i]++}})
    for(const gap of [quiz,phrase].filter(Boolean)){
      assert.equal(gap.en.replace('______',()=>gap.term),gap.original.en)
      assert.ok(!span(gap.en,gap.term))
    }
    for(const preset of [0,1,2]){
      for(const mode of ['new','review']){
        const prompt=recall(w,{preset,mode})
        if(prompt.type==='listen')assert.ok(w.audio)
        if(prompt.original)assert.ok(examples.includes(prompt.original)||w.phrases.some(x=>x[0]===prompt.original.en))
      }
    }
    const checks=['','核查音义','无拼读标注','无例句','首义少于两句','无同单元搭配','首义无适用挖空句']
    const need=checks.filter((f,i)=>!data[i])
    if(need.length||flags?.some(Boolean))gaps.push([book.book.title,r.unit_no,r.lesson_no,key,r.en,
      need.join('、'),flags?['词形','提示'].filter((_,i)=>flags[i]).join('、'):'未核查'])
  }
  rows.push([book.book.title,...counts])
}
const csv=table=>'\uFEFF'+table.map(row=>row.map(x=>'"'+String(x).replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n'
fs.mkdirSync('docs/learning',{recursive:true})
const summary=[['教材','词条','首义含释义音标录音','拼读标注','有例句','首义多例句','同单元关联搭配','首义可挖空','搭配可挖空','多义','原句可对照','源表含词形','源表含提示'],...rows,['合计',...totals]]
fs.writeFileSync('docs/learning/coverage.csv',csv(summary))
fs.writeFileSync('docs/learning/gaps.csv',csv([['教材','单元','课次','词条 ID','词条','待核查（按适用性补充）','源表已有待核对发布'],...gaps]))
console.log(summary,gaps.length)
