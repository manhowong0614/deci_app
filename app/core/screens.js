const {day,dateOf,shift,pad,canonical,report}=require('./study')
const {kit,children}=require('./ui')
const bookshelf=require('./bookshelf')
const typography=require('../lib/typography')
const {soundParts}=require('./catalog')
const {sharedEnd}=require('./learning')
const lesson=require('./lesson-ui')
const {progress}=require('./training')
const games=require('../lib/published-games')
const presets=['快速认词','标准学习','全面掌握']
const names=['','','词库','教材详情','学习计划','新词学习','词条详情','组内回忆','组内回忆','复习计划','今日复习','今日复习','语境强化','本组完成','','学习记录','词汇档案','','词库','词条详情','我的笔记','个人词单','错词本','选词练习','自由学习','专项训练','听音辨义','模拟听写','拼写订正','自然拼读','口语跟读','看义拼写','词组练习','考前强化','我的计划','单元测试','测试小结','','学习报告','学习设置','家长中心','账户与服务','消息中心','娱乐模式','娱乐模式','','','复习安排','切换词书','学习字体']
const short=d=>d.slice(5).replace('-','/')
const dateLabel=d=>Number(d.slice(5,7))+' 月 '+Number(d.slice(-2))+' 日'
const range=n=>Array.from({length:n},(_,i)=>i)
const weekdays=[...'一二三四五六日']
// Keep the course meaning first. Group the remaining examples with their senses,
// including entries whose sentence has no sense number.
function sounds(parts,{v,mut}){
  return parts.length>1&&v('sounds',parts.map(x=>
    v('soundPart',[v('letterPart',x.letter),mut(x.sound?'/'+x.sound+'/':'不发音')])))
}
function usage(w,{v,line,meaning,sentence,pair,ic},quick){
  const entries=w.entries||[],examples=w.examples||[]
  const primary=entries.find(m=>m.zh===w.zh&&m.pos===w.pos)||entries.find(m=>m.zh===w.zh)
  const meanings=[{zh:w.zh,number:primary?.number,pos:primary?.pos||w.pos},
    ...entries.filter(m=>m.zh&&m!==primary)]
  const seen=new Set(),used=new Set(),blocks=[]
  const shown=new Set()
  function example(e,index){
    if(!e?.en)return []
    const key=[e.en,e.zh].join('|')
    if(used.has(key))return []
    used.add(key)
    if(quick&&e.number!=null&&shown.has(e.number))return []
    shown.add(e.number)
    const play=e.audio?(index==null?'example':'example:'+index):null
    const source=[e.source,e.page>0?'第 '+e.page+' 页':''].filter(Boolean).join(' · ')
    return [v('context',[
      (source||play)&&v('origin',[source,play&&ic('sound',16,'key')]),
      sentence({...e,audio:null,sharedEnd:quick?0:sharedEnd(e,examples,w.en)},w.en)
    ],play)]
  }
  meanings.forEach((m,i)=>{
    const key=[m.pos,m.zh].join('|')
    const extra=i>0&&(m.audio&&m.audio!==w.audio||m.ipa&&m.ipa!==w.ipa)
    const lines=seen.has(key)?[]:[meaning(m)]
    if(extra)lines.push(v('senseSound',[m.ipa&&'/'+m.ipa.replace(/^\/|\/$/g,'')+'/',
      m.audio&&ic('sound',16,'key')],m.audio?'senseSound:'+entries.indexOf(m):null))
    seen.add(key)
    if(!i&&w.example)lines.push(...example(w.example))
    examples.forEach((e,j)=>{
      if(m.number!=null&&e.number===m.number)lines.push(...example(e,j))
    })
    if(lines.length)blocks.push(line(lines))
  })
  examples.forEach((e,i)=>blocks.push(...example(e,i)))
  if(!quick&&w.learning){
    const rows=[...(w.learning.forms||[]),...(w.learning.usage||[])]
    if(rows.length)blocks.push(line(rows.map(r=>v('pair',[v('small',r.label),r.text]))))
  }
  for(const [label,list,action] of [['常用搭配',w.phrases||[],'phraseClip'],['相关词',w.family||[],'relativeClip']]){
    const rows=[]
    list.forEach(([en,zh,audio],i)=>{
      const key=[en,zh].join('|')
      if(!en||seen.has(key))return
      seen.add(key)
      rows.push(audio?v('phraseAudio',[pair(en,zh),ic('sound',15,'key')],action+':'+i):pair(en,zh))
    })
    if(rows.length)blocks.push(line([v('usageLabel',label),rows]))
  }
  return blocks
}
function render(p,night){
  const ui=kit(night,p.failedCovers)
  const {v,ic,mark,space,pad:wrap,flex,mid,k,gold,mut,note,bt,card,line,en,label,title,header,buttons,actions,tabs,row,rows,stats,bar,track,dots,seg,check,choice,grid,cover,book,search,cols,wave,sound,term,pair,sentence,meaning,toggle}=ui
  const {state:s,plan:t,view:id,focus:w,group:g,quiz:q,me,lists}=p
  const b=s.book,u=b?.units.find(x=>x.id===p.unitWords[0]?.unit)||b?.units[s.unit],today=day()
  const name=me?.nickname||'同学'
  const memo=w&&s.words[canonical(w)]
  const wordhead=txt=>bt(k(txt),ic((memo?.saved??w.saved)?'saved':'save',20,'ink','save'))
  const active=b&&book(b,(b.group||'词书')+' · 已学 '+p.learned+' / '+p.words.length+' 词',100*p.learned/p.words.length)
  const due=d=>lists.learned.filter(x=>x.next===d&&!s.paused[x.book]).length
  const counts=report(s)
  const input={c:'dc-input',field:'answer',hint:'输入英文',value:p.answer||''}
  const portion=(list,fn)=>list.slice(p.offset,p.offset+p.limit).map((x,i)=>fn(x,i+p.offset))
  const words=(list,act='word')=>list.length?rows(portion(list,(x,i)=>[act+':'+i,en(x.en),x.zh]),true):note('这里暂时没有单词。')
  const more=n=>n>p.limit&&v('between pad',[
    p.offset?v('pill','上一页','prev'):v('empty'),mut((p.offset+1)+' – '+Math.min(n,p.offset+p.limit)+' / '+n),
    n>p.offset+p.limit?v('pill','下一页','more'):v('empty')])
  const details=()=>[meaning(w),sentence(w.example,w.en)]
  const correct=q?.answers.filter(a=>a.ok).length
  const subtitle=()=>track(q.i+1,q.items.length,'进度')
  const quote=()=>p.scene&&v('verse',[
    v('verseEn',p.scene.quote_en),
    v('verseLine',[v('verseZh',p.scene.quote),
      v('byline','— '+(p.scene.author||'《'+p.scene.work+'》'))])
  ])
  function page(){
    switch(id){
    case 1:case 46:{
      const session=s.session
      const current=session?.items[session.index]||t.review[0]||(s.inlinePractice?t.fresh:t.unread)[0]
      const action=session?'resume':current||t.total?'continue':2
      const reviewing=session?session.mode==='review':t.review.length>0
      const caption=session&&s.inlinePractice?names[session.phase]+' · '+progress(session).join(' / ')
        :!current?'今日完成':reviewing?'今日复习':t.fresh.length?'今日新词':'继续阅读'
      const word=current?.en||String(t.done)
      const buttonText=!current?(t.total?'今日小结':'选择教材'):session||t.done?'继续学习':'开始学习'
      return [
        v('course',[v('courseLink',[cover(b),v('trim',[v('h3',b.title),mut(b.group)])],3),ic('tune',20,'ink',4)]),
        v('focusWord',[v('spot'+(word.length>12?' compact':word.length>8?' medium':''),word),mut(caption),quote()],action),
        stats([[t.fresh.length,'待学习',session&&s.inlinePractice?'resume':'new'],
          [t.review.length,'待复习',!s.inlinePractice&&t.review.length?'review':9]],'home'),
        buttons([action,[mark(22,true),buttonText]]),tabs(1)]
    }
    case 3:{
      const {book:x,words:all}=p.candidate
      const learned=all.filter(z=>s.words[canonical(z)]?.learned).length
      return [title('选择学习起点'),book(x,'已学 '+learned+' / '+all.length+' 词',100*learned/all.length,2),
        label('单元目录','自由选词','unitWords'),rows(portion(x.units,(unit,i)=>{
          const group=all.filter(z=>z.unit===unit.id),n=group.filter(z=>s.words[canonical(z)]?.learned).length
          return ['unit:'+i,i===p.start?gold(en(unit.name)):en(unit.name),i===p.start?gold('已选起点'):n===group.length?'已学完':n+' / '+group.length+' 词']
        })),more(x.units.length),actions([4,'从 '+x.units[p.start].name+' 开始'])]
    }
    case 4:
      return [title('每天学多少？'),card([bt('每日新词',flex([ic('minus',16,'ink','minus'),v('b',p.goal+' 词'),ic('plus',16,'ink','plus')])),s.inlinePractice&&line(bt('每组词数','5 词')),line(bt('今日复习',s.limit+' 词'),47)]),
        label('学习方式','更多设置',39),s.inlinePractice?[
          presets.map((x,i)=>choice('preset:'+i,x,['核心词义与快速回忆','例句、搭配、主动回忆与听辨','增加听写、拼写和语境练习'][i],p.preset===i)),
          note('调整从下一组生效，保留已有学习记录。')]:row(39,'单词阅读','','book'),
        actions(['plan','保存计划'])]
    case 5:{
      const body=g.drill||g.reading&&w.usage?lesson.usagePanel(p,ui):[
        w.reading&&note(w.reading),g.preset>0&&sounds(soundParts(w,p.phonics),ui),
        usage(w,ui,g.preset===0),v('noteOnly',ic('pen',18,'muted',20))]
      const last=g.reading&&t.review.length+t.unread.length<=1
      return [v('wordCard',[term(w),body]),space,v('actions',[v('btn dark',last?'完成':'下一词','next')])]
    }
    case 6:{
      const items=(p.family?w.family:w.phrases)||[]
      return [v('padTop',wordhead(b?.title||'释义')),wrap(term(w)),seg([['常用搭配','related:0'],['词族','related:1'],['学习记录',16]],p.family),
        items.slice(0,4).map(x=>pair(...x)),!items.length&&mut('此词条暂无相关用法。'),card([bt('例句',w.example?.audio&&ic('sound',18,'ink','example')),details()],'pad'),
        label('关联词'),(w.family||[]).slice(0,2).map(x=>pair(...x)),row(20,'我的笔记',memo?.note?'查看':'添加','edit'),actions(['back','返回'])]
    }
    case 7:case 8:case 10:case 11:{
      if(g.drill)return lesson.practice(p,ui,input)
      const show=id===8||id===11,cue=p.cue,attempt=g.attempt
      const head=wordhead((g.index+1)+' / '+g.items.length)
      if(!show){
        const cueBody=cue.type==='word'?
          v('center recall',[term(w),v('mid gold reveal',[ic('spark',24,'key'),note(cue.title)],'reveal')]):
          [v('questionLabel',cue.title),
            cue.type==='listen'?sound():cue.type==='spell'?mid(meaning(w)):sentence(cue),
            v('pad',input)]
        return [card([head,cueBody],'recallCard'),actions(['reveal',cue.skill?'核对答案':'查看释义'])]
      }
      const example=cue.original||w.example
      const correction=attempt?.answer&&bt(mut(attempt.ok?'回答正确':'再看一遍'),v(attempt.ok?'good':'alert',attempt.answer))
      const needsSounds=g.preset>0&&(cue.skill==='拼写'||memo?.last===0||attempt?.answer&&!attempt.ok)
      return [card([head,wrap(term(w)),needsSounds&&sounds(soundParts(w,p.phonics),ui),
        line([meaning(w),cue.term&&cue.term.toLowerCase()!==w.en.toLowerCase()&&mut('原句用词 · '+cue.term)]),
        example&&line([
          v('origin',[[example.source,example.page>0?'第 '+example.page+' 页':''].filter(Boolean).join(' · '),
            example.audio&&ic('sound',16,'key',cue.original?'cueAudio':'example')]),
          sentence(example,w.en,cue.original?'cueAudio':'example')]),
        correction&&line(correction)],'recallCard'),
        actions(['grade:0','忘了'],['grade:1','模糊'],!(attempt?.answer&&!attempt.ok)&&['grade:2','记得'])]
    }
    case 9:{
      const n=t.log.review.length,m=n+t.review.length
      return [title('还有 '+t.review.length+' 词待复习'),card([bt('今天',gold('已复习 '+n+' / '+m+' 词')),bar(m?100*n/m:0),
        line(bt('全部到期',t.due.length+' 词')),note('今天优先复习 '+t.review.length+' 词。另有 '+(t.due.length-t.review.length)+' 词可加练。')]),
        label('未来七天','调整安排',47),cols(range(7).map(i=>i?due(shift(today,i)):t.review.length),range(7).map(i=>i?'日一二三四五六'[(dateOf(today).getDay()+i)%7]:'今天'),0),
        label('本组优先复习'),rows(t.due.slice(0,2).map((x,i)=>['due:'+i,en(x.en),x.next<today?'已逾期':x.last===1?'上次模糊':'今日到期']),true),
        !t.due.length&&mut('暂时没有到期词。'),actions(t.due.length?['review',t.review.length?'开始本组复习':'计划外加练']:['back','返回'])]
    }
    case 13:
      if(g.drill)return lesson.summary(p,ui)
      return [title('这一组学完了'),card([stats([[g.items.length,g.mode==='review'?'本组复习':'本组单词'],[g.results.filter(x=>x.grade===2).length,'记得'],[p.weak.length,'需要巩固']]),line(bt('用时',Math.floor(g.seconds/60)+' 分 '+g.seconds%60+' 秒'))]),
        p.weak.length>0&&[label('再看一遍','错词本',22),words(p.weak,'weak')],
        label(g.mode==='free'?'自由学习':'接下来'),note(g.mode==='free'?'本次练习不影响主计划。':'已按回忆结果安排下一次复习。'),
        g.preset>0&&p.hasRecording&&row('groupQuiz:26','听音辨义','','headphones'),
        g.preset===2&&[p.hasRecording&&row('groupQuiz:27','模拟听写','','edit'),row('groupQuiz:31','看义拼写','','pen'),p.hasContext&&row('groupQuiz:32','搭配与语境','','layers')],
        actions(p.weak.length&&['retryGroup','再练 '+p.weak.length+' 词'],g.mode==='free'?['freeNext',p.remaining?.length?'下一组':'完成练习']:['continue',t.total>t.done?'继续下一组':'今日小结'])]
    case 14:
      return [v('breathe'),v('ring',[mid([v('strong',t.done),mut('/ '+t.total+' 词')]),ic('spark',24,'key')]),
        v('center padTop',[v('h1','今日完成'),note('新学 '+t.log.learn.length+' 词　·　复习 '+t.log.review.length+' 词　·　'+Math.round(t.log.seconds/60)+' 分钟')]),
        dots(s),space,rows([[9,'明日预计复习',due(day(1))+' 词','calendar'],[t.due.length?'review':0,'计划外待复习',t.due.length+' 词','clock']]),actions([15,'查看记录'],[1,'回到今日'])]

    case 15:{
      const d=p.date,base=d.slice(0,8),date=dateOf(base+'01'),month=date.getMonth(),year=date.getFullYear()
      const log=s.days[d],n=(log?.learn.length||0)+(log?.review.length||0)
      return [title(year+' 年 '+(month+1)+' 月'),card([bt('本月学习 '+Object.keys(s.days).filter(x=>x.startsWith(base)).length+' 天',flex([ic('back',16,'ink','month:-1'),ic('next',16,'ink','month:1')])),
        v('calendar',[weekdays.map(x=>v('span',x)),range((date.getDay()+6)%7).map(()=>v('span')),range(new Date(year,month+1,0).getDate()).map(i=>{const key=base+pad(i+1);return v('span '+(key===d?'now':s.days[key]?'hit':''),i+1,'date:'+key)})])]),
        label(dateLabel(d)+'　周'+'日一二三四五六'[dateOf(d).getDay()],'周报',38),stats([[log?.learn.length||0,'新学'],[log?.review.length||0,'复习'],[Math.round((log?.seconds||0)/60),'分钟']]),row(n?'list:date':0,'查看当日词单',n+' 词','library'),actions([38,'查看学习报告'])]
    }
    case 16:
      return [v('padTop',term(w)),pair(w.pos,w.zh),card([bt('掌握程度',gold(!memo?.learned?'尚未学习':memo.familiar||memo.streak>=3?'已掌握':'巩固中')),stats([[memo?.reviews||0,'复习次数'],[memo?.miss||0,'遗忘次数'],[memo?.next?short(memo.next):'—','下次复习']])],'pad'),
        label('能力记录','独立首答'),['认读','听辨','拼写','语境'].map(x=>{const [n,m]=memo?.skills[x]||[0,0];return wrap([bt(x,mut(n+' / '+m+' 次正确')),bar(m?100*n/m:0)])}),
        memo?.errors?.拼写&&note((memo.errors.拼写.corrected?'已订正　':'上次拼写　')+(memo.errors.拼写.answer||'未作答')),row(19,'词条详情','','book'),actions(['solo:31','单练拼写'])]
    case 17:
      return [v('finder',[ic('search',18,'muted'),'搜索英文或中文释义'],18),wrap(active||row(2,'选择我的第一本书','','book')),
        label('我的词单','全部词书',2),rows([['list:learned','已学单词',lists.learned.length,'book'],['list:mastered','已掌握',lists.mastered.length,'check'],[21,'我的收藏',lists.saved.length,'save'],['list:vocab','生词本',lists.vocab.length,'plus'],[22,'错词本',lists.wrong.length,'edit'],['list:notes','我的笔记',lists.notes.length,'pen']],true),
        b&&v('practiceLinks',[v('tool',[ic('layers',17),'自由学习'],23),v('tool',[ic('training',17),'专项训练'],25)]),space,tabs(17)]
    case 18:
      return [title('查单词'),search('term','搜索英文或中文释义',p.term),label('本书命中',b?.title),
        p.hits.length?card([bt(en(p.hits[0].en),ic('next',15)),pair(p.hits[0].pos,p.hits[0].zh),line('其他词义与用法','hit:0')]):mut(p.term?'本书未收录该词。':'输入单词，按搜索键查词。'),
        label('全库结果'),p.results.length?words(p.results,'result'):mut('暂无结果'),more(p.results.length),p.cursor&&p.offset+p.limit>=p.results.length&&row('loadMore','加载更多'),actions(['search','搜索'])]
    case 19:
      return [v('padTop',wordhead('释义')),wrap(term(w)),line([bt(meaning(w),gold(memo?.learned?'已学习':'新词义')),sentence(w.example)]),
        (w.entries||[]).map((m,i)=>{
          if(m.zh===w.zh)return null
          const j=w.examples.findIndex(e=>e.number===m.number)
          return v('card pad',[bt(meaning(m),gold('切换词义')),sentence(w.examples[j],w.en,'example:'+j)],'sense:'+i)
        }),
        row(6,'搭配与词族','','layers'),row(20,'我的笔记',memo?.note?'查看':'添加','pen'),row(16,'学习记录','','calendar'),
        actions(['vocab',memo?.vocab?'移出生词本':'加入生词本'],['single','学习这个词义'])]
    case 20:
      return [title('记下这个用法'),card([bt(en(w.en),ic('pen',19)),details()]),label('我的理解'),card([{field:'note',value:p.note||'',hint:'写下例句、搭配或记忆方法…'},bt(ic('edit',19),mut(dateLabel(today)))]),label('相关词条'),row(19,w.en,'查看例句','book'),actions(['note','保存笔记'])]
    case 21:
      return [title(p.listTitle),seg([['收藏 '+lists.saved.length,'list:saved'],['生词 '+lists.vocab.length,'list:vocab'],['错词 '+lists.wrong.length,22]],['saved','vocab'].indexOf(p.category)),search('filter','在词单中搜索',p.filter),words(p.list),more(p.list.length),note('取消收藏会保留学习记录。'),actions(['selectList','批量选择'],['freeList','自由学习'])]
    case 22:
      return [title(p.list.length+' 个词需要再练'),seg(['全部','认读','听辨','拼写','语境'].map((x,i)=>[x,'error:'+i]),p.errorType),
        rows(portion(p.list,(x,i)=>['word:'+i,en(x.en),Object.keys(x.errors).join(' · '),'',Object.values(x.errors).map(e=>e.answer||'未作答').join(' / ')])),more(p.list.length),
        note(p.list.length?'按上次出错的能力分别练习。':'目前没有需要订正的词。'),actions(['selectList','自己选词'],['wrong','再练错词'])]
    case 23:
      return [title('今天想学什么？'),active,label('选择范围'),rows([['selectUnit','当前单元',p.unitWords.length+' 词','book'],['selectAll','整本词书',p.words.length+' 词','library'],[21,'我的收藏',lists.saved.length+' 词','save'],[22,'错词本',lists.wrong.length+' 词','edit'],['selectAll','自己选词','','tune']]),note('保留主计划，单独保存这次练习进度。'),actions(s.free&&['resumeFree','继续练习'],['selectUnit','选择本单元的词'])]
    case 24:
      return [title(p.scopeName,b?.title),bt(mut('已选择 '+p.selected.size+' 词'),v('gold','全选本页','selectPage')),rows(portion(p.scope,(x,i)=>['pick:'+i,en(x.en),[x.zh,check(p.selected.has(i))]])),more(p.scope.length),line(bt('学习方案',gold(presets[p.freePreset])),'cyclePreset'),actions(!p.fromExam&&['trainSelection','专项训练'],['free',p.fromExam?'确认范围':'学习 '+p.selected.size+' 词'])]
    default:return extras()
    }
  }

  function extras(){
    switch(id){
    case 25:
      return [title('挑一项练习'),bt('练习范围',v('gold',[p.selection?.length?'自选 '+p.selection.length+' 词':u?.name||'选择词单',ic('next',15,'key')],'selectUnit')),
        wrap(grid([['quiz:26','headphones','听音辨义','听发音，选词义'],['quiz:27','edit','模拟听写','听音写出单词'],['quiz:31','pen','看义拼写','看中文，写英文'],[29,'library','自然拼读','拆音与拼合'],['quiz:30','mic','口语跟读','录音与原音对照'],['quiz:32','layers','搭配与语境','选择合适的单词']])),
        row('quiz:35','单元测试','最多 10 题','check'),actions([s.exam?34:33,s.exam?'我的考前计划':'创建考前强化计划'])]
    case 12:case 26:case 32:case 35:
      return [subtitle(),id===26?[v('breathe'),sound(),wave(),label('选择你听到的词义')]:
        id===35?[title('选出正确的词义'),card([v('big',w.en),w.example&&v('example',w.example.en)])]:
        [title(p.prompt.index!=null?'补全搭配':'补全原句'),card([sentence(p.prompt)])],
        p.options.map((x,i)=>v('choice'+(i===p.option?' selected':''),[v('letter','ABCD'[i]),x,check(i===p.option)],'option:'+i)),
        actions(['endQuiz','结束练习'],['submit',q.i+1===q.items.length?'交卷并查看结果':'确认答案'])]
    case 27:case 31:
      return [subtitle(),space,id===27?[sound(),wave()]:mid([w.pos&&k(w.pos),v('h1',w.zh),p.prompt&&note(p.prompt.en)]),space,
        card([input,line(bt('逐词订正',p.hint?gold(w.en[0]+'…'):gold('提示')),'hint')]),
        note(id===27?'不确定时可以再听一遍，或查看答案。':'根据中文和例句，补全英文单词。'),actions(['skip','查看答案'],['submit','提交拼写'])]
    case 28:
      return [subtitle(),title('再看一遍拼写'),card([mut('你的拼写'),v('h1 alert',q.answers[q.i].answer||'未作答'),line([mut('正确拼写'),v('big good',w.en)]),mut(w.zh)]),
        w.example&&[label('放进句子里'),sentence(w.example,w.en)],note('首答已记入拼写记录，认读进度不变。'),p.retry&&input,actions(['advance','下一步'],[p.retry?'resubmit':'retry',p.retry?'检查拼写':'再拼一次'])]
    case 29:{
      const matches=p.soundWords
      const current=matches[p.offset]
      if(!current)return [space,mid(mut(p.fetchingSounds?'正在读取教材拼读':'当前选词暂无可用拼读')),actions(['back','返回'])]
      return [card([bt(mut((p.offset+1)+' / '+matches.length),ic('sound',20,'key','readPart')),
        v('big pad',current.en),mut('/'+current.ipa.replace(/^\/|\/$/g,'')+'/'),
        sounds(soundParts(current,p.phonics),ui),line(meaning(current))],'wordCard'),
        actions(['phonicsBook','全册拼读'],matches.length>1?['nextPart','下一词']:['back','完成'])]
    }
    case 30:
      return [subtitle(),v('breathe'),mid([term(w),note(w.example?.en||w.zh)]),v('breathe'),card([v('between',['示范发音',ic('play',17)],'sound'),wave(),line(bt('我的录音',mut(p.recording?'录制中':p.clip?'回听　▶':'待录制')),'replay'),wave()]),
        note('听听自己的发音和原音有什么不同。录音仅用于本次回听。'),actions(['record',[ic(p.recording?'stop':'mic',18),p.recording?'停止录制':p.clip?'重新录制':'开始录制']],['advance',q.i+1===q.items.length?'完成跟读':'下一词'])]
    case 33:
      return [title('准备下次听写'),active,label('计划范围','调整词单','examSelect'),
        v('row',[ic('calendar'),v('trim','考试日期'),{field:null,date:p.examDate,start:day()}]),rows([['examSelect','考试内容',p.training.length+' 词','book'],['minutes','每日可用时间',p.minutes+' 分钟','clock'],[0,'目标','独立拼写','medal']]),
        note('优先安排拼错的词和最近遗忘的词。'),actions(['exam','生成强化计划'])]
    case 34:{
      const exam=s.exam,days=Math.round((dateOf(exam.date)-dateOf(today))/86400000)
      return [title(days>0?'还有 '+days+' 天':days===0?'今天考试':'计划已结束',short(exam.start)+' – '+short(exam.date)),
        card([gold('今天'),v('h2 pad',p.stage.title),note('优先复习需要巩固的词，再检查其他单词。'),line(bt('抽测 '+p.examItems.length+' 词','约 '+exam.minutes+' 分钟'))]),
        label('接下来','调整计划',33),rows(range(Math.max(0,Math.min(5,days))).map(i=>[0,dateLabel(day(i+1)),p.examStage(day(i+1)).title])),actions(['examQuiz','开始练习'])]
    }
    case 36:{
      const m=q.answers.length,ratio=m?Math.round(correct*100/m):0
      return [title('独立答对 '+correct+' 题'),card([stats([[m,'共计题数'],[correct,'独立答对'],[m-correct,'需要订正']]),line(bt('独立首答正确率',ratio+'%')),bar(ratio)]),
        label('错题回看','错词本',22),rows(q.answers.map((x,i)=>x.ok?null:['miss:'+i,en(q.items[i].en),q.items[i].zh,'','你的答案　'+(x.answer||'未作答')]).filter(Boolean)),
        note('计分只看第一次独立作答。订正结果单独保留。'),actions([1,'回到今日'],m>correct?['retryQuiz','只练错题']:[25,'专项训练'])]
    }
    case 37:
      return [bt(title(name),v('avatar',mark(42))),
        card([stats([[lists.learned.length,'已学词汇',17],[Object.keys(s.days).length,'学习天数',15],[counts.learned,'本周新词',38]]),dots(s)]),
        wrap(rows([[15,'学习记录','日历','calendar'],[38,'学习报告','本周','trend'],[39,'学习设置',s.inlinePractice?presets[s.preset]:'单词阅读','tune'],[40,'家长中心','','family'],[41,'账户与会员',me?'':'登录','medal'],[42,'消息中心',p.unread||'','mail'],[43,'娱乐模式',games.games.length+' 款游戏','game']],true)),space,tabs(37)]
    case 38:
      return [title(dateLabel(counts.dates[0])+' — '+dateLabel(today)),
        card([bt('每日学习词数',mut('新学与复习')),cols(counts.counts,weekdays,counts.dates.indexOf(today)),line(stats([[counts.learned,'新学词数'],[counts.review,'复习词次'],[counts.minutes,'分钟']]))]),
        label('独立首答表现','正确 / 作答'),rows(['认读','听辨','拼写','语境'].map((x,i)=>[['quiz:35','quiz:26','quiz:31','quiz:32'][i],x,(counts.skills[x]||[0,0]).join(' / ')]),true),actions(['quiz:31','开始拼写巩固'])]
    case 39:{
      const {chinese,english}=typography.pair(s)
      return [wrap(card(rows([[4,'学习方式',s.inlinePractice?presets[s.preset]:'单词阅读'],[4,'每日新词',s.goal+' 词']],true))),
        label('发音与学习'),rows([['speed','跟读语速',s.speed+'×'],['toggle:auto','单词自动发音',toggle(s.auto)],['toggle:example','例句自动发音',toggle(s.example)],['toggle:inlinePractice','学习时穿插练习',toggle(s.inlinePractice)],['toggle:recall','自由学习时主动回忆',toggle(s.recall)]],true),
        label('外观与提醒'),rows([[49,'学习字体',chinese.name+' · '+english.name],['theme','日夜主题',{day:'晨雾暖金',night:'墨夜浅金',system:'自动'}[s.theme]],['settings','学习提醒与账户','更多设置']],true),
        actions(['back','保存设置'])]
    }
    case 49:{
      const current=w||t.fresh[0]||t.review[0]||p.words[0]
      const fonts=typography.pair(s)
      const preview=current?.example?sentence({...current.example,audio:null},current.en)
        :current?meaning(current):fonts.chinese.name
      const options=(list,key)=>v('typeOptions',list.map((x,i)=>
        v('typeOption'+(x===(key==='fontZh'?fonts.chinese:fonts.english)?' chosen':''),x.name,key+':'+i)))
      return [wrap(card([v('big',current?.en||fonts.english.name),line(preview)],'typeSample')),
        label('中文'),options(typography.zh,'fontZh'),label('英文'),options(typography.en,'fontEn'),
        actions(['fontReset','恢复默认'],['back','完成'])]
    }
    case 40:
      return [title('一起看进步'),card([bt(flex([ic('person',20),name]),gold('本周')),line(stats([[counts.counts.filter(Boolean).length,'本周天数'],[counts.learned,'新学单词'],[counts.review,'复习词次']]))]),
        label('本周建议'),note(lists.wrong.length?'一起练习 '+lists.wrong.slice(0,3).map(x=>x.en).join('、')+'，再用自己的话造句。':'一起读一句新学的英文，再试着遮住中文说出词义。'),
        rows([[38,'查看本周报告','','trend'],[4,'协商学习目标',s.goal+' 词 / 天','calendar'],['family','关联与解除','','family']]),note('关联需要双方确认。新版报告保存在当前设备。'),actions([37,'返回我的'])]
    case 41:{
      const days=Math.max(0,Math.ceil(((me.member_until||0)-me.server_time)/86400))
      return [title(name+' 的账户'),card([bt('会员',ic('medal',22,'key')),v('h2 pad',days?'会员剩余 '+days+' 天':'普通账户'),line(row('member','查看会员权益'))]),
        label('账户服务'),rows([['profile','个人资料与服务','','person'],['orders','家庭订单','','bag'],['account','反馈与帮助','','mail'],['legacy','旧版学习记录','','book'],['legacyReview','旧版复习计划','','repeat'],['settings','账户与隐私','','tune']]),actions([37,'返回我的'])]
    }
    case 42:
      return [title(p.unread+' 条未读'),seg([['全部','inbox:0'],['学习提醒','inbox:1'],['家庭','inbox:2']],p.inboxType),
        p.messages.map((x,i)=>v('card pad',[bt(k(x.date),ic(x.unread?'mail':'clock',17)),v('h3 pad',x.title),note(x.detail),x.unread&&line(gold('标为已读'))],'read:'+i)),
        !p.messages.length&&note('暂时没有消息。'),row('messages','查看全部消息与操作'),actions([37,'返回我的'])]
    case 43:
      return [title('课后时光'),grid(games.groups.map((x,i)=>['games:'+i,['book','headphones','edit','mic','layers','pen'][i],x.label+' · '+x.games.length,x.games[0].name])),
        rows([['station','伙伴与同桌 PK','','family'],['garden','小得农场','','sun'],['mall','金币与道具','','bag'],['classic','更多活动','','game']],true),note('娱乐成绩单独保存，不影响学习计划。')]
    case 44:
      return [title('选择游戏词单'),card([bt(ic('game',30),gold(p.gameGroup.label+'游戏')),v('h2 pad',p.game.name),row('changeGame','切换游戏',p.gameGroup.games.length+' 款')]),
        label('词汇来源'),b&&choice('source:0','当前教材',b.title,p.source===0),choice('source:1','游戏内选书','按该游戏已发布的内容选择',p.source===1),
        note('本局不会改变单词的下次复习时间。'),actions(['back','换个游戏'],['play','开始游戏'])]
    case 45:
      return [space,mid([mark(72),v('h1','得词'),quote()]),space,
        card([row(2,'同步教材','','book'),row('shelf:1','词汇书','','library'),v('row last',[ic('search',18),'查词'],18)]),space]
    case 47:
      return [title('分几天完成？'),card([bt('到期复习',gold('共 '+t.due.length+' 词')),stats([[Math.min(t.due.length,p.batch),'今天安排'],[Math.max(0,t.due.length-p.batch),'其余待复习']]),line(bt('预计用时',Math.min(t.due.length,p.batch)+' 分钟'))]),
        label('选择安排'),[15,10,5].map(n=>choice('batch:'+n,Math.max(1,Math.ceil(t.due.length/n))+' 天完成','每天安排 '+n+' 个复习词',n===p.batch)),note('优先复习逾期词，剩余部分留到下一天。'),actions(['back','返回'],['batchPlan','按此计划开始'])]
    case 48:{
      const x=p.candidate
      return [title('保留已学内容'),card([flex([cover(x.book),v('trim',[v('h2',x.book.title),mut(x.book.group)])]),line(bt('可继承的相同词义',x.words.filter(y=>s.words[canonical(y)]?.learned).length+' 个'))]),
        label('新书词义'),rows(x.words.slice(0,3).map(y=>[0,en(y.en),s.words[canonical(y)]?.learned?'保留进度':'单独学习','',y.zh])),
        line(bt('继续复习原词书',toggle(p.keep)),'keep'),note('原书进度保留在书架。切回原书时可重新开启复习。'),actions(['back','取消'],[3,'确认并设计划'])]
    }
    }
  }
  if(id===2)return children(bookshelf.render(p,ui,portion,more))
  const study=id===5||g?.drill&&[7,8,10,11].includes(id)
  return children([study?lesson.header(p,ui):header(names[id]),page()])
}
module.exports={render}
