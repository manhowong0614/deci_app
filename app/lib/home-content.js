const {textbookMaterial}=require('./materials')
function greeting(hour=new Date().getHours()){
  return hour<6?'夜深了，早点休息':hour<11?'早上好呀':hour<14?'中午好呀':hour<18?'下午好呀':'晚上好呀'
}
function recommendations(tree,stage){
  if(!Array.isArray(tree?.items))return []
  const rows=tree.items.filter(b=>Array.isArray(b.units)&&typeof b.volume==='string'&&typeof b.edition==='string').map(textbookMaterial).filter(b=>b.wordCount>0)
  const priority=stage?[stage]:['primary','junior','senior']
  const picked=[],groups=new Set()
  for(const goal of priority){
    for(const row of rows.filter(r=>r.goal===goal)){
      if(groups.has(row.group))continue
      picked.push(row);groups.add(row.group)
      if(picked.length===4)break
    }
    for(const row of rows.filter(r=>r.goal===goal)){
      if(picked.length>=4)break
      if(!picked.some(p=>p.id===row.id))picked.push(row)
    }
    if(picked.length===4)break
  }
  return picked.map((row,i)=>({...row,tone:['coral','mint','gold','lilac'][i],badge:row.goalName||'单词书'}))
}
function quickBooks(books,current){
  return current?books.filter(b=>b.edition===current.edition&&b.stage===current.stage).map(b=>({id:b.id,title:[b.grade,b.volume].filter(Boolean).join(' · '),selected:b.id===current.id})):[]
}
module.exports={greeting,recommendations,quickBooks}
