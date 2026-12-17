const appearance=require('../lib/appearance')
const nav=require('../lib/student-nav')
const api=require('../lib/api')
const catalog=require('./catalog')
const textbook=require('./textbook')
const sound=require('./audio')
const progress=require('./progress')
const study=require('./study')

const root='/phonics/learn/'
function open(page,view,options={},replace=false){
  if(!page.visible||page.openingPage||page.studentBackBusy||page.data.recording||page.data.starting)return
  const stack=typeof getCurrentPages==='function'?getCurrentPages():[]
  const query=api.query(options)
  const url=root+view+(query?'?'+query:'')
  if(view==='home'||(replace&&(view==='blend'||view==='lesson'))){
    const index=stack.map(n=>n.route).lastIndexOf('phonics/learn/'+view)
    if(index>=0&&index<stack.length-1){
      const target=stack[index]
      if(view!=='home')target.resumeLesson=textbook.lesson(page.scope,options.v,options.i)
      page.openingPage=true
      wx.navigateBack({delta:stack.length-index-1,fail:()=>{
        target.resumeLesson=null
        page.openingPage=false
        wx.showToast?.({title:'暂时无法返回，请重试',icon:'none'})
      }})
      return
    }
    replace=true
  }
  if(!replace&&stack.length<9)return nav.open(page,url)
  page.openingPage=true
  wx.redirectTo({url,fail:()=>{page.openingPage=false;wx.showToast?.({title:'页面暂时无法打开',icon:'none'})}})
}
function register(view,methods={}){
  const {data,load,show,hide,ready,resize,...actions}=methods
  appearance.register({
    data:{view,courses:catalog.courses,playing:'',lit:-1,cursor:0,...textbook.lesson(null,0),...data},
    onLoad(q){
      this.query=q
      if(view!=='home')this.scope=textbook.parentScope()
      const position=this.scope&&q.i==null?study.resume(this.scope):q.i
      this.setData(textbook.lesson(this.scope,q.v,position))
      if(this.scope&&['lesson','blend','speak'].includes(view)){
        if(view==='lesson')this.setData({wordLabels:this.scope.items.map(w=>w.surface+' · '+w.short)})
        study.visit(this.scope,this.data.item)
      }
      load?.call(this,q)
    },
    onShow(){
      this.visible=true
      if(this.resumeLesson){
        this.setData(this.resumeLesson)
        this.resumeLesson=null
        study.visit(this.scope,this.data.item)
      }else if(this.scope&&['lesson','blend','speak'].includes(view)){
        const index=study.resume(this.scope)
        if(this.data.item.index!==index)this.setData(textbook.lesson(this.scope,null,index))
      }
      if(view!=='home')progress.attach(this,{refresh:view==='log'})
      show?.call(this)
    },
    onReady(){ready?.call(this)},
    onResize(){resize?.call(this)},
    onHide(){
      this.dragging=null
      sound.stop(this)
      hide?.call(this)
      this.visible=false
    },
    onUnload(){
      this.disposed=true
      this.visible=false
      sound.stop(this,false)
      hide?.call(this)
    },
    go(e){
      const {view:next,v,i}=e.currentTarget.dataset
      if(this.data.waitingBook||this.data.bookError||this.data.noWords)return
      if(this.scope)return open(this,next,{i:i??this.data.item.index})
      open(this,next,{v:v??this.data.course.id,i:v==null?this.data.item.index:0})
    },
    selectVowel(e){
      const lesson=textbook.lesson(null,e.currentTarget.dataset.v)
      this.setData(lesson)
      sound.play(this,[sound.clip(lesson.course.sound)])
    },
    playVowel(){sound.play(this,[sound.clip(this.data.course.sound)])},
    playWord(e){
      const word=e.currentTarget.dataset.word||this.data.item.word
      if(this.scope?this.scope.byWord.has(word):Object.prototype.hasOwnProperty.call(catalog.entries,word))sound.word(this,word)
    },
    moveWord(index){
      if(this.data.starting||this.data.recording)return
      if(!Number.isInteger(index)||index<0||index>=this.data.wordCount)return
      sound.stop(this)
      hide?.call(this)
      const lesson=textbook.lesson(this.scope,this.data.course.id,index)
      this.setData(lesson)
      study.visit(this.scope,lesson.item)
      if(this.scope)wx.pageScrollTo?.({scrollTop:0,duration:0})
    },
    pickWord(e){this.moveWord(Number(e.detail.value))},
    previousWord(){this.moveWord(this.data.item.index-1)},
    nextWord(){
      const {item,course}=this.data
      if(item.index===this.data.wordCount-1)return open(this,'listen',{v:course.id})
      this.moveWord(item.index+1)
    },
    ...actions
  })
}
module.exports={register,open}
