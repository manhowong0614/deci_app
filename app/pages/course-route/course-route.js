const {register,api}=require('../../lib/screen')
const books=require('../../lib/course-books')
const journey=require('../../lib/journey-map')
const materials=require('../../lib/materials')
const studentNav=require('../../lib/student-nav')
const statuses={passed:'已通过',current:'可闯关',locked:'未解锁'}
const needsLogin=e=>e.status===401||e.code==='LOGIN_REQUIRED'||e.code==='SESSION_EXPIRED'
const canPreview=e=>needsLogin(e)||['WECHAT_UNCONFIGURED','WECHAT_UNAVAILABLE','INVALID_LOGIN_CODE'].includes(e.code)

function units(view){
 return view.units.map(unit=>({...unit,label:view.book.unit_labels?.[unit.number]||`Unit ${unit.number}`,
   statusText:statuses[unit.status],lessons:unit.lessons.map(l=>({...l,statusText:statuses[l.status]}))}))
}
function mapView(page,course,guest){
 const records=units(course)
 const current=course.next?.unit_id||''
 const nodes=records.map(unit=>({...unit,title:unit.label===unit.title?unit.label:`${unit.label} · ${unit.title}`,unlocked:guest||unit.status!=='locked',
   starsText:'★'.repeat(unit.star_count||0)+'☆'.repeat(3-(unit.star_count||0)),
   nodeCaption:guest?`${unit.total} 关 · 查看课次`:unit.status==='locked'?'上一单元二星后解锁':`${unit.done} / ${unit.total} 关${unit.status==='current'?' · 当前单元':''}`}))
 const sections=journey.sections(nodes).map(section=>{
   const first=section.nodes[0],last=section.nodes[section.nodes.length-1]
   return {...section,title:first===last?first.label:first.label+' – '+last.label}
 })
 const chapter=sections.find(s=>s.id===page.data.expandedChapter)||sections.find(s=>s.nodes.some(n=>n.id===current))||sections[0]
 const selectedUnit=records.find(u=>u.id===page.data.selectedUnit?.id&&chapter?.nodes.some(n=>n.id===u.id))||null
 return {units:records,sections,expandedChapter:chapter?.id||'',selectedUnit,current,mapPercent:course.total?Math.round(course.done*100/course.total):0,
   totalStars:records.reduce((sum,unit)=>sum+(unit.star_count||0),0)}
}
function present(run){
 const item=run?.item
 return {round:run,english:(item?.cards||[]).filter(c=>c.side==='en'),chinese:(item?.cards||[]).filter(c=>c.side==='zh'),
   selected:'',typed:'',percent:run?Math.round(run.done*100/run.total):0}
}

