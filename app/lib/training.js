const {api,confirm,confirmSwitch}=require('./screen')
const games=[
  ['G01','词义消消乐','先点英文，再点对应的中文释义。配对成功后消除，两侧都留着的词可以继续尝试。','clear'],
  ['G02','搭配连线','先选左边的词或语境，再点右边能组成自然搭配的词块。每个目标只有一组匹配。','pair'],
  ['G03','单词拼写','根据释义，按顺序输入空位里的字母。困难档输入整词或词组，保留空格和连字符。','spell'],
  ['G04','听音选词','先播放录音，再选出听到的英文。可以重复听，播放次数不影响得分。','listen'],
  ['G05','看词翻译','阅读英文词或词组，结合给出的词性或主题，输入符合本单元的中文义项。','flash'],
  ['G06','原文找词','阅读原文，在可点选的片段里找出与题目释义相符的表达，确认后提交。','article'],
  ['G07','句中辨义','先选这个词在句中的意思，再选支持判断的线索。两项都正确才算答对。','context'],
  ['G08','句子拼图','依次点选词块还原句子。点已选词块可撤回，所有词块用完后提交。','order'],
  ['G09','首领试炼','完成六道综合题。至少首答正确四题，且词义、音形、语境搭配三类各答对一题才能通过。','gauntlet'],
  ['boss_choice','词义选择','阅读英文，从备选项中选出符合教材语境的中文义项。','clear']
].map(([id,name,guide,icon])=>({id,name,guide,icon}))
const ability={M:'词义',F:'音形',U:'语境搭配'}
function url(page,params={}){return '/pages/'+page+'/'+page+'?'+api.query(params)}
function path(book,unit){
  const root='/training/books/'+encodeURIComponent(book)
  return unit?root+'/units/'+encodeURIComponent(unit):root+'/map'
}
function sessionPath(id,suffix=''){return '/training/rounds/'+encodeURIComponent(id)+suffix}
function matchesUnit(round,request){
  return request.source==='unit' && round.source==='unit' && request.game===round.game &&
    request.book_id===round.book_id && request.unit_id===round.unit_id &&
    (request.game==='G09' || (request.count===round.count && request.difficulty===round.difficulty))
}
async function start(payload){
  try{return await api.post('/training/rounds',payload)}
  catch(e){
    if(e.network){
      const home=await api.get('/training/home')
      if(home.active && matchesUnit(home.active,payload)){
        if(await confirm('发现已保存的挑战','开局响应未送达，是否恢复当前已保存的对局？','恢复挑战'))return home.active
        return null
      }
      throw new Error('开局尚未确认，请重试。')
    }
    if(e.code==='CONFIRM_COUNT'){
      if(await confirm('调整本局词量','本玩法当前可练 '+e.actual_count+' 词，使用这些词开始吗？','确认开局'))
        return start({...payload,confirmed_count:e.actual_count})
      return null
    }
    if(e.code==='ACTIVE_ROUND'){
      const previous=await api.get(sessionPath(e.round_id))
      if(matchesUnit(previous,payload))return previous
      const oldName=games.find(g=>g.id===previous.game)?.name||'教材挑战'
      const newName=games.find(g=>g.id===payload.game)?.name||
        ({review:'今日复测',repeat:'重练本组',continue:'继续练习',mistakes:'本局错词'})[payload.source]
      const finished=previous.state==='pending'
      if(!await confirmSwitch(oldName,newName,finished))return null
      await api.post(sessionPath(previous.id,finished?'/settle':'/abandon'))
      return start(payload)
    }
    throw e
  }
}
module.exports={games,ability,url,path,sessionPath,start}
