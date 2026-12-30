// Edition labels include the editor where the catalogue distinguishes two series.
const schools={primary:'小学',junior:'初中',senior:'高中'}
const labelFor=b=>schools[b.goal]||b.goalName||''
const clean=s=>String(s||'').replace(/\s+/g,'').toLowerCase()
const digits=s=>s.replace(/([一二三四五六七八九])(?=年级)/g,c=>'一二三四五六七八九'.indexOf(c)+1)

function initialStage(books,current){
  const active=books.find(x=>x.id===current?.id&&x.kind===current.kind)
  return active?.goal&&schools[active.goal]?active.goal:
    Object.keys(schools).find(goal=>books.some(b=>b.goal===goal))||'all'
}
function matches(b,query){
  const title=[b.group,b.title,b.publisher,b.grade,b.editor,b.course,labelFor(b)].filter(Boolean).join(' ')
  const fields=digits(clean(title))
  return query.trim().split(/\s+/).every(q=>fields.includes(digits(clean(q))))
}
function select(shelf,stage,edition,query){
  const eligible=schools[stage]?shelf.filter(b=>b.goal===stage):shelf
  const editions=[...new Set(eligible.map(b=>b.group).filter(Boolean))]
  const books=eligible.filter(b=>(!edition||b.group===edition)&&matches(b,query))
  return {editions,books}
}
function chips(p,v,ic){
  if(p.kind===2||!p.editions.length)return null
  const labels=['全部',...p.editions]
  const cols=labels.some(s=>s.length>5)?3:4
  const folded=labels.length>cols*2
  const count=folded&&!p.expanded?cols*2-1:labels.length
  const visible=labels.slice(0,count).map((text,i)=>({text,i}))
  const active=p.edition?labels.indexOf(p.edition):0
  if(active>=count)visible[count-1]={text:labels[active],i:active}
  const options=visible.map(({text,i})=>v('edition'+(i===active?' selectedEdition':''),text,'edition:'+i))
  if(folded){
    const toggle=v('edition fold'+(p.expanded?' expanded':''),ic('next',15,'muted'),'expandEditions')
    toggle.label=p.expanded?'收起版本':'展开全部版本'
    options.push(toggle)
  }
  return v('editions columns'+cols,options)
}
function name(b){
  if(!b.group||b.title.includes(b.group)||b.kind==='dictionary')return b.title
  return b.group+' · '+b.title
}
function render(p,ui,portion,more){
  const {v,ic,search,mut,note,cover,gold}=ui
  const current=p.state.book
  const tabs=[['all','全部'],...Object.entries(schools),['dictionary','词汇书']]
  if(current)tabs.push(['current','在学'])
  const nav=v('top shelfHead',[v('shelfBack',ic('back',21),'back'),'教材与词书'])
  nav.nodes[0].label='返回'
  const stages=v('stages',tabs.map(([id,text])=>v('stage'+(id===p.stage?' activeStage':''),text,'stage:'+id)))
  const items=portion(p.books,(b,i)=>{
    const active=b.id===current?.id&&b.kind===current.kind
    const info=[labelFor(b),b.publisher||b.editionNote?.replace(' ›','')||b.grade].filter(Boolean)
    const count=Number.isFinite(b.wordCount)&&b.wordCount>0?b.wordCount+' 词':null
    return v('volume',[
      cover(b),
      v('trim',[v('volumeName',name(b)),info.length?mut(info.join(' · ')):null,count&&v('wordCount',count)]),
      active?gold(['在学 ',ic('check',15,'key')]):ic('next',16,'muted')
    ],'book:'+i)
  })
  const reset=p.filter||p.edition
  return [nav,search('filter','搜索教材、出版社或册次',p.filter),stages,chips(p,v,ic),
    items,more(p.books.length),
    !items.length&&v('center padTop',[note(reset?'没有匹配的书。':'这个分类暂时没有可选的书。'),
      v('pill pad',reset?'清除筛选':'查看全部教材',reset?'clearShelf':'stage:all')])]
}
module.exports={initialStage,select,render}