register({
 data:{course:null,books:[],bookId:'',bookMenu:false,guestMap:false,mapError:'',formalMap:true,units:[],sections:[],expandedChapter:'',selectedUnit:null,round:null,playing:false,balance:0,busy:false,pending:false,notice:'',
   english:[],chinese:[],selected:'',typed:'',percent:0},
 onLoad(query){this.wantPlay=query.resume==='1';this.wantBooks=query.picker==='1';this.bookId=query.book||''},
 onShow(){if(this.wantBooks&&this.data.books.length){this.wantBooks=false;this.showBookMenu()}},
 async previewMap(){
   const view=await books.preview(this.bookId)
   this.bookId=view.course.book.id;this.attempt=null
   return {course:view.course,books:view.books,bookId:this.bookId,guestMap:true,mapError:'',playing:false,
     balance:0,pending:false,notice:'',...mapView(this,view.course,true),...present(null)}
 },
 async fetchView(){
   let list
   try{list=await books.shelf()}
   catch(e){
     if(!canPreview(e))throw e
     return this.previewMap()
   }
   const book=books.resolved(list,this.bookId)
   if(!book)throw new Error('暂时没有可闯关的教材。')
   this.bookId=book.id
   let course
   try{
     if(this.pendingGuestBook===book.id){await books.choose(book.id);this.pendingGuestBook=''}
     course=await api.get(books.root(book.id))
   }catch(e){
     if(canPreview(e))return this.previewMap()
     return {course:null,books:list.items,bookId:book.id,units:[],sections:[],guestMap:false,mapError:e.message||'暂时无法加载这本教材的地图。',
       playing:false,expandedChapter:'',selectedUnit:null,balance:0,pending:false,notice:'',...present(null)}
   }
   const run=course.round
   this.attempt=null
   const playing=!!(this.wantPlay&&run?.status==='active')
   return {course,books:list.items,bookId:book.id,guestMap:false,mapError:'',playing,balance:course.balance,pending:false,notice:'',...mapView(this,course,false),...present(run)}
 },
 toggleChapter(e){this.setData({expandedChapter:e.currentTarget.dataset.id,selectedUnit:null})},
 selectModule(e){
   const unit=this.data.units[Number(e.currentTarget.dataset.i)]
   if(!unit)return
   const selectedUnit=this.data.selectedUnit?.id===unit.id?null:unit
   this.setData({selectedUnit},()=>{if(selectedUnit)wx.pageScrollTo?.({selector:'#checkpoint-detail',duration:this.data.motion==='quiet'?0:180})})
 },
 ruleHelp(){
   const {reward,rules}=this.data.course
   const pass=rules.variable?`首次答对至少 ${rules.pass_percent}%`:`首次答对至少 ${rules.needed} 项`
   wx.showModal({title:'地图星级',content:`完成所有题且${pass}，即可通过本关。首通获 ${reward.coins} 金币和 ${reward.xp} 经验。通过单元第一关亮一星，通完亮二星并解锁下一 Unit。三星挑战暂未开放，复习巩固不影响解锁。`,showCancel:false})
 },
 openOldMap(){wx.navigateTo({url:'/pages/route/route?view=material'})},
 openReview(){if(!this.data.busy&&this.bookId)wx.navigateTo({url:'/pages/course-review/course-review?from=route&book='+encodeURIComponent(this.bookId)})},
 openGrowth(){if(!this.data.busy)wx.switchTab({url:'/pages/profile/profile'})},
 openCompanion(){if(!this.data.busy)wx.switchTab({url:'/pages/station/station'})},
 showBookMenu(){
   this.materialListTop=0
   this.setData({bookMenu:true,materialScrollTop:0,...books.picker(this.data.books,this.bookId)},()=>studentNav.refresh(this))
 },
 closeBookMenu(){this.setData({bookMenu:false},()=>studentNav.refresh(this))},
 toggleBooks(){if(!this.data.busy&&!this.data.refreshing)this.data.bookMenu?this.closeBookMenu():this.showBookMenu()},
 choose(e){
   const goal=e.currentTarget.dataset.id
   if(this.data.busy||!this.data.stages?.includes(goal))return
   materials.selectionView(this,books.picker(this.data.books,this.bookId,{goal}))
 },
 group(e){
   const group=e.currentTarget.dataset.id
   if(this.data.busy||!this.data.groupOptions?.some(item=>item.name===group))return
   materials.selectionView(this,books.picker(this.data.books,this.bookId,{goal:this.data.goal,group}))
 },
 materialScroll:materials.materialScroll,coverError:materials.coverError,
 book(e){return this.selectBook({currentTarget:{dataset:{id:this.data.volumeCards?.[Number(e.currentTarget.dataset.i)]?.id}}})},
 async selectBook(e){
   const id=e.currentTarget.dataset.id
   if(this.data.busy||this.data.refreshing||!this.data.books.some(book=>book.id===id))return
   if(this.bookId===id){this.closeBookMenu();return}
   this.setData({busy:true,notice:''})
   try{
     if(this.data.guestMap)this.pendingGuestBook=id
     else await books.choose(id)
     if(this.disposed)return
     this.bookId=id;this.wantPlay=false;this.attempt=null;this.hasView=false
     this.setData({bookMenu:false,expandedChapter:'',selectedUnit:null,course:null,units:[],sections:[],round:null,playing:false})
     await this.reload()
   }catch(e){if(!this.disposed)this.setData({notice:e.message||'暂时不能切换教材。'})}
   finally{if(!this.disposed)this.setData({busy:false})}
 },
 openReceipt(){if(!this.data.busy&&this.data.round?.result)this.setData({playing:true,notice:''})},
 openBooks(){return this.showMap(true)},
 async showMap(keepBooks){
   if(this.data.busy)return
   this.wantPlay=false
   this.attempt=null
   this.setData({playing:false,pending:false,notice:'',expandedChapter:'',selectedUnit:null})
   if(keepBooks===true)this.showBookMenu()
   else this.closeBookMenu()
   await this.reload()
 },
 chooseLesson(e){
   const lesson=this.data.units.flatMap(u=>u.lessons).find(l=>l.id===e.currentTarget.dataset.id)
   if(!lesson)return
   if(lesson.status==='current')return this.start(lesson.id)
 },
 startNext(){
   const lesson=this.data.round?.result?.next||this.data.course?.next
   if(lesson)return this.start(lesson.id)
 },
 async start(lesson_id){
   if(this.data.loading||this.data.refreshing||this.data.busy||!lesson_id)return
   if(this.data.guestMap){this.openSignin();return}
   this.setData({busy:true,notice:'',pending:false})
   try{
     const course=await api.post(`${books.root(this.bookId)}/rounds`,{lesson_id})
     if(this.disposed)return
     this.wantPlay=true;this.attempt=null
     this.setData({course,units:units(course),balance:course.balance,playing:true,...present(course.round)})
   }catch(e){
     if(this.disposed)return
     if(e.code==='LOGIN_REQUIRED'){this.openSignin();return}
     if(e.code==='CHAPTER_LOCKED'){await this.reload();return}
     this.setData({notice:e.message||'关卡暂时没有打开，可以重试。'})
   }finally{if(!this.disposed)this.setData({busy:false})}
 },
 canAct(){return this.data.playing&&this.data.round?.status==='active'&&!this.data.busy&&!this.data.pending&&!this.data.refreshing},
 pickEnglish(e){
   if(this.canAct())this.setData({selected:e.currentTarget.dataset.id,notice:''})
 },
 pickChinese(e){
   if(!this.canAct())return
   if(!this.data.selected){this.setData({notice:'先点一张英文词卡。'});return}
   return this.submit('match',{cards:[this.data.selected,e.currentTarget.dataset.id]})
 },
 type(e){
   if(!this.canAct())return this.data.typed
   const typed=e.detail.value.replace(/[^a-z]/gi,'').toLowerCase().slice(0,this.data.round.item.slots)
   this.setData({typed,notice:''});return typed
 },
 spell(){
   if(this.canAct()&&this.data.typed.length===this.data.round.item.slots)return this.submit('spell',{text:this.data.typed})
 },
 pick(e){
   if(!this.canAct())return
   const kind=this.data.round.item.kind
   if(kind==='phrase'||kind==='sentence')return this.submit(kind,{choice:e.currentTarget.dataset.id})
 },
 submit(action,payload){
   if(!this.canAct()||this.attempt)return
   const {id,revision}=this.data.round
   this.attempt={id,body:{revision,action,...payload}}
   return this.send()
 },
 async send(){
   if(this.disposed||this.data.busy||!this.attempt)return
   const {id,body}=this.attempt
   this.setData({busy:true,pending:false,notice:''})
   try{
     const response=await api.post(`${books.root(this.bookId)}/rounds/${id}/actions`,body)
     if(this.disposed)return
     this.attempt=null
     const round=response.round
     if(this.data.round?.id!==id||round.id!==id||round.revision<=this.data.round.revision)return
     const patch=present(round)
     const last=round.last
     if(last.verdict==='incorrect'){
       patch.selected=body.action==='match'?this.data.selected:''
       patch.typed=body.action==='spell'?this.data.typed:''
       patch.notice=body.action==='sentence'?'这个词块不在这里。前面接好的词块保留。':'还不对，可以在原题上再试。'
     }else if(last.verdict==='correct')patch.notice=`答对了！${last.line} · ${last.meaning}`
     else patch.notice='接好一块，继续拼下一块。'
     this.setData({...patch,balance:response.balance})
   }catch(e){
     if(this.disposed)return
     if(e.code==='STALE_REVISION'||e.code==='NOT_FOUND'){
       this.attempt=null;await this.reload()
       if(!this.disposed&&!this.data.refreshError)this.setData({notice:'已同步最新闯关进度。'})
     }else if(e.code==='LOGIN_REQUIRED'){
       this.attempt=null;this.openSignin()
     }else if(e.status&&e.status<500){
       this.attempt=null;this.setData({notice:e.message||'这一题的状态已变化，请刷新。'})
     }else this.setData({pending:true,notice:'刚才没收到结果，重试不会重复计分。'})
   }finally{if(!this.disposed)this.setData({busy:false})}
 },
})
