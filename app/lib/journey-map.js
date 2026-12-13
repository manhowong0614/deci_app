const {image}=require('./image-assets')
const art=theme=>image('/assets/scenes/'+(theme==='island'?'garden':'trail')+'.svg')
function sections(nodes,chapters=[]){
  const configured=chapters.length?chapters:[{id:'first',title:'森林启程',theme:'forest',units:nodes.map(n=>n.id)}]
  const result=[]
  for(const c of configured){
    const group=c.units.map(id=>nodes.find(n=>n.id===id)).filter(Boolean)
    for(let at=0;at<group.length;at+=4){const subset=group.slice(at,at+4)
      result.push({id:c.id+'-'+at,title:c.title,theme:c.theme||'forest',art:art(c.theme),number:result.length+1,
        nodes:subset.map((n,i)=>({...n,nodeIndex:nodes.indexOf(n),side:i%2?'right':'left',top:22+i*21})),
        subtitle:subset[0]?.title||'',open:subset.some(n=>n.unlocked)})}
  }
  return result
}
module.exports={sections,art}
