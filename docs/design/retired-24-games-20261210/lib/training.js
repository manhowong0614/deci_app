const {api,confirmSwitch}=require('./screen')
const groups=[['H','听','listen',['小得声波救援','水獭盲听派件','啄木鸟节拍林','海豚切声浪','河狸听令工地']],['S','说','flash',['鹦鹉回声镜','浣熊口令柜','企鹅路线电台','松鼠禁词谜箱']],['R','读','article',['仓鼠消消乐','兔子空篮记','熊猫反转消','变色龙词形追踪','猫头鹰夜巡案','狐狸辨词法庭','雪豹改写寻踪','蜜蜂词族蜂巢','蚂蚁词义地宫']],['W','写','spell',['鼹鼠字母矿道','蝙蝠密报台','蜘蛛搭配织网','螃蟹词块码头','信鸽任务投递','章鱼改稿工坊']]]
const guides={H01:'分别听两站录音，每站选择听到的词。',H02:'听录音，选择对应图像。',H03:'听节拍与重音，选择正确表达。',H04:'听录音，选择目标声音的起止片段。',H05:'听指令，组合物品、参照物和位置。',S01:'录制两段声音，与示范对照后保留一段。',S02:'看图说出口令。',S03:'先听指令，再说出目的地、参照物和位置。',S04:'避开禁词，用特征描述目标。',R01:'先选英文卡，再选中文卡，配对后消除。',R02:'独立回忆并输入词义。',R03:'选择一对反义卡，沿路径前进。',R04:'定位句中词形，并选择原形。',R05:'结合语境，选择词义和证据。',R06:'为两处语境分别选择易混词。',R07:'寻找语义等价的片段。',R08:'识别词缀及其含义。',R09:'按广义到具体依次选择三个词。',W01:'根据提示填写完整词或空位字母。',W02:'先听录音，再拼写听到的词。',W03:'先选择搭配，再独立回写；冷题直接回写。',W04:'为每个场景的槽位选择词块。',W05:'根据任务写出完整句子。',W06:'分别改写两处表达。'}
const games=groups.flatMap(([category,categoryName,icon,titles])=>titles.map((name,i)=>{const id=category+String(i+1).padStart(2,'0');return {id,name,category,categoryName,icon,character:'小得',characterSpecies:'小熊猫',guide:guides[id]}}))
const ability={M:'词义',F:'音形',U:'语境搭配',contrast:'易混专项',derivation:'词族专项'}
function url(page,params={}){return (page==='session'?'/gameplay/session/session':'/pages/'+page+'/'+page)+'?'+api.query(params)}
function path(book,unit){const root='/training/books/'+encodeURIComponent(book);return unit?root+'/units/'+encodeURIComponent(unit):root+'/map'}
function sessionPath(id,suffix=''){return '/training/rounds/'+encodeURIComponent(id)+suffix}
async function start(payload){
  try{return await api.post('/training/rounds',payload)}catch(e){
    if(e.network)throw new Error('开局尚未确认，请重试原操作；也可从首页恢复已保存的对局。')
    if(e.code!=='ACTIVE_ROUND')throw e
    const old=await api.get(sessionPath(e.round_id))
    const source=payload.source||'unit'
    const sameUnit=old.book_id===payload.book_id&&old.unit_id===payload.unit_id
    if(!old.free_practice&&source===old.source){
      if(['map','mastery'].includes(source)&&sameUnit)return old
      if(source==='review'&&((!payload.book_id&&!payload.unit_id)||sameUnit)&&
        (!payload.game||payload.game===old.game)&&(!payload.difficulty||payload.difficulty===old.difficulty))return old
    }
    const auto=!payload.level&&!payload.difficulty&&(!payload.word_tier||payload.word_tier==='all')
    const sameBand=auto?!!old.whole_unit:!old.whole_unit&&(payload.level?old.level===payload.level:old.difficulty===(payload.difficulty||'normal')&&(old.word_tier||'all')===(payload.word_tier||'all'))
    const sameLimit=(old.requested_count??old.actual_count)===(auto?(payload.count||8):(payload.count??5))
    const sameMode=auto&&payload.cold===undefined||!!old.cold===!!payload.cold
    const sameTrack=source==='free'?old.free_practice&&['free','continue'].includes(old.source):source==='unit'&&old.source==='unit'&&!old.free_practice
    if(sameTrack&&['book_id','unit_id','game'].every(k=>old[k]===payload[k])&&sameBand&&sameLimit&&sameMode)return old
    if(!await confirmSwitch(games.find(g=>g.id===old.game)?.name||'已保存的挑战',games.find(g=>g.id===payload.game)?.name||'新挑战',old.state==='pending'))return null
    await api.post(sessionPath(old.id,old.state==='pending'?'/settle':'/abandon'))
    return start(payload)
  }
}
function gateRows(gates){
  const names={unit:'整单元',contrast:'易混专项',derivation:'词族专项'}
  return ['unit','contrast','derivation'].filter(key=>gates?.[key]).map(key=>{
    const g=gates[key],count=key==='unit'?'个词':'项'
    return {key,title:names[key],...g,label:!g.applicable?'不适用':g.passed?'已达标':g.missing?'还差 '+g.missing+' '+count:'暂无有效词条'}
  })
}
function actionHint(rec){
  if(!rec)return ''
  const why=rec.action==='review'?'可跨日换题复测'+(ability[rec.ability]||''):
    rec.action==='practice'?'可补练'+(ability[rec.ability]||''):''
  const wait=rec.review_on?'从 '+rec.review_on.day+' 可换题复测'+(ability[rec.review_on.ability]||''):''
  const absent=Object.keys(rec.unavailable||{}).map(k=>ability[k]||k).join('、')
  return [why,wait,absent?'暂缺可用题面：'+absent:''].filter(Boolean).join('；')
}
module.exports={games,ability,url,path,sessionPath,start,gateRows,actionHint}
