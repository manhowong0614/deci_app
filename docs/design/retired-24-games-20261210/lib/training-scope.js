function scopeForChapter(route, words, guide=''){
  const stages=route?.stages
  const current=route?.next?.index
  if(!Array.isArray(stages)||!Array.isArray(words)||!Number.isInteger(current))return null
  if(stages.some(stage=>!Number.isInteger(stage.total)||stage.total<1)||
    stages.reduce((total,stage)=>total+stage.total,0)!==words.length)return null
  let start=0
  for(const stage of stages){
    const end=start+stage.total
    if(stage.index===current){
      const scoped=words.slice(start,end)
      // This is the declared textbook section, not this round's hidden question selection.
      return {total:scoped.length,words:scoped,examples:scoped.slice(0,3).map(word=>word.en).join(' · '),guide}
    }
    start=end
  }
  return null
}

module.exports={scopeForChapter}
