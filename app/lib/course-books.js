const api=require('./api')
const {selection}=require('./materials')
const {cover}=require('./material-covers')
const path='/course-route-books'
const root=id=>'/course-route/'+encodeURIComponent(id)
const mapPage='/pages/course-route/course-route?view=map'
const pickerPage=mapPage+'&picker=1'
const shelf=()=>api.get(path)
function resolved(list,id){return list.items.find(book=>book.id===id)||list.items.find(book=>book.id===list.selected)||list.items[0]}
const current=async()=>resolved(await shelf())||null
const preview=id=>api.coursePreview('GET','/course-map'+(id?'?book='+encodeURIComponent(id):''))
function picker(list,id,state={}){
  const selected=list.find(b=>b.id===id)
  const rows=list.map(b=>({id:b.id,goal:b.stage||'其他',group:b.edition||'其他版本',kind:'textbook',units:[],
    wordCount:null,title:b.volume?.length>2?b.volume:b.title,cover:cover(b.id,b.cover_url)}))
  const stages=[...new Set(['小学','初中','高中',...rows.map(b=>b.goal)])]
  const goal=stages.includes(state.goal)?state.goal:selected?.stage||rows[0]?.goal||stages[0]
  return {...selection(rows,goal,{id,group:state.group||selected?.edition}),stages}
}
module.exports={root,mapPage,pickerPage,shelf,resolved,current,preview,picker,choose:id=>api.post(path+'/selection',{book_id:id})}
