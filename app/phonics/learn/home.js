const {register,open}=require('../page')
const study=require('../study')
const {menu}=require('../catalog')
const books=require('../../lib/course-books')
const api=require('../../lib/api')
const sound=require('../audio')
const progress=require('../progress')
const textbook=require('../textbook')

function current(scope){
  const index=study.resume(scope,-1)
  const paused={}
  for(const mode of ['listen','spell']){
    const run=study.attempt(scope,mode)
    if(run)paused[mode]=run.answers.length?'已答 '+run.answers.length+' 题':'继续练习'
  }
  return {...textbook.lesson(scope,null,Math.max(0,index)),hasCursor:index>=0,paused}
}
function choose(page,unit=0,rule=0){
  sound.stop(page)
  const scope=textbook.select(page.book,unit,rule)
  const empty=!scope.items.length
  page.scope=empty?null:scope
  study.remember(scope)
  page.progressVersion=(page.progressVersion||0)+1
  page.progressRecord=null
  page.setData({fromBook:true,unitIndex:unit,ruleIndex:rule,percent:0,
    filter:null,bookTitle:page.book.title,seen:0,
    unitLabel:scope.unit.label,ruleLabel:scope.rule.label,available:scope.items.length,
    wordLabels:scope.items.map(w=>w.surface+' · '+w.short),
    noWords:empty,waitingBook:false,bookError:'',...(empty?{}:current(scope))})
  if(!empty)progress.attach(page)
}
function basic(page){
  page.scope=null
  page.setData({...textbook.lesson(null,0),filter:null,paused:{},waitingBook:false,bookError:'',noWords:false,seen:0})
  progress.attach(page)
}
async function loadBook(page,refresh){
  const request=page.bookRequest=(page.bookRequest||0)+1
  const active=()=>!page.disposed&&page.visible&&page.bookRequest===request
  const guest=books.guestSelection()?.id
  let id=guest||page.query.book
  const logged=!!api.learner()
  if(!id&&!logged)return basic(page)
  page.setData({filter:null,waitingBook:true,bookError:'',noWords:false,seen:0})
  try{
    if(logged&&(!id||refresh)){
      id=(await books.current())?.id
      if(!active())return
    }
    if(!id)return basic(page)
    page.query.book=id
    // Read public content in parallel, but resolve the learner before restoring their range.
    const reuse=refresh&&page.book?.id===id&&page.scope
    const [data]=await Promise.all([
      reuse?null:api.coursePreview('GET','/phonics?book='+encodeURIComponent(id)),
      api.learner()==='pending'?api.get('/me').catch(()=>null):null
    ])
    if(!active())return
    if(reuse)return choose(page,reuse.unitIndex,reuse.ruleIndex)
    page.book=textbook.makeBook(data,id)
    choose(page,...study.filters(page.book))
  }catch{
    if(!active())return
    page.book=null
    page.scope=null
    page.setData({waitingBook:false,fromBook:false,bookTitle:'',bookError:'暂时无法读取教材拼读，请检查网络或重试。'})
  }
}
register('home',{
  data:{menu,filter:null,paused:{},seen:0,waitingBook:false,bookError:'',fromBook:false,noWords:false},
  show(){
    if(this.refreshBook||!this.initialized||this.data.waitingBook){
      const refresh=!!this.refreshBook
      this.refreshBook=false
      this.initialized=true
      return loadBook(this,refresh)
    }
    if(this.scope)this.setData(current(this.scope))
    if(!this.data.noWords&&!this.data.bookError)progress.attach(this,{refresh:true})
  },
  showProgress({seen,percent}){this.setData({seen,percent})},
  retryBook(){return loadBook(this,true)},
  pickBook(){
    if(this.openingPage)return
    this.openingPage=true
    this.refreshBook=true
    wx.navigateTo({url:books.pickerPage,fail:()=>{this.openingPage=false;this.refreshBook=false
      wx.showToast?.({title:'暂时无法打开教材',icon:'none'})}})
  },
  basic(){
    this.bookRequest=(this.bookRequest||0)+1
    sound.stop(this)
    basic(this)
  },
  toggleFilter(e){
    const {kind}=e.currentTarget.dataset
    const {filter,fromBook,unitIndex,ruleIndex,waitingBook}=this.data
    if(!fromBook||waitingBook||!this.book||!['unit','rule'].includes(kind))return
    if(filter?.kind===kind)return this.closeFilter()
    const book=this.book
    const [all,...items]=textbook.filterOptions(book,kind,unitIndex,ruleIndex)
    const selected=kind==='unit'?unitIndex:ruleIndex
    const next={kind,all,items,rows:Math.ceil(items.length/2),anchor:selected?'ph-'+kind+'-'+selected:''}
    // Both tabs keep the same anchor as the original control, including after page scroll.
    if(filter)return this.setData({filter:next})
    const show=rect=>{
      if(this.pendingFilter!==show||!this.visible||this.book!==book||!this.data.fromBook||this.data.waitingBook)return
      this.pendingFilter=null
      const rows=Math.ceil((Math.max(book.units.length,book.rules.length)-1)/2)
      const anchor=rect?Math.round(rect.top)+'px':'35vh'
      this.setData({filter:next,filterStyle:'--ph-anchor:'+anchor+';--ph-max-rows:'+rows})
    }
    this.pendingFilter=show
    if(wx.createSelectorQuery)wx.createSelectorQuery().select('.ph-filter').boundingClientRect(show).exec()
    else show()
  },
  closeFilter(){
    this.pendingFilter=null
    if(this.data.filter)this.setData({filter:null})
  },
  holdFilter(){},
  pickFilter(e){
    const {filter,unitIndex,ruleIndex}=this.data
    const {kind,index}=e.currentTarget.dataset
    if(!filter||filter.kind!==kind)return
    const choice=Number(index)===0?filter.all:filter.items[Number(index)-1]
    if(!choice)return
    if(choice.selected)return this.closeFilter()
    if(!choice.count)return
    if(kind==='unit')choose(this,choice.index,ruleIndex)
    else choose(this,unitIndex,choice.index)
  },
  hide(){if(!this.disposed)this.closeFilter()},
  resize(){this.closeFilter()},
  jump(e){open(this,'lesson',{i:Number(e.detail.value)})}
})
