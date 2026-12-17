// The server scores the English card first, even when the Chinese card was tapped first.
function selectCard(cards,selected,id){
  const available=key=>cards.find(card=>card.id===key&&!card.removed&&!card.cleared)
  const next=available(id)
  if(!next)return null
  const old=available(selected)
  if(old===next)return {selected:'',prompt:''}
  if(!old||old.side===next.side)
    return {selected:id,prompt:next.side==='en'?'请选择对应的中文卡。':'请选择对应的英文卡。'}
  return {parts:old.side==='en'?[old.id,next.id]:[next.id,old.id]}
}

module.exports={selectCard}
