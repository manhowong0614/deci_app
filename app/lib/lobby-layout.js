const storageKey='deci.lobby.layout.v2',legacyStorageKey='deci.lobby.layout.v1'
const entries=[
 ['garden','小得农场','garden','garden'],['dictionary','查单词','search','dictionary'],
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
function geometry(width=375,height=720,safeBottom=0,navHeight=68){
 height-=safeBottom
 const small=width<=350,short=height<=700,w=small?60:72,h=short?68:small?72:82,bh=short?70:small?76:86
 const start=Math.max(height*(short?.2:.21),navHeight+46),region=height*(short?.33:.35),step=Math.max(h+6,region*.35),left=12,right=width-12-w
 const slots=[]
 for(let row=0;row<4;row++)for(const x of [left,right])slots.push({x,y:start+step*row,width:w,height:h})
 for(const x of [26,(width-w)/2,width-26-w])slots.push({x,y:height-10-bh,width:w,height:bh})
 return slots
}
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
function viewport(width=375,height=720,safeBottom=0,navHeight=68){return {width,height:Math.max(1,height-safeBottom),navHeight}}
function bounds(id,v){
 const small=v.width<=350,short=v.height<=700,bottom=['shop','tools','profile'].includes(id)
 const width=small?60:72,height=bottom?(short?70:small?76:86):(short?68:small?72:82)
 const minX=6,maxX=Math.max(minX,v.width-width-6),minY=Math.min(v.navHeight+46,Math.max(0,v.height-height-10)),maxY=Math.max(minY,v.height-height-10)
 return {width,height,bottom,minX,maxX,minY,maxY}
}
function encode(id,x,y,v){const b=bounds(id,v);return {x:clamp((x-b.minX)/(b.maxX-b.minX||1),0,1),y:clamp((y-b.minY)/(b.maxY-b.minY||1),0,1),free:true}}
function defaults(v,legacy){const slots=geometry(v.width,v.height,0,v.navHeight),positions={},order=normalize(legacy),migrated=order.some((id,i)=>id!==defaultIds[i]);order.forEach((id,i)=>{positions[id]={...encode(id,slots[i].x,slots[i].y,v),free:migrated}});return positions}
function resolve(saved,v,legacy){
 const positions=saved?.version===2||saved?.version===3?saved.positions:null
 const result=defaults(v,positions?undefined:legacy)
 for(const id of defaultIds){
  const p=positions?.[id]
  if(p&&(id!=='tools'||saved.version===3)&&p.free!==false&&Number.isFinite(p.x)&&Number.isFinite(p.y))result[id]={x:clamp(p.x,0,1),y:clamp(p.y,0,1),free:true}
 }
 return result
}
function place(positions,v){return entries.map(e=>{const b=bounds(e.id,v),p=positions[e.id]||{x:0,y:0},x=b.minX+p.x*(b.maxX-b.minX),y=b.minY+p.y*(b.maxY-b.minY);return {...e,bottom:b.bottom,x,y,width:b.width,height:b.height,style:style({x,y,width:b.width,height:b.height})}})}
function style(r){return 'left:'+r.x+'px;top:'+r.y+'px;width:'+r.width+'px;height:'+r.height+'px'}
function move(id,origin,dx,dy,v){const b=bounds(id,v);return {x:clamp(origin.x+dx,b.minX,b.maxX),y:clamp(origin.y+dy,b.minY,b.maxY),width:b.width,height:b.height}}
function overlaps(a,b){return Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)+2&&Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y)+2}
function snapshot(positions){return {version:3,positions:Object.fromEntries(defaultIds.map(id=>[id,{...positions[id]}]))}}
module.exports={storageKey,legacyStorageKey,entries,defaultIds,normalize,geometry,viewport,bounds,encode,defaults,resolve,place,style,move,overlaps,snapshot}
