// Student-facing goals. Game IDs, evidence and reward rules remain server-owned.
const missions=[
  {id:'meaning',title:'认词找意思',mark:'认',note:'配对认词，或不看选项回想中文。',games:['R01','R02']},
  {id:'listen',title:'听声找线索',mark:'听',note:'听懂口令、词组或位置，再找到目标。',games:['H02','H01','H05','H03','H04']},
  {id:'spell',title:'把词拼出来',mark:'拼',note:'补齐字母，或听声音写出完整单词。',games:['W01','W02']},
  {id:'structure',title:'拆词找关系',mark:'拆',note:'找原形、拆词缀，或给单词找搭档。',games:['R03','R04','R08','R09']},
  {id:'context',title:'读句子用词',mark:'用',note:'在句子里选对意思、找证据或组出搭配。',games:['W03','R05','R06','R07','W04','W05','W06']},
  {id:'speak',title:'开口传消息',mark:'说',note:'看图说词、描述物品，或给同伴指路。',games:['S02','S01','S03','S04']}
]
const sizeBand=count=>count>=8?3:count>=5?2:count>=2?1:0
const rankPicks=(a,b)=>sizeBand(b.count)-sizeBand(a.count)||(a.gameRank||0)-(b.gameRank||0)||b.count-a.count
function practiceLabel(pick){
  return pick.count===1?'1 词速练':pick.count+' 词'+(pick.target&&pick.count<pick.target?'短练':'')
}

function practicePick(item){
  if(!item?.practice)return null
  const {count,pool,target,cold}=item.practice
  return Number.isInteger(count)&&count>0?{game:item.id,count,pool,target,cold,wholeUnit:true}:null
}

function practiceBody(unit,pick,free=false){
  return {source:free?'free':'unit',book_id:unit.book_id,unit_id:unit.unit_id,game:pick.game}
}

function buildMissions(unitGames,games){
  const inventory=new Map(unitGames.map(game=>[game.id,game])),catalog=new Map(games.map(game=>[game.id,game]))
  const cards=missions.map((goal,goalRank)=>{
    const choices=goal.games.flatMap((game,gameRank)=>{
      const item=inventory.get(game)
      const pick=practicePick(item)
      const entry=catalog.get(game)
      return pick?[{...pick,label:practiceLabel(pick),name:entry?.name,guide:entry?.guide||'',gameRank}]:[]
    })
    // Prefer a full session, then readable mechanics within the same goal.
    choices.sort(rankPicks)
    return {id:goal.id,title:goal.title,mark:goal.mark,note:goal.note,pick:choices[0]||null,goalRank}
  })
  const starter=cards.filter(card=>card.pick).sort((a,b)=>sizeBand(b.pick.count)-sizeBand(a.pick.count)||a.goalRank-b.goalRank)[0]||null
  return {missionCards:cards,starter}
}
module.exports={missions,buildMissions,practicePick,practiceBody,practiceLabel}
