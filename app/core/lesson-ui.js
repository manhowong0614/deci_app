const {modes,progress}=require('./training')
const {canonical}=require('./study')
function header(p,ui){
  const {v,ic}=ui,{group:g,focus:w}=p
  const saved=p.state.words[canonical(w)]?.saved??w.saved
  const learning=p.view===5
  const number=g.reading?'':progress(g).join(' / ')
  return v('top studyTop',[
    {...v('goBack',[ic('back',21),number],'back'),label:number?'返回，'+number:'返回'},
    learning&&v('studyIcons',[ic(saved?'saved':'save',21,saved?'key':'muted','save'),
      {...v('fontLink','Aa',49),label:'学习字体'},
      {...v('familiar','熟','known'),label:'标记为已掌握'},
      ic('calendar',19,'muted',16)])])
}
function usagePanel(p,ui){
  const {focus:w,group:g}=p,{v,ic,meaning,pair,sentence,mut}=ui
  const u=w.usage
  const tabs=[],list=(name,rows)=>{if(rows.length)tabs.push([name,rows])}
  if(g.preset){
    const formRows=[...w.learning.forms,...w.learning.usage].map(r=>pair(r.text,r.label))
    const hint=u.pitfalls?.find(r=>r.example_id===w.example?.id)?.reason
    if(formRows.length&&hint)formRows.push(v('tipText',hint))
    list('词形',formRows)
    list('词组搭配',w.phrases.map(r=>pair(...r)))
    const tips=[...(u.patterns||[]).map(r=>r.pattern),...(u.grammar||[]).map(r=>r.rule),
      ...(u.pitfalls||[]).map(r=>r.reason).filter(x=>!formRows.length||x!==hint),...(u.confusables||[]).map(r=>r.distinction)]
    list('用法',[...new Set(tips.filter(Boolean))].map(x=>v('tipText',x)))
    list('词族',w.family.map(r=>pair(...r)))
  }
  const selected=tabs[p.usageTab]?p.usageTab:0
  const examples=w.examples.filter(x=>x!==w.example)
  if(w.example)examples.unshift(w.example)
  const n=p.exampleAt||0
  const passage=e=>{
    if(!e)return null
    const play=e.audio?'example:'+w.examples.indexOf(e):null
    return v('frost passage',[
      sentence(e,w.en,play),
      v('sourceRow',[
        v('muted',[e.source,e.page?'第 '+e.page+' 页':''].filter(Boolean).join(' · ')),
        !g.reading&&examples.length>1&&v('exampleTurn',[(n+1)+' / '+examples.length,ic('next',13)],'exampleAt:'+((n+1)%examples.length)),
        play&&ic('sound',19,'muted',play)])])
  }
  const parts=w.parts||[]
  const core=[
    v('coreSense',meaning(w)),
    g.preset>0&&parts.length>1&&v('soundStrip',parts.map(x=>v('segmentPart',[x.letter,mut(x.sound?'/'+x.sound+'/':'不发音')])))]
  if(g.reading){
    // Keep the textbook example and usage together, with further examples below.
    const pen=ic('pen',18,'muted',20)
    const usage=tabs.map(([name,rows],i)=>v('frost readingUsage',[
      v('between',[v('usageLabel',name),i===0&&pen]),rows]))
    return [...core,passage(examples[0]),usage.length?usage:v('noteOnly',pen),...examples.slice(1).map(passage)]
  }
  return [...core,passage(examples[n]),
    tabs.length?v('frost extend',[v('extendRows',tabs[selected][1]),
      v('switchRow',[v('usageSwitch',tabs.map(([name],i)=>v('switchItem'+(i===selected?' chosen':''),name,'usageTab:'+i))),
        ic('pen',18,'muted',20)])]):v('noteOnly',ic('pen',18,'muted',20))]
}
function practice(p,ui,input){
  const {v,ic,space,actions,mut,term,sentence}=ui
  const {focus:w,group:g,cue:t}=p
  const a=g.attempt
  const title=modes[t.mode]
  if(!a){
    const pending=g.drill.pending
    const body=t.audio?
      v('listenBtn',[ic('sound',34,'ink'),mut('点击重听')],'cuePlay'):
      [t.lemma&&v('lemma',t.lemma),t.line&&v('taskLine',t.line),t.cue&&v(t.line?'taskHint':'taskLine',t.cue)]
    return [space,v('recallCard prompt',[v('modeTag',title),body,
      pending?v('taskLine',pending.text):t.choices?v('answers',t.choices.map((s,i)=>v('option',s,'drillPick:'+i))):v('pad',input)]),
      actions(!pending&&['drillSkip','想不起来'],(!t.choices||pending)&&['reveal',pending?'重试提交':'确认'])]
  }
  const example=w.examples.find(e=>e.id===t.source_id)
  const play=example?.audio?'example:'+w.examples.indexOf(example):null
  const correct=a.expected||''
  const restored=correct&&t.line?.includes('____')?t.line.replace('____',()=>correct):''
  const line=example?.en||restored
  let explanation=a.explanation||''
  if(example?.zh&&explanation.endsWith(example.zh))explanation=explanation.slice(0,-example.zh.length).trim()
  if(explanation===line||explanation===w.zh)explanation=''
  const parts=w.parts||[]
  return [v('wordCard feedback',[
    v('modeTag',a.ok?'答对了':a.answer?'再看一眼':'一起读一遍'),
    term(w),v('coreSense',ui.meaning(w)),
    v('frost',[
      line&&sentence({en:line,form:correct||example?.form,zh:example?.zh,audio:example?.audio},w.en,play),
      !line&&correct&&correct!==w.en&&v('lemma',correct),
      !a.ok&&a.skill==='拼写'&&parts.length>1&&v('soundStrip',parts.map(x=>
        v('segmentPart',[x.letter,mut(x.sound?'/'+x.sound+'/':'不发音')]))),
      a.answer&&!a.ok&&v('missText','你的答案　'+a.answer),
      explanation&&v('tipText',explanation),
      play&&v('noteOnly',ic('sound',19,'muted',play)),
      !line&&!a.answer&&mut('本题已跳过')])
  ]),space,v('actions',[v('btn dark','继续','drillContinue')])]
}
function summary(p,ui){
  const {v,title,card,stats,rows,actions,mut,space}=ui
  const g=p.group,r=g.drill
  const answers=g.results.filter(x=>x.attempt),weak=answers.filter(x=>!x.attempt.ok)
  const extra=r.extra
  const challenge=!extra&&!weak.length&&answers.some(x=>{
    const rec=p.drills[x.index]
    return rec.t?.choices&&rec.tasks.some(t=>t.mode==='inflection'&&t.source_id===rec.t.source_id)
  })
  const list=g.items.map((w,i)=>{
    const first=g.results.find(x=>x.index===i),again=extra?.find(x=>x.index===i)
    const status=again?again.attempt.ok?'加练答对':'还需巩固':first?.attempt?
      first.attempt.ok?'答对':first.attempt.answer?'待复练':'跳过':first?.grade===2?'熟词':'已读'
    return ['weakItem:'+i,w.en,status,'',first?.attempt?modes[first.attempt.mode]:'']
  })
  return [title('本组完成'),card(stats([[g.items.length,'本组词条'],[answers.length-weak.length,'首答正确'],[weak.length,'需巩固']])),
    rows(list,true),extra&&mut('加练结果单独保留。'),space,
    actions(!extra&&(weak.length||challenge)&&['drillRetry',weak.length?'再练 '+weak.length+' 词':'挑战词形'],
      ['continue',p.plan.total>p.plan.done?'继续下一组':'今日小结'])]
}
module.exports={header,usagePanel,practice,summary}

