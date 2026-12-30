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
const choose=id=>api.post(path+'/selection',{book_id:id})
let guestBook=null,adopting=null
function rememberGuest(book){guestBook=book}
function guestSelection(){return guestBook}
async function shelf(options,includeStudy=false){
  const list=await loadShelf(options)
  return includeStudy?list:{...list,items:list.items.filter(b=>!b.self_study)}
}
async function loadShelf(options){
  // Only an explicit guest selection follows the learner through login, including login from home.
  const pending=guestBook
  const list=await api.get(path,options)
  if(!pending)return list
  if(list.selected===pending.id||!list.items.some(book=>book.id===pending.id&&!book.self_study)){
    if(guestBook===pending)guestBook=null
    return list
  }
  if(guestBook===pending){
    if(!adopting)adopting=choose(pending.id).finally(()=>{adopting=null})
    await adopting
    if(guestBook===pending)guestBook=null
  }
  return api.get(path,options)
}
function resolved(list,id){return list.items.find(book=>book.id===id)||list.items.find(book=>book.id===list.selected)||list.items[0]}
// Keep a deep link (e.g. PK) until the learner changes the active textbook.
function pageBook(page,list){
  if(page.shelfSelection!==undefined&&page.shelfSelection!==list.selected)page.requestedBook=''
  page.shelfSelection=list.selected
  return resolved(list,page.requestedBook)
}
async function current(options){
  const list=await shelf(guestBook?options:{...options,current:1})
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
const bookCover=book=>cover(book.id,book.self_study?'':book.cover_url)
function picker(list,id,state={}){
  const selected=list.find(b=>b.id===id)
  const rows=list.map(b=>({id:b.id,goal:b.stage||'其他',group:b.edition||'其他版本',kind:'textbook',units:[],
    wordCount:null,title:b.volume?.length>2?b.volume:b.title,cover:bookCover(b),
    editionNote:b.catalog_only?'待审核':b.practiceUnavailable?'词对不足':''}))
  const stages=[...new Set(['小学','初中','高中',...rows.map(b=>b.goal)])]
  const goal=stages.includes(state.goal)?state.goal:selected?.stage||rows[0]?.goal||stages[0]
  const picked=selection(rows,goal,{id,group:state.group||selected?.edition})
  // The general material picker also returns an empty "units" field. Keep map nodes intact.
  const {group,groupOptions,volumeCards}=picked
  const index=new Map(list.map(b=>[b.id,b]))
  for(const card of volumeCards){
    const book=index.get(card.id)
    card.selfStudy=!!book.self_study&&!book.catalog_only
    if(book.stage==='高中'&&book.grade_label)card.caption=book.grade_label+' · '+book.volume
  }
  const publisher=index.get(volumeCards[0]?.id)?.publisher||''
  return {goal,group,groupOptions,volumeCards,publisher,stages,volumeCount:volumeCards.length}
}
function activeRun(mission,id){
  return [mission?.run,mission?.other_run].find(run=>run?.status==='active'&&(!id||run.game===id))
}
function gameOption(mission,skill,game,id){
  const run=activeRun(mission,id)
  const active=!!run&&run.mode!=='trial'
  const advances=!!game&&!mission.completed&&!game.comparison&&!game.book_practice&&!game.unit_practice&&
    (game.advances??(skill?.required&&!skill.passed&&mission.ready))
  const remaining=game?.remaining??game?.practice_left
  const quotaBlocked=!!game&&!active&&remaining===0
  const allowed=active||!!game&&!quotaBlocked
  const label=active?'继续上次':!game?'本册暂无可用题目':quotaBlocked?'今日次数已用完':
    advances?'达标过关':game.extension?'原创拓展':game.unit_practice?'本单元巩固':game.book_practice?'全册巩固':
    game.comparison?'自主对照':mission.completed?'通关复习':'全册巩固'
  return {mode:'learn',active,advances,allowed,label,quotaBlocked,memberOffer:quotaBlocked&&!mission.plus,remaining,
    alternative:!quotaBlocked?'':mission.can_review?'免费复习已学内容':'换个游戏练',
    quotaText:!active&&allowed&&Number.isInteger(remaining)?'本游戏剩 '+remaining+' 次':''}
}
module.exports={root,gamesPage,mapPage,pickerPage,unitMatchPage,shelf,resolved,current,lessonFromQuery,preview,picker,bookCover,content,contentPage,openPracticePicker,
  activeRun,gameOption,pageBook,rememberGuest,guestSelection,choose}
