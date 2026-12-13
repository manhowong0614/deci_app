const api=require('./api')
const {selection}=require('./materials')
const {cover}=require('./material-covers')
const path='/course-route-books'
const root=id=>'/course-route/'+encodeURIComponent(id)
const gamesPage='/pages/course-games/course-games'
const mapPage='/pages/course-route/course-route?view=map'
const pickerPage=mapPage+'&picker=1'
const unitMatchPage=(book,unit,lesson)=>'/gameplay/writing-desk/writing-desk?'
  +api.query({mission:1,direct:1,book,unit,lesson,game:'match',attempt:'unit-match'})
function openPracticePicker(source, book, onSelect){
  wx.navigateTo({url:pickerPage+'&'+api.query({source,book}),
    events:{practiceBookSelected:({id})=>onSelect(id)},
    fail:()=>wx.showToast?.({title:'教材页暂时打不开，请重试',icon:'none'})})
}
const shelf=options=>api.get(path,options)
function resolved(list,id){return list.items.find(book=>book.id===id)||list.items.find(book=>book.id===list.selected)||list.items[0]}
async function current(options){
  const list=await shelf(options)
  const book=resolved(list)
  return options?.progress&&book?{...book,progress:list.progress||null}:book||null
}
// WeChat may pass percent escapes through to a page's onLoad options.
function lessonFromQuery(value){
  if(typeof value!=='string')return value
  try{return decodeURIComponent(value)}
  catch{return value}
}
const preview=id=>api.coursePreview('GET','/course-map'+(id?'?book='+encodeURIComponent(id):''))
const contentQuery=({book,unit,lesson,section})=>api.query({book,unit,lesson,section})
const content=scope=>api.coursePreview('GET','/book-content?'+contentQuery(scope))
const contentPage=scope=>'/pages/course-content/course-content?'+contentQuery(scope)
const bookCover=book=>/^\/deci\/v1\/course-preview\/media\/(?:[a-z0-9-]{1,120}\/)?[a-z0-9-]{1,64}$/.test(book.cover_url||'')
  ?api.resource(book.cover_url):cover(book.id,book.cover_url)
function picker(list,id,state={}){
  const selected=list.find(b=>b.id===id)
  const rows=list.map(b=>({id:b.id,goal:b.stage||'其他',group:b.edition||'其他版本',kind:'textbook',units:[],
    wordCount:null,title:b.volume?.length>2?b.volume:b.title,cover:bookCover(b),editionNote:b.practiceUnavailable?'词对不足':''}))
  const stages=[...new Set(['小学','初中','高中',...rows.map(b=>b.goal)])]
  const goal=stages.includes(state.goal)?state.goal:selected?.stage||rows[0]?.goal||stages[0]
  const picked=selection(rows,goal,{id,group:state.group||selected?.edition})
  return {...picked,stages,volumeCount:picked.volumeCards.length}
}
function missionQuota(mission,skill,game,mode,active){
  const remaining=mode==='practice'?game?.practice_left:mode==='repair'?skill?.repair_remaining:skill?.direct_remaining
  const quotaBlocked=!!game&&!active&&mode!=='trial'&&remaining===0
    &&(mode!=='repair'||game.repair_available)&&(mode!=='formal'||mission.ready)
  return {remaining,quotaBlocked,memberOffer:quotaBlocked&&!mission.plus}
}
function gameOption(mission,skill,game,id){
  const required=skill?.required&&!skill.passed&&!mission.completed&&!game.comparison&&!game.book_practice
  const active=mission?.run?.status==='active'&&mission.run.game===id
  const mode=active?mission.run.mode:required?(skill.needs_repair?'repair':'formal'):'practice'
  const allowed=!!game&&(mode==='practice'?game.practice_left:mode==='repair'?skill.repair_remaining&&game.repair_available:mission.ready&&skill.remaining)
  const {remaining,quotaBlocked,memberOffer}=missionQuota(mission,skill,game,mode,active)
  const label=active?'继续上次':!game?'本册暂无可用题目':mode==='repair'&&!game.repair_available?'请选有错题的玩法':
    mode==='formal'&&!mission.ready?'本课题源待补':quotaBlocked?'今日机会已用完':
    mode==='repair'?'补错复测':mode==='formal'?'本课必练':game.book_practice?'全册练习':'拓展练习'
  return {mode,active,allowed:active||!!allowed,label,memberOffer,quotaBlocked,
    quotaText:!active&&allowed&&Number.isInteger(remaining)?'今日剩 '+remaining+' 次':''}
}
module.exports={root,gamesPage,mapPage,pickerPage,unitMatchPage,shelf,resolved,current,lessonFromQuery,preview,picker,bookCover,content,contentPage,openPracticePicker,
  missionQuota,gameOption,
  choose:id=>api.post(path+'/selection',{book_id:id})}
