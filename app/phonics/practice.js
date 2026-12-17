const {register,open}=require('./page')
const catalog=require('./catalog')
const textbook=require('./textbook')
const sound=require('./audio')
const progress=require('./progress')
const study=require('./study')

function prompt(page){
  const {view,course,target}=page.data
  sound.play(page,[view==='listen'&&!page.scope?sound.clip(course.sound):sound.wordClip(page,target.word)])
}
function start(page,round,missed=false){
  sound.stop(page)
  const {view,course}=page.data
  const q=page.scope?textbook.question(page.scope,round,view):catalog.question(course,round,view)
  const pieces=q.pieces||q.target.word.split('')
  const slots=pieces.map(()=>null)
  const tip=view==='spell'?'点上方的喇叭，可以再听一遍。':q.initial?'听清开头，再选首字母。':'先听上面的音，再点选单词。'
  page.setData({...q,pieces,round,answered:round,finished:false,answer:'',wrong:false,usedHelp:false,missed,
    slots,positions:textbook.sequence(pieces.length),picks:[],tip})
  if(page.visible){
    wx.pageScrollTo?.({scrollTop:0,duration:0})
    prompt(page)
  }
}
function checkpoint(page,missed=false){
  study.checkpoint(page.scope,page.data.view,page.results.join(''),missed)
}
function correct(page,answer){
  const {target,course,view}=page.data
  progress.mark(page,target.word)
  const tip=page.scope?'答对啦！'+target.surface+' · '+target.short:
    view==='listen'?'答对啦！'+target.word+' 中的 '+course.letter+' 发 /'+course.ipa+'/。':'拼对啦！'+target.word+' 是「'+target.zh+'」。'
  page.results[page.data.round]=page.data.missed?'0':'1'
  checkpoint(page)
  page.setData({finished:true,answered:page.results.length,answer:answer||target.word,wrong:false,tip})
  sound.word(page,target.word)
}
function update(page,picks){
  const pool=page.data.pool.map(c=>({...c,used:picks.includes(c.id)}))
  const slots=page.data.pieces.map((_,i)=>pool[picks[i]]||null)
  page.setData({pool,picks,slots,wrong:false,tip:'点上面的字母可以把它放回去。'})
}
function option(page,word){
  return page.data.initial?sound.clip('abc-'+word,{gap:210}):sound.wordClip(page,word,{gap:210})
}
const listen={
  hearTarget(){prompt(this)},
  hearOption(e){sound.play(this,[option(this,e.currentTarget.dataset.word)])},
  choose(e){
    const {word}=e.currentTarget.dataset
    if(this.data.finished||!this.data.choices.some(c=>c.word===word))return
    if(word===(this.data.initial?this.data.target.word[0]:this.data.target.word))return correct(this,word)
    const tip=this.scope?'再听一遍，换一个试试。':'再听听中间的音，换一个试试。'
    this.setData({answer:word,missed:true,wrong:true,tip})
    checkpoint(this,true)
    sound.play(this,[option(this,word)])
  },
  hearAll(){sound.play(this,this.data.choices.map(c=>option(this,c.word)))}
}
const spell={
  fill(e){
    const {picks,pool,finished,pieces}=this.data
    const id=Number(e.currentTarget.dataset.id)
    if(finished||picks.length>=pieces.length||!pool[id]||picks.includes(id))return
    update(this,[...picks,id])
  },
  remove(e){
    if(this.data.finished)return
    update(this,this.data.picks.filter((_,i)=>i!==Number(e.currentTarget.dataset.index)))
  },
  clear(){if(!this.data.finished)update(this,[])},
  hint(){
    const {pieces,slots,finished}=this.data
    if(finished)return
    const index=pieces.findIndex((s,i)=>s!==slots[i]?.letter)
    this.setData({usedHelp:true,tip:index===-1?'可以点「检查拼写」啦。':'第 '+(index+1)+' 格是 '+pieces[index]+'。'})
  },
  restart(){
    const reset=()=>{
      if(!this.visible)return
      this.results=[]
      checkpoint(this)
      start(this,0)
    }
    if(!this.scope||!this.results.length)return reset()
    wx.showModal({title:'从第一词重新练习？',content:'本次答题统计会清空，已练单词记录会保留。',confirmText:'重新练习',
      success:r=>{if(r.confirm)reset()}})
  },
  check(){
    const {slots,finished,picks,pieces}=this.data
    if(finished||picks.length!==pieces.length)return
    if(slots.every((c,i)=>c.letter===pieces[i]))return correct(this)
    this.setData({missed:true,wrong:true,tip:'看看橙色格子，点一下就能换字母。'})
    checkpoint(this,true)
  }
}
module.exports=function practice(mode){
  register(mode,{
    data:{round:0,finished:false},
    load(q){
      const saved=q.fresh?null:study.attempt(this.scope,mode)
      this.results=saved?saved.answers.split(''):[]
      if(q.fresh)checkpoint(this)
      start(this,this.results.length,!!saved?.missed)
    },
    ready(){if(!this.data.finished&&!this.data.answer&&!this.data.picks.length&&!this.track)prompt(this)},
    endPractice(){
      if(!this.results.length||this.openingPage)return
      sound.stop(this)
      const result=this.results.join('')
      if(this.scope){
        this.scope.summary={mode,result}
        return open(this,'finish',{mode},true)
      }
      open(this,'finish',{v:this.data.course.id,mode,result},true)
    },
    advance(){
      if(!this.data.finished||this.openingPage)return
      if(this.results.length===this.data.wordCount)return this.endPractice()
      start(this,this.results.length)
    },
    ...(mode==='listen'?listen:spell)
  })
}
