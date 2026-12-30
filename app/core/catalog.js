const api=require('../lib/api')
const materials=require('../lib/materials')
const {cover}=require('../lib/material-covers')
const course=require('../lib/course-books')
const {canonical}=require('./study')
const {contexts,normalize}=require('./learning')

function word(row){
  const source=row.source_word_id||row.word_id
  return {en:row.en||row.headword,zh:row.zh||row.gloss_zh,source,
    sense:row.sense_id||(source?'dictionary.'+source:''),unit:row.unit_id||row.unit_no,
    book:row.book_id||row.book_slug,ipa:row.phonetic||row.phonetic_us||row.phonetic_uk||'',
    locale:row.audio_locale||'',audio:row.audio_url||row.audio||'',saved:!!row.saved,
    reading:row.reading_note||''}
}
async function shelf(kind){
  if(kind===1){
    const data=await api.get('/dictionary/categories',{study:1})
    return materials.catalogMaterials(data).filter(b=>!b.catalogOnly&&b.wordCount!==0)
  }
  const {items}=await api.get('/books',{scope:'all',study:1})
  return items.filter(b=>!b.catalog_only).map(b=>{
    const material=materials.textbookMaterial({...b,volume:b.volume||b.title||b.name||b.id,units:b.units||[]})
    return {...material,publisher:b.publisher,editor:b.editor,
      cover:cover(b.id)||material.cover,wordCount:b.word_count??material.wordCount}
  })
}
async function loadBook(book){
  let rows
  if(book.selfStudy)rows=(await course.content({book:book.id})).cards
  else if(book.kind==='dictionary')rows=await api.all('/dictionary/words',{book_slug:book.id,limit:30,include_total:0})
  else rows=await api.all('/words',{book_id:book.id})
  const items=(rows||[]).map(word).filter(w=>w.en&&w.zh)
  if(!items.length)throw Error('这本书暂时没有已发布词条，请选择其他词书')
  const units=(book.units||[]).filter(u=>items.some(w=>w.unit===u.id)).map(u=>({id:u.id,name:u.name}))
  for(const w of items){
    w.book=book.id
    if(!w.unit)w.unit=1
    if(!units.some(u=>u.id===w.unit))units.push({id:w.unit,name:'Unit '+w.unit})
  }
  const words=units.flatMap(u=>items.filter(w=>w.unit===u.id))
  const {id,title,group,kind,selfStudy,goal,goalName,publisher,editor,grade}=book
  return {book:{id,title,group,kind,selfStudy,goal,goalName,publisher,editor,grade,cover:cover(id)||book.cover,
    wordCount:words.length,units},words}
}
async function enrich(w){
  if(!w.source||w.entries)return w
  const d=await api.get('/dictionary/words/'+encodeURIComponent(w.source))
  return applyDetail(w,d)
}
function applyDetail(w,d){
  if(d.headword&&normalize(d.headword)!==normalize(w.en))return w
  if(w.book&&d.book_slug&&w.book!==d.book_slug)return w
  const entries=(d.translations||[]).filter(m=>m.gloss_zh).map(m=>({zh:m.gloss_zh,pos:m.part_of_speech||'',number:m.sense_no,
    ipa:m.phonetic_us||'',audio:m.audio_url||''}))
  const selected=entries.find(m=>m.zh===w.zh&&m.pos===w.pos)||entries.find(m=>m.zh===w.zh)
  const examples=(d.sentences||[]).filter(m=>m.sentence_en).map(m=>({en:m.sentence_en,zh:m.gloss_zh,audio:m.audio_url,
    number:m.sense_no,form:m.matched_form,source:m.source_label,page:m.source_page,origin:m.origin_kind}))
  const learning={}
  if(!w.book||d.book_slug===w.book){
    for(const name of ['forms','usage']){
      const rows=d.learning?.[name]
      if(Array.isArray(rows))learning[name]=rows.filter(r=>typeof r?.text==='string'&&r.text.trim()&&
        typeof r.label==='string'&&r.label.trim()).map(({label,text})=>({label,text}))
    }
  }
  const detail={...w,pos:selected?.pos||w.pos,entries,examples,learning,
    phrases:(d.phrases||[]).filter(m=>m.phrase_en&&m.gloss_zh&&normalize(m.phrase_en)!==normalize(w.en))
      .map(m=>[m.phrase_en,m.gloss_zh,m.audio_url]),
    family:[...(d.cognates||[]),...(d.parallel_forms||[])].map(m=>[m.cognate_en||m.form_en,m.gloss_zh,m.audio_url]),
    ipa:selected?.ipa||w.ipa||(selected&&d.phonetic_us),audio:selected?.audio||w.audio||(selected&&d.audio_url),
    saved:w.saved||d.saved}
  detail.example=contexts(detail)[0]
  return detail
}
function sense(w,m){
  const next={...w,zh:m.zh,pos:m.pos,audio:m.audio,ipa:m.ipa}
  next.example=contexts(next)[0]
  return next
}
function pool(book,words,unit){
  if(!book)return []
  const ids=book.units.slice(unit).map(u=>u.id)
  const unique=new Map()
  for(const w of words)if(ids.includes(w.unit)&&!unique.has(canonical(w)))unique.set(canonical(w),w)
  return [...unique.values()]
}
// Join only published alignments for the current edition, unit and reading.
function soundParts(w,data){
  if(!data||data.book!==w.book||!w.ipa)return []
  const unit=Number(String(w.unit).split('/u').pop())
  const ipa=w.ipa.replace(/^\/|\/$/g,'')
  const plan=data.items?.find(x=>x.word===w.en.toLowerCase()&&x.unit===unit&&
    x.ipa===ipa&&x.zh===w.zh)
  if(!Array.isArray(plan?.parts)||!plan.parts.every(x=>x?.letter&&Array.isArray(x.phones)))return []
  const parts=plan.parts.map(part=>({
    letter:part.letter,
    sound:part.phones.map(key=>data.sounds?.[key]?.ipa??'?').join('')
  }))
  return parts.map(x=>x.sound).join('')===ipa.replace(/[ˈˌ]/g,'')?parts:[]
}
module.exports={word,shelf,loadBook,enrich,applyDetail,sense,pool,soundParts}
