const {entries}=require('./published-games')
const {lessons,guideDetails}=require('./guide-lessons')

function guide(id){
 const rules=lessons[id]
 const game=entries[id==='mine-recall'?'mine':id]
 return game?.id&&Array.isArray(rules)?{title:game.name,cover:game.cover,...guideDetails(rules,game.icon)}:null
}

module.exports={guide}
