const api=require('../lib/api')
const recorder=require('../lib/local-recorder')
const {skill,day,dateOf,canonical}=require('./study')
const {normalize,cloze,phraseGap}=require('./learning')
const toast=title=>wx.showToast({title,icon:'none'})
function shuffle(list){
  const out=list.slice()
  for(let i=out.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[out[i],out[j]]=[out[j],out[i]]
  }
  return out
}
const promptFor=(type,w)=>type===32?phraseGap(w)||cloze(w):cloze(w)
const types={12:'语境',26:'听辨',27:'拼写',31:'拼写',32:'语境',35:'认读'}
module.exports={
  silence(){
    const a=this.audio
    this.audio=null
    if(a){a.stop();a.destroy()}
  },
  playAudio(path,local=false){
    if(!path)return toast('当前词条暂无录音')
    if(!this.visible||this.recording)return
    this.silence()
    const a=this.audio=wx.createInnerAudioContext()
    a.onError(()=>{if(this.audio===a)toast('发音暂时无法播放')})
    a.onEnded(()=>{
      if(this.audio!==a)return
      const next=this.focus?.example?.audio
      if(this.state.example&&path===this.focus?.audio&&next&&path!==next&&this.view===5)this.playAudio(next)
      else this.silence()
    })
    a.src=local?path:api.resource(path)
    if(!local)a.playbackRate=this.state.speed
    a.play()
  },
  async record(){
    if(this.recording)return recorder.stop(this)
    this.silence()
    this.clearRecording()
    try{await new Promise((success,fail)=>wx.authorize({scope:'scope.record',success,fail}))}
    catch{
      wx.showModal({title:'需要麦克风权限',content:'跟读录音只用于本次回听。',confirmText:'去设置',success:r=>{if(r.confirm)wx.openSetting()}})
      return
    }
    if(!this.visible||this.view!==30)return
    recorder.start(this,{
      startedCallback:()=>{this.recording=true;this.draw()},
      finish:r=>{this.clip=r.tempFilePath;this.recording=false;this.draw()},
      fail:e=>{this.recording=false;this.draw();toast(e.message)}
    })
  },
  examStage(d){
    const e=this.state.exam
    const remaining=Math.round((dateOf(e.date)-dateOf(d))/86400000)
    if(remaining<=1)return {title:'模拟听写',type:27}
    if(e.start===d)return {title:'单元摸底',type:35}
    return {title:'薄弱词拼写',type:31}
  },
  async beginQuiz(type,pool,all=false){
    if(!pool?.length)throw Error('请先选择有单词的练习范围')
    const size=all?pool.length:type===35?10:5
    const items=[]
    // Avoid mistaking missing material in the first five rows for an empty range.
    const pending=pool.slice(0,all?pool.length:Math.max(20,size))
    for(let i=0;i<pending.length&&items.length<size;i+=5){
      const chunk=await Promise.all(pending.slice(i,i+5).map(x=>this.detail(x)))
      for(const w of chunk){
        if([26,27,30].includes(type)&&!w.audio)continue
        if([12,32].includes(type)&&!promptFor(type,w))continue
        items.push(w)
        if(items.length===size)break
      }
    }
    if(!items.length){
      if(type===12)return this.beginQuiz(31,pool)
      throw Error(type===32?'当前选词未找到可填空的原句或搭配':'本组暂无配套录音，请更换词单')
    }
    if([12,26,32,35].includes(type)){
      const choices=[...items,...this.words]
      if(new Set(choices.map(w=>w.en.toLowerCase())).size<2||new Set(choices.map(w=>w.zh)).size<2){
        if(type===12)return this.beginQuiz(31,pool)
        throw Error('至少需要两个不同的词，请更换练习范围')
      }
    }
    this.quiz={items,type,i:0,answers:[]}
    this.question()
  },
  question(){
    const q=this.quiz
    this.focus=q.items[q.i]
    const w=this.focus
    this.option=-1;this.answer='';this.hint=false;this.retry=false
    this.prompt=promptFor(q.type,w)
    const context=[12,32].includes(q.type)
    this.solution=context?this.prompt.term:[26,35].includes(q.type)?w.zh:w.en
    const rest=[...new Set([...q.items,...this.words].filter(y=>normalize(y.en)!==normalize(w.en))
      .map(y=>context?y.en:y.zh).filter(x=>x!==this.solution))]
    this.options=shuffle([this.solution,...shuffle(rest).slice(0,context?2:3)])
    this.go(q.type,[12,26,27,28,30,31,32,35,36].includes(this.view))
    if([26,27,30].includes(q.type))this.playAudio(w.audio)
  },
  advance(){
    this.silence()
    this.clearRecording()
    const q=this.quiz
    if(q.i+1===q.items.length){
      if(q.type===30)return this.back()
      return this.go(36,true)
    }
    q.i++
    this.question()
  },
  async practice(key,n){
    const q=this.quiz,w=this.focus,s=this.state
    switch(key){
    case '29':
      this.loadPhonics(this.training?.[0])
      return this.go(29)
    case 'quiz':return this.beginQuiz(n,this.training)
    case 'groupQuiz':return this.beginQuiz(n,this.practicePool)
    case 'solo':return this.beginQuiz(n,[w])
    case 'retryGroup':return this.beginQuiz(12,this.weak)
    case 'wrong':return this.beginQuiz([12,35,26,31,32][this.errorType],this.list)
    case 'sound':return this.playAudio(w.audio)
    case 'cueAudio':return this.playAudio(this.cue?.original?.audio)
    case 'example':return this.playAudio(Number.isInteger(n)?w.examples?.[n]?.audio:w.example?.audio)
    case 'phraseClip':return this.playAudio(w.phrases?.[n]?.[2])
    case 'relativeClip':return this.playAudio(w.family?.[n]?.[2])
    case 'option':this.option=n;break
    case 'hint':this.hint=true;break
    case 'endQuiz':return this.back()
    case 'retryQuiz':return this.beginQuiz(q.type,q.items.filter((x,i)=>!q.answers[i].ok),true)
    case 'submit':case 'skip':{
      if(!q||q.answers.length!==q.i)return
      const spelling=[27,31].includes(q.type)
      const answer=spelling?this.answer.trim():this.options[this.option]
      if(!answer&&key!=='skip')throw Error(spelling?'请先输入单词':'请先选择一个答案')
      const ok=key!=='skip'&&!this.hint&&normalize(answer)===normalize(this.solution)
      q.answers.push({answer,ok})
      skill(s,w,types[q.type],ok,answer)
      this.save();this.refresh()
      if(spelling&&!ok)return this.go(28,true)
      return this.advance()
    }
    case 'retry':this.retry=true;this.answer='';break
    case 'resubmit':
      if(normalize(this.answer)!==normalize(w.en))throw Error('再对照一下正确的拼写')
      s.words[canonical(w)].errors.拼写.corrected=day()
      this.save();return this.advance()
    case 'advance':return this.advance()
    case 'phonicsBook':
      return wx.navigateTo({url:'/phonics/learn/home?book='+encodeURIComponent(s.book.id)})
    case 'record':return this.record()
    case 'replay':return this.clip?this.playAudio(this.clip,true):toast('请先录一段跟读')
    case '33':this.examDate=s.exam?.date>=day()?s.exam.date:day(4);this.minutes=s.exam?.minutes||15;return this.go(33)
    case 'minutes':this.minutes=this.minutes===30?5:this.minutes+5;break
    case 'exam':
      if(!this.training.length)throw Error('请选择考试内容')
      s.exam={date:this.examDate,start:day(),minutes:this.minutes,items:this.training}
      this.save()
      return this.practice('34')
    case '34':{
      this.stage=this.examStage(day())
      const score=x=>Object.keys(s.words[canonical(x)]?.errors||{}).length
      const offset=Math.max(0,Math.round((dateOf(day())-dateOf(s.exam.start))/86400000))*s.exam.minutes
      const start=offset%s.exam.items.length
      this.examItems=[...s.exam.items.slice(start),...s.exam.items.slice(0,start)].sort((a,b)=>score(b)-score(a)).slice(0,s.exam.minutes)
      return this.go(34)
    }
    case 'examQuiz':return this.beginQuiz(this.stage.type,this.examItems,true)
    default:throw Error('请从今日页重新进入')
    }
    this.draw()
  }
}
