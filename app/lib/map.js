const {image}=require('./image-assets')
const api=require('./api')
const stages=['primary','junior','senior']
const stageNames=['小学','初中','高中']
const worldNames=['风车原野','云帆空港','星轨天文台']
function growth(g){return {...g,rank:require('./companion-copy').text(g.rank_name?.replace(/得词/g,'小得'))||'',need:g.to_next_level,within:100-g.to_next_level}}
async function load(){
  const [map,release]=await Promise.all([api.get('/map'),api.get('/rules/current')])
  const stage=stages.indexOf(map.stage)
  const stops=map.chapters.map((ch,i)=>{
    const rule=release.chapters[stage+'-'+(Number(ch.id.split('-').pop())-1)]
    if(!rule)throw new Error('地图与当前规则不同步，请刷新')
    const earned=ch.best_stars
    const passed=map.chapters[i+1]?.unlocked || earned>=rule.passStars
    return {...ch,key:ch.id,n:i+1,name:ch.title,rule,count:rule.count,passStars:rule.passStars,
      boss:rule.boss??ch.boss_required,bossRequired:ch.boss_required,earned,locked:!ch.unlocked,
      status:passed?'已通关':ch.unlocked?'可挑战':'待解锁',passed,
      stars:'★'.repeat(earned)+'☆'.repeat(Math.max(0,rule.tiers[rule.tiers.length-1].stars-earned))}
  })
  const selected=getApp().globalData.selectedChapter
  let level=stops.findIndex(s=>s.id===selected&&!s.locked)
  if(level<0)level=Math.max(0,stops.findIndex(s=>!s.locked&&!s.passed))
  return {stage,level,stops,identity:map.guest?'体验航线':stageNames[stage]+'生',growth:growth(map.growth),
    world:{name:worldNames[stage],image:image('/assets/atlas/world-'+stage+'.png')},
    totalStars:stops.reduce((v,s)=>v+s.earned,0),
    maxStars:stops.reduce((v,s)=>v+Math.max(s.earned,s.rule.tiers[s.rule.tiers.length-1].stars),0)}
}
module.exports={load,growth,stages,stageNames}
