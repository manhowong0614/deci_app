const storageKey='deci.lobby.layout.v2',legacyStorageKey='deci.lobby.layout.v1'
const entries=[
 ['garden','小得农场','garden','garden'],['dictionary','快查单词','search','dictionary'],
 ['review','复习计划','review','review'],['daily','每日挑战','hint','contest'],
 ['gift','今日福利','gift','lottery'],['share','邀请伙伴','friends','inviteFriends'],
 ['checkin','签到打卡','calendar','checkIn'],['records','排行榜','trophy','records'],
 ['shop','商店','shop','wallet'],['tools','教材地图','map','openCourseMap'],['profile','我的','profile','profile']
].map(([id,title,icon,action])=>({id,title,icon,action}))
const defaultIds=entries.map(e=>e.id)
function normalize(saved){
 const valid=Array.isArray(saved)?saved:[],ids=[]
 const movable=defaultIds.filter(id=>id!=='garden'&&id!=='tools')
 for(const value of valid){const id=value==='wrong'?'daily':value;if(movable.includes(id)&&!ids.includes(id))ids.push(id)}
 const order=ids.concat(movable.filter(id=>!ids.includes(id)))
 for(const id of ['garden','tools'])order.splice(defaultIds.indexOf(id),0,id)
 return order
}
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))

// Coordinates are relative to the safe area. Reserve space for the controls and
// bottom row first, then distribute the four pairs evenly around the mascot.
function viewport(width=375,height=720,safeBottom=0,navHeight=46,progress=false){
 const h=Math.max(456,Math.round(height-safeBottom))
 const w=Math.round(width)
 // 390 × 844 design. Scale vertically on short screens and limit the
 // horizontal spread on tablets. The safe area excludes both system bars.
 const zoom=clamp(Math.min(w/390,(h-navHeight)/720),.63,1.22)
 const span=Math.min(w,Math.round(430*zoom+54))
 const inset=(w-span)/2
 const gap=Math.round(3*zoom)
 const label=clamp(Math.round(14*zoom),11,17)
 const entryWidth=Math.min(Math.round(span*.214),Math.max(60,label*4+26))
 const edge=Math.round(span*.018)
 const bottomHeight=Math.round(82*zoom)
 const bottom=h-gap-bottomHeight
 const playHeight=Math.max(44,Math.round(54*zoom))
 const cardHeight=playHeight+Math.max(48,Math.round(77*zoom))+(progress?Math.round(48*zoom):0)
 const cardTop=bottom-Math.round(18*zoom)-cardHeight
 const space=cardTop-navHeight
 const entryHeight=Math.min(Math.round(86*zoom),Math.floor((space-10)/4))
 const padding=Math.max(2,Math.round((space-4*entryHeight)*.34))
 const step=(space-padding-Math.round(12*zoom)-entryHeight)/3
 const slots=[]
 for(let i=0;i<4;i++){
  const y=Math.round(navHeight+padding+step*i)
  for(const x of [inset+edge,w-inset-edge-entryWidth])slots.push({x,y,width:entryWidth,height:entryHeight})
 }
 for(const ratio of [.205,.5,.795]){
  slots.push({x:Math.round(inset+span*ratio-entryWidth/2),y:bottom,width:entryWidth,height:bottomHeight})
 }
 const center=span-2*(edge+entryWidth)
 const logoHeight=Math.min(Math.round(98*zoom),Math.floor(space*.225))
 const speechTop=navHeight+logoHeight-7
 const speechHeight=Math.round(40*zoom)
 const artTop=speechTop+speechHeight+Math.round(20*zoom)
 const artSize=Math.floor(Math.min(center*1.12,cardTop-artTop-4,227*zoom))
 const mascotSize=Math.floor(Math.min(center,artSize*.79))
 const mascotTop=Math.round(artTop+(artSize-mascotSize)/2)
 const iconSize=size=>Math.min(size-Math.ceil(1.6*label)-2,entryWidth-4,Math.round(57*zoom))
 return {width:w,height:h,navHeight,slots,label,entryIcon:iconSize(entryHeight),bottomIcon:iconSize(bottomHeight),
  cardTop,cardHeight,logoHeight,speechHeight,speechTop,artTop,artSize,playHeight,mascotTop,mascotSize,
  speechWidth:Math.min(Math.round(186*zoom),center),gap}
}
function geometry(width,height,safeBottom,navHeight,progress){
 return viewport(width,height,safeBottom,navHeight,progress).slots
}
function bounds(id,v){
 const index=defaultIds.indexOf(id)
 const {width,height}=v.slots[index]
 const minX=6,maxX=Math.max(minX,v.width-width-6),minY=v.navHeight+2,maxY=v.height-height-v.gap
 return {width,height,bottom:index>=8,minX,maxX,minY,maxY}
}
function encode(id,x,y,v){const b=bounds(id,v);return {x:clamp((x-b.minX)/(b.maxX-b.minX||1),0,1),y:clamp((y-b.minY)/(b.maxY-b.minY||1),0,1),free:true}}
function defaults(v,legacy){
 const positions={},order=normalize(legacy)
 order.forEach((id,i)=>{
  const slot=v.slots[i]
  positions[id]={...encode(id,slot.x,slot.y,v),free:id!==defaultIds[i]}
 })
 return positions
}
function resolve(saved,v,legacy){
 const positions=saved?.version===2||saved?.version===3?saved.positions:null
 const result=defaults(v,positions?undefined:legacy)
 for(const id of defaultIds){
  const p=positions?.[id]
  if(p&&(id!=='tools'||saved.version===3)&&p.free!==false&&Number.isFinite(p.x)&&Number.isFinite(p.y))result[id]={x:clamp(p.x,0,1),y:clamp(p.y,0,1),free:true}
 }
 return result
}
function place(positions,v){
 return entries.map((entry,index)=>{
  const b=bounds(entry.id,v),p=positions[entry.id]
  const rect=p?.free?{x:b.minX+p.x*(b.maxX-b.minX),y:b.minY+p.y*(b.maxY-b.minY),
   width:b.width,height:b.height}:v.slots[index]
  return {...entry,...rect,bottom:b.bottom,style:style(rect,v)}
 })
}
function style(rect,v){
 const {x,y,width,height}=rect
 // Keep centers relative while the native window and the rendered page resize.
 const center=(offset,size,total)=>'calc('+((offset+size/2)*100/total).toFixed(4)+'% - '+size/2+'px)'
 const left=v?center(x,width,v.width):x+'px'
 const top=v?center(y,height,v.height):y+'px'
 return 'left:'+left+';top:'+top+';width:'+width+'px;height:'+height+'px'
}
function move(id,origin,dx,dy,v){const b=bounds(id,v);return {x:clamp(origin.x+dx,b.minX,b.maxX),y:clamp(origin.y+dy,b.minY,b.maxY),width:b.width,height:b.height}}
function overlaps(a,b){return Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)+2&&Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y)+2}
function snapshot(positions){return {version:3,positions:Object.fromEntries(defaultIds.map(id=>[id,{...positions[id]}]))}}
module.exports={storageKey,legacyStorageKey,entries,defaultIds,normalize,geometry,viewport,bounds,encode,defaults,resolve,place,style,move,overlaps,snapshot}
