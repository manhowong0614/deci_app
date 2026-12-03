const {games}=require('./training')
const categories=[{id:'H',label:'听',title:'听力探索',note:'用耳朵发现世界'},{id:'S',label:'说',title:'开口表达',note:'把想法说给伙伴听'},{id:'R',label:'读',title:'阅读冒险',note:'在故事里读懂词义'},{id:'W',label:'写',title:'书写创造',note:'让每个词各就各位'}]
const animals=['狐獴','水獭','啄木鸟','海豚','河狸','鹦鹉','浣熊','企鹅','松鼠','仓鼠','兔子','熊猫','变色龙','猫头鹰','狐狸','雪豹','蜜蜂','蚂蚁','鼹鼠','蝙蝠','蜘蛛','螃蟹','信鸽','章鱼']
function levelAvailability(game){
  return ['low','medium','high'].filter(level=>game?.level_counts?.[level]||game?.cold_level_counts?.[level])
}
function catalog(category='H',search='',unitGames){
  const term=search.trim().toLowerCase(),all=games.map((g,i)=>{
    const levels=levelAvailability(unitGames?.find(item=>item.id===g.id))
    const availability=unitGames?(levels.length?'可练 '+levels.length+' / 3 档':'本单元暂无题'):''
    return {...g,animal:animals[i],cover:'/assets/game-covers/'+g.id+'.jpg',availability}
  })
  return {catalogCategory:category,catalogSearch:search,catalogCategories:categories.map(c=>({...c,count:all.filter(g=>g.category===c.id).length})),
    catalogHeading:categories.find(c=>c.id===category)?.title||'全部场景',catalogNote:categories.find(c=>c.id===category)?.note,
    catalogItems:all.filter(g=>g.category===category&&(!term||(g.name+g.guide+g.id).toLowerCase().includes(term)))}
}
module.exports={catalog,categories,levelAvailability}

