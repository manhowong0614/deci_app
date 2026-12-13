const {register,api}=require('../../lib/screen')
const books=require('../../lib/course-books')
const {cancelCheck,queueCheck}=require('../../lib/answer-completion')
const route='/pages/course-route/course-route?resume=1'
const groups=[['wrong','错题补练','按认词、拼写、词组和句子，补练答错的地方。'],
 ['unseen','未练内容','补练已通关关卡里还没练过的内容。'],['due','跨日复测','到期再测，看看隔了一段时间还记不记得。']]
const labels={match:'认词',spell:'拼写',phrase:'词组',sentence:'句子'}
const showPlan=plan=>groups.map(([id,name,text])=>({id,name,text,...plan.groups[id]}))
const roundView=round=>({round,kindLabel:labels[round?.item?.kind]||'',typed:'',pending:false,notice:''})

register({
 data:{plan:null,cards:[],round:null,kindLabel:'',typed:'',busy:false,pending:false,notice:''},
 onLoad(query){
  this.scope={...(query.unit_id?{unit_id:query.unit_id}:{}),...(query.lesson_id?{lesson_id:query.lesson_id}:{})}
  this.setData({unitNo:Number(query.unit_no)||0,lessonNo:Number(query.lesson_no)||0})
 },
 onHide(){cancelCheck(this)},
 onUnload(){cancelCheck(this)},
 openCompanion(){if(!this.data.busy)wx.switchTab({url:'/pages/station/station'})},
 async fetchView(){
  if(!this.book){
   this.book=books.resolved(await books.shelf(),this.query?.book)
   if(!this.book)throw new Error('暂时没有可复习的教材。')
  }
  const plan=await api.get(books.root(this.book.id)+'/review',this.scope)
  this.intent=null
  const active=this.mode?plan.groups[this.mode]?.active:null
  return {plan,book:this.book,cards:showPlan(plan),...roundView(active||null)}
 },
 async start(e){
  const mode=e.currentTarget.dataset.mode
  if(this.data.busy||this.data.refreshing||!groups.some(group=>group[0]===mode))return
  this.setData({busy:true,notice:''})
  try{
   const round=await api.post(books.root(this.book.id)+'/review/rounds',{mode,...this.scope})
   if(this.disposed)return
   this.mode=mode;this.intent=null;this.setData(roundView(round))
  }catch(e){
   if(this.disposed)return
   if(e.code==='COURSE_REVIEW_EMPTY'){await this.reload();return}
   if(e.code==='LOGIN_REQUIRED'){this.openSignin();return}
   this.setData({notice:e.message||'暂时没能打开复习，可以再试一次。'})
  }finally{if(!this.disposed)this.setData({busy:false})}
 },
 async dashboard(){
  if(this.data.busy)return
  cancelCheck(this)
  this.mode=null;this.intent=null
  this.setData(roundView(null));await this.reload()
 },
 learn(){
  if(this.data.busy)return
  const go=()=>wx.redirectTo({url:route+(this.book?'&book='+encodeURIComponent(this.book.id):'')})
  if(this.query?.from==='route'&&wx.navigateBack)wx.navigateBack({delta:1,fail:go});else go()
 },
 type(e){
  const {round,busy,pending}=this.data
  if(round?.item?.kind!=='spell'||busy||pending||round.feedback||this.data.refreshing)return this.data.typed
  const typed=e.detail.value.replace(/[^a-z]/gi,'').toLowerCase().slice(0,round.item.slots)
  if(typed===this.data.typed)return typed
  cancelCheck(this)
  this.setData({typed})
  if(typed.length===round.item.slots)queueCheck(this,()=>{
   if(this.data.round?.id===round.id&&this.data.round?.revision===round.revision&&this.data.typed===typed)this.spell()
  })
  return typed
 },
 spell(){
  const {typed,round}=this.data
  if(round?.item?.kind==='spell'&&!round.feedback&&typed.length===round.item.slots){
   cancelCheck(this)
   return this.submit('answer',{text:typed})
  }
 },
 choose(e){if(this.data.round?.item)return this.submit('answer',{choice:e.currentTarget.dataset.id})},
 next(){if(this.data.round?.feedback)return this.submit('next',{})},
 submit(action,fields){
  if(this.data.busy||!this.data.round||this.intent)return
  const {id,revision}=this.data.round
  this.intent={id,body:{action,revision,...fields}}
  return this.send()
 },
 async send(){
  if(this.disposed||this.data.busy||!this.intent)return
  const {id,body}=this.intent
  this.setData({busy:true,pending:false,notice:''})
  try{
   const round=await api.post(`${books.root(this.book.id)}/review/rounds/${id}/actions`,body)
   if(this.disposed)return
   this.intent=null;this.setData(roundView(round))
  }catch(e){
   if(this.disposed)return
   if(e.code==='NOT_FOUND'||e.code==='STALE_REVISION'||e.code==='LOGIN_REQUIRED'){
    this.intent=null;await this.reload();return
   }
   if(e.status&&e.status<500){this.intent=null;this.setData({notice:e.message});return}
   this.setData({pending:true,notice:'刚才没有收到结果，可以再试一次。'})
  }finally{if(!this.disposed)this.setData({busy:false})}
 },
})
