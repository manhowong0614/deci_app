const {register,confirm,api}=require('../../lib/screen')
const books=require('../../lib/course-books')
const journey=require('../../lib/journey-map')
const materials=require('../../lib/materials')
const studentNav=require('../../lib/student-nav')
const {entries}=require('../../lib/published-games')
const {image}=require('../../lib/image-assets')
const {cancelCheck,queueCheck}=require('../../lib/answer-completion')
const statuses={passed:'已通过',current:'可闯关',locked:'未解锁'}
const scenes={
 match:{skill:'认词',cover:'match'},
 spell:{skill:'拼写',cover:'word-vault'},
 phrase:{skill:'词组',cover:'claw'},
 sentence:{skill:'句子',cover:'camera'},
}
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
   starsText:'★'.repeat(unit.star_count||0)+'☆'.repeat(2-(unit.star_count||0)),
   nodeCaption:guest?`${unit.total} 关 · 查看课次`:unit.status==='locked'?'上一单元二星后解锁':`${unit.done} / ${unit.total} 关${unit.status==='current'?' · 当前单元':''}`}))
 const sections=journey.sections(nodes).map(section=>{
   const first=section.nodes[0],last=section.nodes[section.nodes.length-1]
   return {...section,title:first===last?first.label:first.label+' – '+last.label}
 })
 const focus=page.focusUnit||page.data.selectedUnit?.id
 const chapter=sections.find(s=>s.id===page.data.expandedChapter)||sections.find(s=>s.nodes.some(n=>n.id===(page.focusUnit||current)))||sections[0]
 const selectedUnit=records.find(u=>u.id===focus&&chapter?.nodes.some(n=>n.id===u.id))||null
 page.focusUnit=null
 return {units:records,sections,expandedChapter:chapter?.id||'',selectedUnit,current,bookSummaryCover:books.bookCover(course.book),mapPercent:course.total?Math.round(course.done*100/course.total):0,
   totalStars:records.reduce((sum,unit)=>sum+(unit.star_count||0),0)}
}
function present(run){
 const item=run?.item
 const total=run?.total||0
 return {round:run,english:(item?.cards||[]).filter(c=>c.side==='en'),chinese:(item?.cards||[]).filter(c=>c.side==='zh'),
   scene:scenes[item?.kind]||null,slots:Array.from({length:item?.slots||0},(_,index)=>index),
   steps:total<=12?Array.from({length:total},(_,index)=>index):[],percent:total?Math.round(run.done*100/total):0,
   selected:'',typed:'',spellFocus:false,feedback:null}
}

