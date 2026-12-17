const {register}=require('../page')
const {play,partClips,wordClip,stop}=require('../audio')
function measure(page){
  page.createSelectorQuery().select('.ph-slider').boundingClientRect(rect=>{
    if(!page.disposed&&rect?.width)page.rail=rect
  }).exec()
}
function part(item,i){
  const cursor=5+90*i/Math.max(item.parts.length-1,1)
  return partClips(item.parts[i],{lit:i,cursor,gap:95})
}
const whole=page=>wordClip(page,page.data.item.word,{word:page.data.item.word,cursor:100})
function move(page,e){
  const drag=page.dragging,rail=page.rail
  if(!drag||!rail)return
  const touch=e.touches?.[0]||e.changedTouches?.[0]
  if(touch?.clientX==null)return
  const x=Math.max(0,Math.min(100,Math.round((touch.clientX-rail.left-22)*100/(rail.width-44))))
  if(x!==page.data.cursor)page.setData({cursor:x})
  const n=page.data.item.parts.length,zone=Math.min(n-1,Math.floor(x*n/100))
  if(zone===drag.zone)return
  const clips=[]
  for(let i=drag.zone<0||zone<drag.zone?zone:drag.zone+1;i<=zone;i++)clips.push(...part(page.data.item,i))
  drag.zone=zone
  if(clips.length)play(page,clips,true)
}
register('blend',{
  ready(){measure(this)},resize(){wx.nextTick(()=>measure(this))},
  show(){if(this.rail)measure(this)},
  part(e){
    const clips=part(this.data.item,Number(e.currentTarget.dataset.index))
    if(clips.length)play(this,clips)
    else wx.showToast?.({title:'这里不发音',icon:'none'})
  },
  blend(){
    const {item}=this.data
    const clips=[]
    item.parts.forEach((_,i)=>clips.push(...part(item,i)))
    play(this,[...clips,whole(this)])
  },
  startSlide(e){
    if(!this.rail){measure(this);return}
    stop(this)
    this.dragging={zone:-1}
    this.setData({draggingNow:true})
    move(this,e)
  },
  slide(e){move(this,e)},
  endSlide(e){
    if(!this.dragging)return
    move(this,e)
    this.dragging=null
    this.setData({draggingNow:false})
    const n=this.data.item.parts.length
    if(this.data.cursor>=82&&this.data.cursor>=100*(n-1)/n)play(this,[whole(this)],true)
    else if(!this.track)this.setData({cursor:0,lit:-1})
  },
  cancelSlide(){this.dragging=null;stop(this)}
})
