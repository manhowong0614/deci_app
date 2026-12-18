const layout=require('./lobby-layout')
const navigation=require('./student-nav')
function point(e){const p=e?.touches?.[0]||e?.changedTouches?.[0];return p&&Number.isFinite(p.clientX??p.pageX)&&Number.isFinite(p.clientY??p.pageY)?{x:p.clientX??p.pageX,y:p.clientY??p.pageY}:null}
const positive=n=>Number.isFinite(n)&&n>0
function windowMetrics(size){
 const {width,height,nav,bottom,menuLeft}=navigation.windowMetrics(size)
 return {width,height,top:nav.status,bottom,menuLeft}
}

function refresh(page){
 const v=layout.viewport(page.frame.width,page.frame.height,0,46,!!page.data.courseProgress)
 page.lobbyViewport=v
 if(!page.lobbyPositions)page.lobbyPositions=layout.resolve(page.savedLobbyLayout,v,page.legacyLobbyOrder)
 const {menuLeft}=page.windowMetrics
 const reserve=menuLeft>v.width/2&&menuLeft<v.width?Math.max(96,Math.ceil(v.width-menuLeft+8)):104
 const headerWidth=v.width-reserve
 const centerY=y=>(100*y/v.height).toFixed(4)+'%'
 const mascot={x:(v.width-v.artSize)/2,y:v.artTop,width:v.artSize,height:v.artSize}
 page.setData({
  freeLayout:Object.values(page.lobbyPositions).some(p=>p.free),
  lobbyEntries:layout.place(page.lobbyPositions,v),lobbyCompact:v.height<610,lobbyTight:v.height<530,
  lobbyHeaderClass:headerWidth<254?'header-compact header-narrow':headerWidth<315?'header-compact':'',
  lobbyStyle:'--lobby-top:'+page.windowMetrics.top+'px;--lobby-bottom:'+page.windowMetrics.bottom+'px;'+
   '--lobby-reserve:'+reserve+'px;--lobby-label:'+v.label+'px;--lobby-icon:'+v.entryIcon+'px;--lobby-dock-icon:'+v.bottomIcon+'px',
  logoStyle:'top:'+centerY(v.navHeight-7)+';height:'+v.logoHeight+'px',
  playStyle:'top:'+centerY(v.cardTop)+';height:'+v.cardHeight+'px;--lobby-play-height:'+v.playHeight+'px',
  mascotStyle:layout.style(mascot,v),
  speechStyle:'top:'+centerY(v.speechTop)+';width:'+v.speechWidth+'px;height:'+v.speechHeight+'px'
 })
}

// Window APIs may still describe the previous simulator or split-screen size.
// Measure the rendered safe area after the view layer has applied its insets.
function measure(page,size){
 const seq=page.measureSequence=(page.measureSequence||0)+1
 const info=page.windowMetrics=windowMetrics(size)
 const previous=page.frame
 page.frame={width:info.width||previous?.width||375,
  height:info.height?info.height-info.top-info.bottom:previous?.height||674}
 refresh(page)
 const read=()=>{
  if(page.disposed||page.measureSequence!==seq)return
  const query=page.createSelectorQuery?.()||wx.createSelectorQuery?.()
  if(!query)return
  query.select('.lobby-safe').boundingClientRect(rect=>{
   if(page.disposed||page.measureSequence!==seq||!positive(rect?.width)||!positive(rect.height))return
   const width=Math.round(rect.width),height=Math.round(rect.height)
   if(width===page.frame.width&&height===page.frame.height)return
   page.frame={width,height}
   refresh(page)
  })
  query.exec()
 }
 if(wx.nextTick)wx.nextTick(read)
 else read()
}
function init(page){
 try{page.savedLobbyLayout=wx.getStorageSync(layout.storageKey);page.legacyLobbyOrder=wx.getStorageSync(layout.legacyStorageKey)}catch{}
 measure(page)
}
function clearDrag(page){page.dragState=null;page.setData({dragId:'',dragOverlap:false,selectedEntry:''})}
const methods={
 beginLayoutEdit(e){
  if(this.data.authOpen||this.data.moreOpen||this.data.layoutEditing)return
  this.editBackup=layout.snapshot(this.lobbyPositions);this.ignoreLobbyTapUntil=Date.now()+450
  this.setData({layoutEditing:true,selectedEntry:'',dragId:'',dragOverlap:false,layoutMessage:'自由拖动图标，松手放在喜欢的位置'})
  if(this.data.freeLayout&&e?.currentTarget?.dataset?.id)this.beginLobbyDrag(e)
 },
 cancelLayoutEdit(){clearDrag(this);this.lobbyPositions=layout.resolve(this.editBackup,this.lobbyViewport);refresh(this);this.setData({layoutEditing:false});this.ignoreLobbyTapUntil=Date.now()+300},
 finishLayoutEdit(){
  if(this.dragState)this.endLobbyDrag()
  try{wx.setStorageSync(layout.storageKey,layout.snapshot(this.lobbyPositions));this.setData({layoutEditing:false,selectedEntry:''});this.editBackup=null;this.ignoreLobbyTapUntil=Date.now()+300;wx.showToast({title:'首页布局已保存',icon:'none'})}
  catch{this.setData({layoutMessage:'布局暂未保存，请重试'})}
 },
 restoreLobbyLayout(){clearDrag(this);this.lobbyPositions=layout.defaults(this.lobbyViewport);refresh(this);this.setData({layoutMessage:'点完成恢复学习优先首页'})},
 tapLobbyEntry(e){
  if(Date.now()<(this.ignoreLobbyTapUntil||0))return
  const id=e.currentTarget.dataset.id
  const entry=layout.entries.find(row=>row.id===id)||layout.moreActions.find(row=>row.id===id)
  if(!entry)return
  if(this.data.layoutEditing){this.setData({selectedEntry:id,layoutMessage:'拖动这个图标到任意位置'});return}
  if(this.data.moreOpen)this.closeMore()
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
  const entry=layout.entries.find(row=>row.id===state.id)
  const overlap=layout.blocked(state.id,state.preview,this.data.lobbyEntries,this.lobbyViewport)
  this.setData({dragId:state.id,dragIcon:entry.icon,dragTitle:entry.title,dragStyle:layout.style(state.preview),dragOverlap:overlap,layoutMessage:overlap?'这里会挡住其他按钮，请挪开':'松手定位，其他图标保持原处'})
 },
 endLobbyDrag(e){
  const state=this.dragState;if(!state)return
  if(state.moved){
   if(point(e))this.moveLobbyIcon(e)
   if(!this.data.dragOverlap){
    const r=state.preview
    this.lobbyPositions[state.id]=layout.encode(state.id,r.x,r.y,this.lobbyViewport)
    refresh(this)
   }
   this.ignoreLobbyTapUntil=Date.now()+450
   this.setData({layoutMessage:this.data.dragOverlap?'位置重叠，已放回原处':'位置已保留，点完成保存'})
  }
  clearDrag(this)
 },
 cancelLobbyDrag(){clearDrag(this)}
}
module.exports={init,measure,refresh,methods}
