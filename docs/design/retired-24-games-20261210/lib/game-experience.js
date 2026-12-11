const {games}=require('./training')
const cheers={H01:'这一站的声音，认准啦！',H02:'口令对上了，包裹找到码头！',H03:'节拍找准啦，森林鼓回应了！',H04:'声音词块找到了，浮标就位！',H05:'工具放对啦，河狸点点头！',S01:'认真对比声音，又进步一小步！',S02:'口令确认了，宝柜回应啦！',S03:'路线说清楚了，电台收到！',S04:'描述确认了，谜箱揭开啦！',R01:'配对成功，仓鼠收好一枚橡果！',R02:'篮盖揭开，这个词想起来啦！',R03:'反义搭档找到啦，竹林亮一步！',R04:'原形找到啦，留下新的线索！',R05:'词义和证据对上了，结案！',R06:'两处用法分清啦，狐狸认可！',R07:'改写线索对上了，足迹更清楚！',R08:'词缀和词义对上啦，点亮一格！',R09:'三层意义排对了，通道接通！',W01:'字母归位，矿道通了一段！',W02:'听清也写对了，密报收好！',W03:'搭配对上啦，蛛网连好了！',W04:'词块归位，螃蟹准备开船啦！',W05:'信鸽收到任务句，出发送信！',W06:'表达更清楚了，改稿完成一步！'}
function completed(round){return Math.min(round.actual_count||0,Math.max(0,round.score?.completed??round.board?.path_progress??(round.items||[]).filter(item=>item.completed).length))}
function experienceFor(round,feedback,before){
  const total=round.actual_count||0,done=completed(round),remaining=Math.max(0,total-done)
  const animal=games.find(game=>game.id===round.game)?.character||'小得'
  const corrected=(round.items||[]).filter(item=>item.first==='incorrect'&&item.completed).length
  const previous=before?completed(before):done
  const verdict=feedback?.verdict
  const rescued=before&&(round.items||[]).some(item=>item.first==='incorrect'&&item.completed&&(before.items||[]).some(old=>old.form_id===item.form_id&&!old.completed))
  let heading=animal+'陪你一起，慢慢想就好',tone='calm'
  let detail=total>1&&remaining===1?'最后一题，按自己的节奏完成。':done?'已完成 '+done+' / '+total+' 题 · 还剩 '+remaining+' 题':'这一局 '+total+' 题，从第一小步开始'
  if(verdict==='correct'){tone='bright';heading=rescued?'再想一次，你把它纠正好啦！':cheers[round.game]}
  if(verdict==='incorrect'){tone='retry';heading='换个角度想想，我陪你再试一次';detail=round.board?round.game==='R03'?'看看两个词是否表示相反的意思。':'先看清英文，再找对应的词义。':round.game[0]==='H'?'可以再听一次原声，修改刚才的答案。':'可以修改刚才的答案，再试一次。'}
  if(verdict==='stage_completed')heading='这一段完成啦，接着看下一步'
  if(verdict==='completed')heading='这次认真的练习，已经收好啦'
  if(verdict==='pending_review'){heading='你的表达已收到，等待确认';detail='待确认的作答不会直接算作答错。'}
  if(verdict==='unjudged'){heading='这次暂时没有判定，再试也没关系';detail='已有进度仍保留，可以重试或按提示继续。'}
  if(verdict==='revealed'){heading='一起看懂这一步，再向前走';detail='这次使用了解析，接下来试试独立回忆。'}
  const slots=Math.min(5,total)
  const result=round.result||{}
  return {animal,done,total,remaining,heading,detail,tone,corrected,
    percent:total?Math.round(done/total*100):0,
    trail:Array.from({length:slots},(_,id)=>{
      const target=Math.ceil((id+1)*total/slots)
      return {id,done:done>=target,justDone:!!before&&previous<target&&done>=target}
    }),
    milestone:before&&round.state==='active'&&total>=4&&previous<Math.ceil(total/2)&&done>=Math.ceil(total/2)?'小目标达成 · 这一局已过半':'',
    resultTitle:result.game_completed?'和'+animal+'完成了一场小冒险':'这次努力，已经记下',
    reflection:corrected?'其中 '+corrected+' 道题，是你再想一次后完成的。':round.scoring==='completion'?'认真开口、回听自己的声音，就是这次的收获。':result.pending_review?'部分表达还在等待确认，已完成的练习会保留。':'今天留下学习足迹，下次再回来验证记忆。'}
}
module.exports={experienceFor}