register({
 data:{course:null,books:[],bookId:'',bookMenu:false,guestMap:false,mapError:'',formalMap:true,units:[],sections:[],expandedChapter:'',selectedUnit:null,round:null,playing:false,balance:0,busy:false,pending:false,notice:'',rulesOpen:false,
   english:[],chinese:[],selected:'',typed:'',percent:0,missionOpen:false,missionView:null,missionLoading:false},
 onLoad(query){
   this.task=query.task==='trial'?'trial':query.task==='1'?'formal':''
   this.setData({task:this.task})
   this.wantPlay=query.resume==='1';this.wantBooks=query.picker==='1';this.bookId=query.book||''
   this.focusUnit=books.lessonFromQuery(query.unit)
   if(this.wantBooks&&['match','writing','pk'].includes(query.source)){
     this.practiceSource=query.source
     this.wantBooks=false
     this.setData({practicePicker:true,pkBookPicker:query.source==='pk',bookMenu:true})
   }
 },
 onShow(){if(this.wantBooks&&this.data.books.length){this.wantBooks=false;this.showBookMenu()}else if(this.data.missionOpen&&!this.data.bookMenu&&!this.data.guestMap)return this.showMissions()},
 onHide(){cancelCheck(this)},
 onUnload(){cancelCheck(this)},
 async previewMap(){
   const view=await books.preview(this.bookId)
   this.bookId=view.course.book.id;this.attempt=null
   return {course:view.course,books:view.books,bookId:this.bookId,guestMap:true,mapError:'',playing:false,
     balance:0,pending:false,notice:'',...mapView(this,view.course,true),...present(null)}
 },
 async fetchView(){
   if(this.practiceSource){
     const [catalog,match]=await Promise.all([
       this.practiceSource==='pk'?books.shelf():api.writingBooks(), this.practiceSource==='match'?api.matchBooks():null,
     ])
     const playable=new Set(match?.items.map(book=>book.id))
     const shelf=catalog.items.map(book=>({...book,practiceUnavailable:!!match&&!playable.has(book.id)}))
     const current=books.resolved({items:shelf,selected:catalog.selected||catalog.default},this.bookId)
     this.bookId=current?.id||''
     return {books:shelf,bookId:this.bookId,practiceBook:current||null,bookSummaryCover:current?books.bookCover(current):'',
       ...books.picker(shelf,this.bookId,{goal:this.data.goal,group:this.data.group})}
   }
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
   let missionPatch={}
   if(this.openAfterLogin){
     this.openAfterLogin=false
     try{
       const response=await api.get(books.root(book.id)+'/mission',this.missionParams())
       missionPatch={missionOpen:true,missionView:this.presentMissions(response)}
     }catch(e){missionPatch={notice:e.message}}
   }
   const playing=!!(this.wantPlay&&run?.status==='active')
   return {course,books:list.items,bookId:book.id,guestMap:false,mapError:'',playing,balance:course.balance,pending:false,notice:'',...mapView(this,course,false),...present(run),...missionPatch}
 },
 toggleChapter(e){this.setData({expandedChapter:e.currentTarget.dataset.id,selectedUnit:null})},
 selectModule(e){
   const unit=this.data.units[Number(e.currentTarget.dataset.i)]
   if(!unit)return
   const selectedUnit=this.data.selectedUnit?.id===unit.id?null:unit
   this.setData({selectedUnit},()=>{if(selectedUnit)wx.pageScrollTo?.({selector:'#checkpoint-detail',duration:this.data.motion==='quiet'?0:180})})
 },
 ruleHelp(){if(this.data.course)this.setData({rulesOpen:true})},
 closeRules(){this.setData({rulesOpen:false})},
 holdRules(){},
 openOldMap(){wx.navigateTo({url:'/pages/route/route?view=material'})},
 openBookContent(e){
   if(!this.bookId)return
   const {unit,lesson}=e.currentTarget.dataset
   wx.navigateTo({url:books.contentPage({book:this.bookId,unit,lesson})})
 },
 openReview(e){
   if(this.data.busy||this.data.guestMap||!this.bookId)return
   const {unitId,lessonId}=e.currentTarget.dataset
   const unit=this.data.units.find(row=>row.id===unitId)
   const lesson=unit?.lessons.find(row=>row.id===lessonId)
   if(!unit?.done||lessonId&&lesson?.status!=='passed')return
   const query=api.query({from:'route',book:this.bookId,unit_id:lessonId?undefined:unitId,lesson_id:lessonId,
     unit_no:unit.number,lesson_no:lesson?.number})
   wx.navigateTo({url:'/pages/course-review/course-review?'+query})
 },
 openUnitMatch(e){
   if(this.data.busy||this.data.guestMap||!this.bookId)return
   const unit=this.data.units.find(row=>row.id===e.currentTarget.dataset.id)
   if(unit?.status==='passed')wx.navigateTo({url:books.unitMatchPage(this.bookId,unit.id,unit.lessons[0].id)})
 },
 openGrowth(){if(!this.data.busy)wx.navigateTo({url:'/pages/profile/profile'})},
 openCompanion(){if(!this.data.busy)wx.switchTab({url:'/pages/station/station'})},
 showBookMenu(){
   this.setData({bookMenu:true,...books.picker(this.data.books,this.bookId)},()=>{
     studentNav.refresh(this)
     wx.pageScrollTo?.({scrollTop:0,duration:0})
   })
 },
 closeBookMenu(){this.setData({bookMenu:false},()=>studentNav.refresh(this))},
 toggleBooks(){if(!this.data.busy&&!this.data.refreshing)this.data.bookMenu?this.closeBookMenu():this.showBookMenu()},
 choose(e){
   const goal=e.currentTarget.dataset.id
   if(this.data.busy||this.data.goal===goal||!this.data.stages?.includes(goal))return
   this.setData(books.picker(this.data.books,this.bookId,{goal}))
 },
 group(e){
   const group=e.currentTarget.dataset.id
   if(this.data.busy||this.data.group===group||!this.data.groupOptions?.some(item=>item.name===group))return
   this.setData(books.picker(this.data.books,this.bookId,{goal:this.data.goal,group}))
 },
 coverError:materials.coverError,
 book(e){return this.selectBook({currentTarget:{dataset:{id:this.data.volumeCards?.[Number(e.currentTarget.dataset.i)]?.id}}})},
 async selectBook(e){
   const id=e.currentTarget.dataset.id
   const selected=this.data.books.find(book=>book.id===id)
   if(this.data.busy||this.data.refreshing||!selected||selected.practiceUnavailable)return
   if(this.data.practicePicker){
     const channel=this.getOpenerEventChannel?.()
     if(!channel?.emit)return
     this.setData({busy:true,notice:''})
     channel.emit('practiceBookSelected',{id})
     wx.navigateBack({delta:1,fail:()=>this.setData({busy:false,notice:'暂时无法返回练习，请重试。'})})
     return
   }
   if(this.bookId===id){this.closeBookMenu();if(this.task)return this.openTask();return}
   this.setData({busy:true,notice:''})
   try{
     if(this.data.guestMap)this.pendingGuestBook=id
     else await books.choose(id)
     if(this.disposed)return
     this.bookId=id;this.wantPlay=false;this.attempt=null;this.hasView=false
     this.setData({bookMenu:false,expandedChapter:'',selectedUnit:null,course:null,units:[],sections:[],round:null,playing:false,missionOpen:false,missionView:null,missionLoading:false})
     await this.reload()
     if(this.task&&!this.data.mapError)await this.openTask()
   }catch(e){if(!this.disposed)this.setData({notice:e.message||'暂时不能切换教材。'})}
   finally{if(!this.disposed)this.setData({busy:false})}
 },
 openReceipt(){if(!this.data.busy&&this.data.round?.result)this.setData({playing:true,notice:''},()=>studentNav.refresh(this))},
 openBooks(){return this.showMap(true)},
 async showMap(keepBooks){
   if(this.data.busy)return
   cancelCheck(this)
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
   if(lesson.status==='current')return this.startNext()
 },
 async openTask(){
   if(this.data.guestMap){this.openAfterLogin=true;this.openSignin();return}
   if(this.task==='formal'&&this.data.round?.status==='active'){
     if(await confirm('继续上次闯关','上次的挑战还在进行，可以从原题继续。','继续闯关'))
       return this.start(this.data.course.next.id)
     return
   }
   return this.showMissions()
 },
 missionParams(){return this.task==='trial'?{context:this.task}:{}},
 startNext(){
   if(this.task)return this.openTask()
   const lesson=this.data.round?.result?.next||this.data.course?.next
   if(!lesson)return
   if(this.data.guestMap){this.openSignin();return}
   if(this.data.round?.status==='active')return this.start(lesson.id)
   return this.showMissions()
 },
 async showMissions(){
   if(!this.bookId||this.data.missionLoading)return
   const book=this.bookId
   const opening=!this.data.missionOpen
   this.setData({missionOpen:true,missionLoading:true,notice:''},()=>{
     if(opening)wx.pageScrollTo?.({selector:'#mission-picker',duration:this.data.motion==='quiet'?0:180})
   })
   try{
     const response=await api.get(books.root(book)+'/mission',this.missionParams())
     if(this.disposed||this.bookId!==book)return
     if(this.data.course?.next && response.lesson?.id!==this.data.course.next.id){
       const course=await api.get(books.root(book))
       if(this.disposed||this.bookId!==book)return
       this.setData({course, balance:course.balance, ...mapView(this,course,false), ...present(course.round)})
     }
     this.setData({missionView:this.presentMissions(response)},()=>studentNav.refresh(this))
   }catch(e){
     if(!this.disposed&&this.bookId===book)this.setData({missionView:null,notice:e.message})
   }finally{if(!this.disposed&&this.bookId===book)this.setData({missionLoading:false})}
 },
 presentMissions(response){
     const groups=response.groups.map(group=>({...group,games:group.games.map(game=>{
       const mode=this.task==='trial'?'trial':game.comparison||!group.required||group.passed?'practice':group.needs_repair?'repair':'formal'
       const current=response.run?.status==='active'&&response.run.game===game.id&&response.run.mode===mode
       const allowed=mode==='trial'?response.trial_count>0||current:current||(mode==='practice'?game.practice_left:mode==='repair'?group.repair_remaining&&game.repair_available:group.remaining)
       const {quotaBlocked,memberOffer}=books.missionQuota(response,group,game,mode,current)
       const entry=entries[game.id]
       return {...game,mode,current,quotaBlocked,memberOffer,allowed:!!allowed&&(response.ready||['practice','trial'].includes(mode)),name:entry?.name||game.id,
         cover:image(entry?.cover)||entry?.cover,
         caption:current?'继续上次':mode==='trial'?'使用体验券':mode==='repair'?'补错':mode==='practice'?'练一练':'开始挑战'}
     })}))
     return {...response,groups}
 },
 closeMissions(){
   const task=this.query?.task
   this.task=task==='trial'?'trial':task==='1'?'formal':''
   this.setData({missionOpen:false,notice:'',task:this.task},()=>studentNav.refresh(this))
 },
 async pickMission(e){
   const view=this.data.missionView
   const chosen=view?.groups.flatMap(group=>group.games).find(game=>game.id===e.currentTarget.dataset.id)
   if(chosen?.memberOffer){
     wx.navigateTo({url:'/pages/mall/detail?view=plus'})
     return
   }
   if(!chosen?.allowed||!view.lesson||this.data.missionLoading||this.data.busy)return
   const active=view.run?.status==='active'&&!chosen.current
   const replace=active&&view.run.charged
   if(replace&&!await confirm('切换玩法','切换会结束已计时的本局，已通过的能力和已记录的错题会保留。','确认切换'))return
   if(!replace&&!chosen.current&&this.task&&!await confirm(chosen.name,chosen.mode==='trial'?'开始后使用 1 张游戏体验券。':'确认进入这一课的玩法？',chosen.mode==='trial'?'使用并开始':'开始挑战'))return
   const query=api.query({mission:1,book:this.bookId,lesson:view.lesson.id,game:chosen.id,attempt:chosen.mode,replace:active?1:0})
   wx.navigateTo({url:'/gameplay/writing-desk/writing-desk?'+query,
     fail:()=>this.setData({notice:'暂时无法打开这款闯关玩法。'})})
 },
 async start(lesson_id){
   if(this.data.loading||this.data.refreshing||this.data.busy||!lesson_id)return
   if(this.data.guestMap){this.openSignin();return}
   this.setData({busy:true,notice:'',pending:false})
   try{
     const course=await api.post(`${books.root(this.bookId)}/rounds`,{lesson_id})
     if(this.disposed)return
     this.wantPlay=true;this.attempt=null
     this.setData({course,units:units(course),balance:course.balance,playing:true,...present(course.round)},()=>studentNav.refresh(this))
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
   const {item}=this.data.round
   const typed=e.detail.value.replace(/[^a-z]/gi,'').toLowerCase().slice(0,item.slots)
   if(typed===this.data.typed)return typed
   cancelCheck(this)
   this.setData({typed,notice:''})
   if(typed.length===item.slots)queueCheck(this,()=>{
     if(this.data.round?.item?.id===item.id&&this.data.typed===typed)this.spell()
   })
   return typed
 },
 clearSpelling(){
   if(!this.canAct()||this.data.round.item.kind!=='spell')return
   cancelCheck(this)
   this.setData({typed:'',notice:''})
 },
 focusSpelling(){if(this.canAct())this.setData({spellFocus:true})},
 blurSpelling(){this.setData({spellFocus:false})},
 spell(){
   if(this.canAct()&&this.data.typed.length===this.data.round.item.slots&&!(this.data.notice&&this.data.feedback?.tone==='retry')){
     cancelCheck(this)
     return this.submit('spell',{text:this.data.typed})
   }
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
       patch.feedback={tone:'retry'}
       patch.notice={match:'这两张卡意思不同，再找找。',spell:'密码还不对，检查一下字母。',phrase:'再读一遍中文，换一个词组试试。',sentence:'这个词块不在这里，试试另一个。'}[body.action]
     }else if(last.verdict==='correct'){
       patch.feedback={tone:'correct',line:last.line,meaning:last.meaning}
       patch.notice=body.action==='spell'?'密码正确，门打开了！':'答对了！'
     }else{
       patch.feedback={tone:'placed'}
       patch.notice='接好一块，继续拼下一块。'
     }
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
