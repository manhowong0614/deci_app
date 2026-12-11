const {games}=require('./training')
const {buildMissions,practicePick,practiceLabel}=require('./training-missions')
const progression={H:['R','W','S','H'],R:['W','H','S','R'],W:['H','R','S','W'],S:['H','R','W','S']}
const gameById=new Map(games.map(game=>[game.id,game]))

function menuFor(round,unit){
  const result=round.result||{}
  if(round.route_step){
    if(result.next_unit)return {action:'unit',label:'去下一单元'}
    const step=result.route_result?.route?.next
    if(!step?.available)return {action:'browse',label:'查看单元关卡'}
    return {action:'chapter',label:result.route_result.pass_step?'去下一关':step.phase==='review'?'先补练错词':step.phase==='challenge'?'开始过关挑战':'继续本关'}
  }
  if(round.source==='mastery')return {action:'map',label:'查看闯关地图'}
  const options=unit?.games||[],current=options.find(entry=>entry.id===round.game)
  const nextSkills=progression[round.game?.[0]]||progression.R
  const next=buildMissions(options.filter(entry=>entry.id!==round.game),games).missionCards.filter(card=>card.pick)
    .sort((a,b)=>b.pick.count-a.pick.count||nextSkills.indexOf(a.pick.game[0])-nextSkills.indexOf(b.pick.game[0]))[0]
  const p=next?.pick,g=gameById.get(p?.game)
  const suggestion=p?{...p,id:p.game,name:g.name,skill:next.title,guide:g.guide}:undefined
  // Saved games and explicit mistake/repeat actions keep their original evidence.
  // A fresh continuation of an older tiered round returns to whole-unit selection.
  const fresh=practicePick(current)
  const samePool=unit?(fresh?.pool??fresh?.count??0):null
  let action='continue',label='同玩法再来一局'
  if(result.next_unit&&!round.free_practice&&!result.free_practice){action='unit';label='去下一单元'}
  else if(result.incorrect>0&&round.source!=='mistakes'){action='mistakes';label='练一遍首答错词'}
  else if(suggestion&&samePool<=round.actual_count){action='switch';label='换任务 · '+practiceLabel(suggestion)}
  else if(samePool===0){action='browse';label='看看其他玩法'}
  return {action,label,suggestion,samePool,fresh}
}
module.exports={menuFor}
