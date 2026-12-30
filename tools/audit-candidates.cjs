// Consume tools.audit_learning_content from deci_manage via stdin, never store lesson payloads.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {word,applyDetail,soundParts}=require('../app/core/catalog')
const {cloze,contexts,blank}=require('../app/core/learning')
const {render}=require('../app/core/screens')
const study=require('../app/core/study')
const books=JSON.parse(fs.readFileSync(0,'utf8')).sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'))
const feeds=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):null
const summary=[['教材','词条','索引已有扩展','候选覆盖','有词形','词形条数','有用法','用法条数','实际词形例句','首义可挖空','首义新增可挖空','隔离提示','未映射字段']]
const review=[['教材','单元','课次','词条 ID','词条','待审词形','待审用法','原句词形匹配数','首义新增可挖空','提示分审建议','未映射字段']]
const metrics=[]
function pairs(nodes){
  return nodes.flatMap(n=>n.c==='dc-pair'?[n.nodes.map(x=>x.text).join('|')]:pairs(n.nodes||[]))
}
for(const book of books){
  const total=summary[0].slice(1).map(()=>0)
  const dev=feeds?.dev[book.id],online=feeds?.online[book.id]
  let local=0,remote=0
  for(const row of book.words){
    const d=row.detail,w=applyDetail(word(d),d)
    assert.equal(w.book,book.id)
    const {forms=[],usage=[]}=w.learning
    const matches=w.examples.filter(e=>e.form).length
    const before=cloze({...w,examples:w.examples.map((e,i)=>({...e,form:row.previous[d.sentences[i].sentence_id]}))})
    const after=cloze(w)
    if(before)assert.ok(after)
    for(const e of contexts(w)){
      const gap=blank(e,w.en)
      if(gap)assert.equal(gap.en.replace('______',gap.term),e.en)
    }
    const added=!before&&!!after
    const fields=[...forms,...usage]
    for(const preset of [0,1,2]){
      const nodes=render({view:5,state:study.empty(),group:study.begin('new',[w],preset),focus:w},preset===2)
      const lines=pairs(nodes)
      for(const r of fields)assert.equal(lines.includes(r.label+'|'+r.text),preset!==0,d.word_slug)
    }
    const data=[1,row.existing,!!fields.length,!!forms.length,forms.length,!!usage.length,usage.length,
      matches,!!after,added,!!row.held_tip,row.held_fields.length]
    data.forEach((v,i)=>total[i]+=Number(v))
    if(fields.length||row.held_tip||row.held_fields.length)
      review.push([book.title,w.unit,row.lesson,d.word_slug,w.en,...[forms,usage].map(a=>a.map(v=>v.label).join('、')),
        matches,added?'是':'',row.held_tip,row.held_fields.join('、')])
    if(soundParts(w,dev).length>1)local++
    if(soundParts(w,online).length>1)remote++
  }
  summary.push([book.title,...total])
  if(feeds)metrics.push([book.title,dev?.items.length,local,online?.items.length??null,online?remote:null])
}
summary.push(['合计',...summary[0].slice(1).map((_,i)=>summary.slice(1).reduce((a,r)=>a+r[i+1],0))])
function save(name,rows){
  const csv=rows.map(row=>row.map(x=>'"'+String(x).replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')
  fs.writeFileSync(path.join(__dirname,'../docs/learning',name+'.csv'),'\uFEFF'+csv+'\r\n')
}
save('candidates',summary)
save('review',review)
console.log(summary.at(-1),review.length-1,metrics)
