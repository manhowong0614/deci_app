const {image}=require('./image-assets')
const {games}=require('./training')
const {practicePick,practiceLabel}=require('./training-missions')
const categories=[{id:'H',label:'听',title:'听力探索',note:'用耳朵发现世界'},{id:'S',label:'说',title:'开口表达',note:'把想法说给伙伴听'},{id:'R',label:'读',title:'阅读冒险',note:'在故事里读懂词义'},{id:'W',label:'写',title:'书写创造',note:'让每个词各就各位'}]
function catalog(category='H',search='',unitGames){
  const term=search.trim().toLowerCase(),all=games.map((g,i)=>{
    const item=unitGames?.find(item=>item.id===g.id),pick=practicePick(item)
    const availability=unitGames?(pick?'预计 '+practiceLabel(pick):item?.practice?.pool?'词量不足':'本单元暂无题'):''
    return {...g,animal:g.character,cover:image('/assets/game-covers/'+g.id+'.jpg'),availability}
  })
  return {catalogCategory:category,catalogSearch:search,catalogCategories:categories.map(c=>({...c,count:all.filter(g=>g.category===c.id).length})),
    catalogHeading:categories.find(c=>c.id===category)?.title||'全部场景',catalogNote:categories.find(c=>c.id===category)?.note,
    catalogItems:all.filter(g=>g.category===category&&(!term||(g.name+g.guide+g.id).toLowerCase().includes(term)))}
}
module.exports={catalog,categories}

