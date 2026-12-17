// Only use material that has already been shown in the completed round.
function normalize(text,strict=false){
  const cleaned=text.normalize('NFKC').trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ')
  return strict?cleaned:cleaned.toLowerCase()
}

function cardsFrom(rows){
  const cards=[]
  const seen=new Set()
  for(const {line,meaning} of rows){
    if(!line?.trim()||!meaning?.trim())continue
    const key=normalize(line)+'\n'+normalize(meaning)
    if(seen.has(key))continue
    seen.add(key)
    cards.push({line:line.trim(),meaning:meaning.trim()})
  }
  return cards
}

function practiceCards(review){
  return cardsFrom(review.filter(row=>row.verdict==='review')
    .map(row=>({line:row.reference,meaning:row.clue})))
}

function matchCards(words,cards,misses){
  const rows=[]
  for(const card of cards){
    if(card.side!=='en'||misses.size&&!misses.has(card.id))continue
    const word=words.find(w=>w.en===card.label||w.forms?.some(f=>f.en===card.label))
    if(word)rows.push({line:card.label,meaning:word.zh})
  }
  return cardsFrom(rows)
}

function openRecall(){
  const {recallCards,openingRound,pending,busy}=this.data
  if(!recallCards?.length||this.openingRecall||openingRound||pending||busy)return
  this.openingRecall=true
  wx.navigateTo({
    url:'/gameplay/recall/recall',
    events:{
      recallProgress:remaining=>{
        if(this.closed||this.disposed)return
        this.setData({recallCards:remaining,recallDone:!remaining.length})
      }
    },
    success:({eventChannel})=>eventChannel.emit('practice',{cards:recallCards,strict:this.mode==='sentence-repair'}),
    fail:()=>wx.showToast({title:'补练暂时打不开，请重试',icon:'none'}),
    complete:()=>{this.openingRecall=false}
  })
}

module.exports={normalize,cardsFrom,practiceCards,matchCards,openRecall}
