const training=require('./training')
const {modeName}=require('./modes')
function meter(done,total,label){
  if(!Number.isFinite(done)||!Number.isFinite(total)||total<=0)return null
  done=Math.min(total,Math.max(0,done))
  return {done,total,label,percent:Math.floor(100*done/total),remaining:total-done}
}
function learningEntry({hub,active,source,book,unit,learningProgress}){
  if(hub?.active?.game==='word-match'){
    const round=hub.active,game=training.games.find(g=>g.id===round.game)
    return {action:'training',title:'继续上次学习',detail:game?.name||'动物挑战',
      note:'已完成 '+(round.score?.completed||0)+' / '+round.actual_count+' 题',progress:meter(round.score?.completed,round.actual_count,'题'),label:'继续学习'}
  }
  if(active)return {action:'round',title:'继续上次学习',detail:modeName(active.mode),
    note:'已完成 '+(active.done||0)+' / '+active.total+' 题',progress:meter(active.done,active.total,'题'),label:'继续学习'}
  if(source)return {action:source.word_count===0?'material':'dictionary',title:source.word_count===0?'换一本词书，再出发':'开始今天的学习',
    detail:source.title_zh,note:source.word_count===0?'这本词书暂时还没有词条。':'从熟悉一个新单词开始。',label:source.word_count===0?'选择词书':'练习词卡'}
  if(book)return {action:'textbook',title:'开始今天的学习',detail:unit?.name||'选择一个学习单元',note:learningProgress?.hint||'和动物伙伴一起，听说读写。',progress:meter(learningProgress?.mastered,learningProgress?.total,'词'),label:unit?'进入当前单元':'选择学习单元'}
  return {action:'material',title:'装好书包，就出发',detail:'选一本正在学的教材或词书',note:'从课堂里的单词，走进动物伙伴的世界。',label:'选择学习教材'}
}
module.exports={learningEntry}
