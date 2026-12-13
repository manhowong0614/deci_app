const layout=require('./lobby-layout')
function point(e){const p=e?.touches?.[0]||e?.changedTouches?.[0];return p&&Number.isFinite(p.clientX??p.pageX)&&Number.isFinite(p.clientY??p.pageY)?{x:p.clientX??p.pageX,y:p.clientY??p.pageY}:null}
function refresh(page){
 const info=wx.getWindowInfo?.()||wx.getSystemInfoSync?.()||{}
 const width=info.windowWidth||375,height=info.windowHeight||720,safe=Math.max(0,(info.screenHeight||height)-(info.safeArea?.bottom||info.screenHeight||height))
 page.lobbyViewport=layout.viewport(width,height,safe,page.data.studentNav?.height||68)
 if(!page.lobbyPositions)page.lobbyPositions=layout.resolve(page.savedLobbyLayout,page.lobbyViewport,page.legacyLobbyOrder)
 else{const defaults=layout.defaults(page.lobbyViewport);for(const id of layout.defaultIds)if(page.lobbyPositions[id]?.free===false)page.lobbyPositions[id]=defaults[id]}
 const available=height-safe,short=available<=700
 const playHeight=Math.round(Math.min(54,Math.max(44,Math.min(width*.125,available*.08)))),bookHeight=34
 const progressSpace=page.data.courseProgress?26:0
 const play=Math.min(available*(short?.69:.7),available-(short?80:96)-6-playHeight-bookHeight-5-progressSpace)
 const mascotTop=available*.3,mascotSize=Math.min(width*.5,Math.max(0,play-mascotTop-8))
 page.setData({lobbyEntries:layout.place(page.lobbyPositions,page.lobbyViewport),lobbyCompact:available<610,
  playStyle:'top:'+play+'px;--lobby-play-height:'+playHeight+'px',hintStyle:'top:'+(play+playHeight+5+progressSpace)+'px',
  mascotStyle:'top:'+mascotTop+'px;left:'+((width-mascotSize)/2)+'px;width:'+mascotSize+'px;height:'+mascotSize+'px',
  speechStyle:'top:'+Math.max((page.data.studentNav?.height||68)+8,mascotTop-42)+'px'})
}
function init(page){try{page.savedLobbyLayout=wx.getStorageSync(layout.storageKey);page.legacyLobbyOrder=wx.getStorageSync(layout.legacyStorageKey)}catch{}refresh(page)}
function clearDrag(page){page.dragState=null;page.setData({dragId:'',dragOverlap:false,selectedEntry:''})}
const methods={
 beginLayoutEdit(e){
  if(this.data.authOpen||this.data.layoutEditing)return
  this.editBackup=layout.snapshot(this.lobbyPositions);this.ignoreLobbyTapUntil=Date.now()+450
  this.setData({layoutEditing:true,selectedEntry:'',dragId:'',dragOverlap:false,layoutMessage:'自由拖动图标，松手放在喜欢的位置'})
  if(e?.currentTarget?.dataset?.id)this.beginLobbyDrag(e)
 },
 cancelLayoutEdit(){clearDrag(this);this.lobbyPositions=layout.resolve(this.editBackup,this.lobbyViewport);refresh(this);this.setData({layoutEditing:false});this.ignoreLobbyTapUntil=Date.now()+300},
 finishLayoutEdit(){
  if(this.dragState)this.endLobbyDrag()
  try{wx.setStorageSync(layout.storageKey,layout.snapshot(this.lobbyPositions));this.setData({layoutEditing:false,selectedEntry:''});this.editBackup=null;this.ignoreLobbyTapUntil=Date.now()+300;wx.showToast({title:'首页布局已保存',icon:'none'})}
  catch{this.setData({layoutMessage:'布局暂未保存，请重试'})}
 },
 restoreLobbyLayout(){clearDrag(this);this.lobbyPositions=layout.defaults(this.lobbyViewport);refresh(this);this.setData({layoutMessage:'已恢复默认，点完成保存'})},
 tapLobbyEntry(e){
  if(Date.now()<(this.ignoreLobbyTapUntil||0))return
  const id=e.currentTarget.dataset.id,entry=layout.entries.find(row=>row.id===id);if(!entry)return
  if(this.data.layoutEditing){this.setData({selectedEntry:id,layoutMessage:'拖动这个图标到任意位置'});return}
  if(entry.action==='share')return
  const action=this[entry.action];if(typeof action==='function')return action.call(this)
 },
 beginLobbyDrag(e){
  if(!this.data.layoutEditing)return
  const p=point(e),id=e.currentTarget.dataset.id,origin=this.data.lobbyEntries.find(row=>row.id===id);if(!p||!origin)return
  this.dragState={id,start:p,origin:{x:origin.x,y:origin.y},moved:false};this.setData({selectedEntry:id})
 },
 moveLobbyIcon(e){
  const state=this.dragState,p=point(e);if(!state||!p)return
  const dx=p.x-state.start.x,dy=p.y-state.start.y;if(Math.hypot(dx,dy)<7&&!state.moved)return
  state.moved=true;state.preview=layout.move(state.id,state.origin,dx,dy,this.lobbyViewport)
  const entry=layout.entries.find(row=>row.id===state.id),overlap=this.data.lobbyEntries.some(row=>row.id!==state.id&&layout.overlaps(state.preview,row))
  this.setData({dragId:state.id,dragIcon:entry.icon,dragTitle:entry.title,dragStyle:layout.style(state.preview),dragOverlap:overlap,layoutMessage:overlap?'这里与其他图标重叠，可继续挪开':'松手定位，其他图标保持原处'})
 },
 endLobbyDrag(e){
  const state=this.dragState;if(!state)return
  if(state.moved){if(point(e))this.moveLobbyIcon(e);const r=state.preview;this.lobbyPositions[state.id]=layout.encode(state.id,r.x,r.y,this.lobbyViewport);refresh(this);this.ignoreLobbyTapUntil=Date.now()+450;this.setData({layoutMessage:this.data.dragOverlap?'位置已保留，可再拖动避开重叠':'位置已保留，点完成保存'})}
  clearDrag(this)
 },
 cancelLobbyDrag(){clearDrag(this)}
}
module.exports={init,refresh,methods}
