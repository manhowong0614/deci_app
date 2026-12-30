const api=require('../lib/api')
const {image}=require('../lib/image-assets')
const catalog=require('./catalog')
const art=image('/assets/themes/xiaode-reading.png')
const unique=(rows,key)=>[...new Map(rows.map(x=>[x[key],x])).values()]
const sequence=n=>Array.from({length:n},(_,i)=>i)
const small=s=>s.length>10?s.slice(0,9)+'…':s
function makeBook(data,id){
  if(data?.book!==id||!Array.isArray(data.items))throw Error('教材数据异常，请重试')
  const items=data.items.map(row=>{
    const word=row.surface?.toLowerCase()===row.word?row.surface:row.word
    const parts=row.parts.map((part,index)=>{
      let letter=part.letter
      if(word!==row.word){
        if(part.positions?.length){
          letter=part.positions.map((p,i)=>(i&&p!==part.positions[i-1]+1?'_':'')+word[p]).join('')
        }else if(!index)letter=word[0]+letter.slice(1)
      }
      const sounds=part.phones.map(k=>data.sounds[k])
      const ipa=sounds.map(p=>p.ipa).join('')
      return {...part,letter,index,ipa,ruleName:data.rules[part.rule],clips:part.phones.map(k=>data.sounds[k].clip||'ph-'+k),
        tip:sounds.length>1?'依次读出这几个音。':sounds[0]?.tip||'这个字母在这里不发音。'}
    })
    const focus=parts.findIndex(x=>x.rule!=='consonant')
    return {...row,word,parts,focus:Math.max(focus,0),picture:catalog.entries[row.word]?.picture||art,
      short:small(row.zh),src:api.resource(row.audio)}
  })
  const rules=Object.entries(data.rules).map(([key,label])=>({key,label}))
    .filter(rule=>items.some(w=>w.parts.some(p=>p.rule===rule.key)))
  return {id,title:data.title,items,ids:new Set(items.map(w=>w.id)),units:[{no:null,label:'全册'},...data.units],
    rules:[{key:'',label:'全部规则'},...rules]}
}
function matching(book,unit,rule){
  return unique(book.items.filter(w=>(unit.no==null||w.unit===unit.no)&&
    (!rule.key||w.parts.some(p=>p.rule===rule.key))),'word')
}
function filterOptions(book,kind,unitIndex,ruleIndex){
  const units=kind==='unit'
  return (units?book.units:book.rules).map((entry,index)=>{
    const words=matching(book,units?entry:book.units[unitIndex],units?book.rules[ruleIndex]:entry)
    return {label:entry.label,index,count:words.length,selected:index===(units?unitIndex:ruleIndex)}
  })
}
function select(book,unitIndex=0,ruleIndex=0){
  const unit=book.units[unitIndex],rule=book.rules[ruleIndex]
  const items=matching(book,unit,rule).map((item,index)=>({...item,index,
    focus:rule.key?item.parts.findIndex(p=>p.rule===rule.key):item.focus}))
  const label=rule.key?small(unit.label)+' · '+rule.label:unit.label
  const words=items.map(x=>x.word)
  return {book,unit,rule,unitIndex,ruleIndex,items,course:{label,words},
    byWord:new Map(items.map(row=>[row.word,row]))}
}
function lesson(scope,v,i=0){
  if(!scope){
    const data=catalog.lesson(v,i)
    return {...data,wordCount:data.course.words.length,fromBook:false}
  }
  const item=scope.items[catalog.index(i,scope.items.length)]
  return {course:scope.course,item,examples:[],wordCount:scope.items.length,fromBook:true,
    partIndex:item.focus,currentPart:item.parts[item.focus]}
}
function parentScope(){
  const pages=typeof getCurrentPages==='function'?getCurrentPages():[]
  return pages.slice().reverse().find(p=>p.route==='phonics/learn/home')?.scope
}
function choices(scope,target){
  const options=unique(catalog.order(scope.items.filter(w=>w.ipa!==target.ipa&&w.word!==target.word)),'ipa').slice(0,2)
  if(!options.length){
    const extras=catalog.order(catalog.letters.filter(l=>l.lower!==target.word[0].toLowerCase())).slice(0,2).map(l=>l.lower)
    return {initial:true,choices:catalog.order([target.word[0],...extras]).map((word,i)=>({word,key:'ABC'[i]}))}
  }
  return {initial:false,choices:catalog.order([target,...options]).map((word,i)=>({...word,key:'ABC'[i]}))}
}
function question(scope,round,mode){
  const target=scope.items[round]
  if(mode==='listen')return {target,...choices(scope,target)}
  // Split digraphs such as a_e occupy non-contiguous positions. Spell these words in letters.
  let pieces=target.parts.map(p=>p.letter)
  if(pieces.join('')!==target.word||pieces.length===1)pieces=[...target.word]
  const extra=catalog.order([...'smnptkgilrdeoaubcfhjyvwxz']).find(l=>!pieces.includes(l))
  const pool=catalog.order([...pieces,extra]).map((letter,id)=>({id,letter}))
  return {target,pieces,pool}
}
function rows(scope,words){
  return scope.items.map(item=>{
    const count=Number(words.has(item.id))
    return {id:item.id,index:item.index,letter:item.surface[0].toUpperCase(),label:item.surface,count,
      examples:'/'+item.ipa+'/   '+item.short,status:count?'已练':'未练'}
  })
}
module.exports={makeBook,select,filterOptions,lesson,parentScope,question,rows,sequence}
