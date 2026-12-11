const {ability}=require('./training')
const canPractice=rec=>['practice','review'].includes(rec?.action)
async function reviews(api){
  try{return await api.get('/training/reviews')}
  catch(error){if(error.code==='LOGIN_REQUIRED')throw error;return null}
}
function coverageNotice(coverage){
  if(coverage?.can_clear!==false)return ''
  const parts=[]
  if(coverage.missing>0)parts.push('现有题库最多支持掌握 '+coverage.ready+' 词，二星需要 '+coverage.required+' 词')
  if(Object.values(coverage.specialty_gaps||{}).some(n=>n>0))parts.push('适用专项也暂缺独立复测题')
  return parts.length?parts.join('，')+'。可继续练习，补题后再完成二星。':''
}
function studyStatus(rec,review,book,unit){
  if(rec?.route_step){
    const step=rec.route_step
    const actionLabel=step.phase==='challenge'?'开始过关挑战':step.phase==='review'?'先补练错词':'练本关词'
    return {kind:step.phase,title:'第 '+step.index+' 关 · '+step.title,detail:step.available?`${actionLabel} · ${step.count} 词`:'本关暂无可用题面。',canPractice:step.available,actionLabel,source:'map'}
  }
  const group=review?.units?.find(row=>row.book_id===book&&row.unit_id===unit)
  const correction=group?.correction||0
  const absent=Object.entries(rec?.unavailable||{}).filter(([,n])=>n>0).map(([key])=>ability[key]||key).join('、')
  const upcoming=rec?.review_on?.day?'下次复测：'+rec.review_on.day+' · '+(ability[rec.review_on.ability]||'词汇巩固'):''
  let status={kind:'',title:'',detail:'',upcoming,absent:absent?'暂缺可用题面：'+absent:'',canPractice:false,actionLabel:'',source:'map'}
  if(correction&&review.revision)return {...status,kind:'correction',title:'有错词可补练',detail:'有 '+correction+' 项错词能力可以补练，先把不熟悉的地方练稳。',canPractice:true,actionLabel:'先补练错词',source:'review',revision:review.revision}
  if(canPractice(rec))return {...status,kind:rec.action,title:rec.action==='review'?'今天可以复测':'继续练习，积累掌握',detail:rec.action==='review'?'完成到期复测，巩固'+(ability[rec.ability]||'词汇')+'。':'跟随推荐，补练'+(ability[rec.ability]||'本单元词汇')+'。',canPractice:true,actionLabel:rec.action==='review'?'开始到期复测':'开始推荐练习'}
  if(rec?.action==='wait'&&upcoming)return {...status,kind:'wait',title:'等到指定日期再复测',detail:'已完成的练习已保留，到期后再换题巩固。'}
  if(absent)return {...status,kind:'unavailable',title:'部分能力暂缺可用题面',detail:'可以先查看词表，或选择其他有题的玩法。'}
  return status
}
function progressHint(unit,node){
  const stars=unit.stars?.stars??node?.star_count
  const gate=unit.gates?.unit
  if(stars>=2)return node?.needs_consolidation?'已获二星 · 当前仍需巩固':'已获'+(stars>=3?'三星':'二星')+' · 三星是额外挑战'
  if(unit.mastery_coverage?.can_clear===false)return '题库暂不足以达成二星'
  if(Number.isFinite(gate?.missing)&&gate.missing>0)return '距二星还差 '+gate.missing+' 词'
  if(gate?.passed)return '整单元词数已达标 · 专项条件见下方'
  return '二星进度以最新学习记录为准'
}
module.exports={reviews,studyStatus,progressHint,coverageNotice}

