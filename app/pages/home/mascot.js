// One timer per visible home. Only pose changes cross the JS / view bridge.
const duration={hello:2200,read:3600,chase:4200,wink:2000,nap:3900}
const reactions=['chase','wink','hello','read','nap']
const idle=['read','chase','read','nap','wink']

function ready(page){
 return !page.disposed&&page.appearanceVisible!==false&&page.lobbyReady&&page.mascotReady&&page.data.mascotArt
}
function wait(page){
 if(!ready(page)||page.data.motion==='quiet'||page.data.mascotAction||page.mascotTimer)return
 page.mascotTimer=setTimeout(()=>{
  page.mascotTimer=null
  if(!ready(page)||page.data.motion==='quiet')return
  if(page.lobbyCovered())return wait(page)
  const i=page.idleIndex||0
  page.idleIndex=(i+1)%idle.length
  play(page,idle[i],false)
 },6500+Math.floor(Math.random()*4000))
}
function play(page,action,interactive){
 clearTimeout(page.mascotTimer)
 page.responding=interactive
 page.setData({mascotAction:action,mascotDuration:duration[action]})
 page.mascotTimer=setTimeout(()=>{
  page.mascotTimer=null
  page.responding=false
  if(page.disposed||page.appearanceVisible===false)return
  page.setData({mascotAction:''})
  wait(page)
 },duration[action])
}

module.exports={
 lobbyCovered(){
  const d=this.data
  return d.layoutEditing||d.authOpen||d.moreOpen||d.checkInOpen||d.inviteOpen||d.learningDialog||d.openingGame||d.nightPrompt
 },
 mascotLoaded(){
  this.mascotReady=true
  this.welcomeOnce()
 },
 mascotFallback(){
  this.stopMascot()
  this.mascotReady=false
  this.setData({mascotArt:''})
 },
 // Either the first sync or the sprite can finish first.
 welcomeOnce(){
  if(!ready(this))return
  if(this.welcomed)return wait(this)
  this.welcomed=true
  if(this.data.motion==='quiet'||this.lobbyCovered())return wait(this)
  play(this,'hello',true)
 },
 greetMascot(){
  if(this.disposed||this.appearanceVisible===false||this.lobbyCovered()||this.responding)return
  if(!this.data.mascotArt||this.data.motion==='quiet')return play(this,'hello',true)
  const start=this.reactionIndex||0
  const index=reactions[start]===this.data.mascotAction?(start+1)%reactions.length:start
  this.reactionIndex=(index+1)%reactions.length
  play(this,reactions[index],true)
 },
 stopMascot(){
  clearTimeout(this.mascotTimer)
  this.mascotTimer=null
  this.responding=false
  if(!this.disposed&&this.data.mascotAction)this.setData({mascotAction:''})
 }
}
