const {normalize}=require('../shared/recall')
const surface=require('../shared/game-surface')
const nav=require('../../lib/student-nav')
const {image}=require('../../lib/image-assets')

Page({
  data:{mascot:image('/assets/themes/xiaode-reading.png'),total:0,done:false},
  onLoad(){
    this.gameNavTitle='本局回忆练习'
    nav.refresh(this,true)
    surface.paint(this)
    this.channel=this.getOpenerEventChannel?.()
    this.channel?.on?.('practice',({cards,strict})=>{
      this.strict=strict
      if(Array.isArray(cards)&&cards.length)this.begin(cards)
    })
  },
  onReady(){nav.refresh(this,true)},
  onShow(){nav.shown(this);nav.refresh(this,true)},
  onResize(event){nav.refresh(this,true,event?.size)},
  studentBack(){nav.back(this)},
  begin(cards){
    this.cards=cards
    this.retry=[]
    this.setData({total:cards.length,done:false,remaining:[],independent:0})
    this.showCard(0)
  },
  showCard(index){
    const {line,meaning}=this.cards[index]
    this.setData({index,meaning,typed:'',hint:'',answer:'',correct:false,
      multiline:line.length>28,limit:Math.max(80,line.length+20),
      progress:100*index/this.cards.length})
  },
  type(e){
    if(!this.data.answer)this.setData({typed:e.detail.value})
  },
  hint(){
    if(this.data.hint||this.data.answer)return
    const line=this.cards[this.data.index].line
    const hint=line.replace(/[a-z]+/gi,word=>word[0]+'·'.repeat(word.length-1))
    this.setData({hint})
  },
  check(){this.evaluate(false)},
  reveal(){this.evaluate(true)},
  evaluate(reveal){
    const {typed,index,hint,answer,done}=this.data
    if(answer||done||!reveal&&!typed.trim())return
    const card=this.cards[index]
    const correct=!reveal&&normalize(typed,this.strict)===normalize(card.line,this.strict)
    if(!correct||hint)this.retry.push(card)
    this.setData({answer:card.line,correct,revealed:reveal,progress:100*(index+1)/this.cards.length})
  },
  next(){
    const {index,answer,done,total}=this.data
    if(!answer||done)return
    if(index+1<total)this.showCard(index+1)
    else{
      this.setData({done:true,remaining:this.retry,independent:total-this.retry.length})
      this.channel?.emit('recallProgress',this.retry)
    }
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  repeat(){
    if(this.data.done&&this.retry.length)this.begin(this.retry)
  }
})
