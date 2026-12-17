const {register,api}=require('../../lib/screen')
const route='/lottery'
const duration=1750

function decorate(state){
  const step=360/state.prizes.length
  const prizes=state.prizes.map((p,i)=>{
    const rad=(i+.5)*step*Math.PI/180
    const rgb=[1,3,5].map(n=>parseInt(p.color.slice(n,n+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    const luminance=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722
    return {...p,ink:luminance>.19?'#1c1924':'#ffffff',left:50+34*Math.sin(rad),top:50-34*Math.cos(rad),probability:p.chance_bp/100+'%'}
  })
  const sectors=prizes.map((p,i)=>p.color+' '+i*step+'deg '+(i+1)*step+'deg')
  const skySectors=prizes.map((_,i)=>(i%2?'#fffdf3':'#ffedbc')+' '+i*step+'deg '+(i+1)*step+'deg')
  const skyGradient='conic-gradient('+skySectors.join(',')+')'
  const nextOpening=new Date((state.next_at+8*3600)*1000).toISOString().slice(0,16).replace('T',' ')
  return {state,prizes,nextOpening,skyGradient,gradient:'conic-gradient('+sectors.join(',')+')'}
}

function prizeAngle(state, receipt){
  if(!receipt)return 0
  const i=state.prizes.findIndex(p=>p.id===receipt.prize_id)
  return i<0?0:360-(i+.5)*360/state.prizes.length
}

register({
  data:{state:null,rotation:0,rolling:false,pending:false,showRules:true,notice:'',awardOpen:false,awardReceipt:null,
    sparkles:Array.from({length:12},(_,id)=>({id,left:8+(id*23)%84,delay:(id%4)*.07,turn:id*31}))},
  async fetchView(){
    this.visible=true
    const state=await api.get(route)
    if(this.visible&&!this.disposed){
      this.serverOffset=state.server_time*1000-Date.now()
      this.schedule(state)
    }
    return {...decorate(state),...this.awardPatch(state),rotation:prizeAngle(state,state.receipt),pending:false,rolling:false,notice:''}
  },
  schedule(state){
    clearTimeout(this.dayTimer)
    const delay=Math.max(300,state.next_at*1000-(Date.now()+this.serverOffset)+150)
    this.dayTimer=setTimeout(()=>{if(this.visible&&!this.disposed)this.reload()},delay)
  },
  toggleRules(){this.setData({showRules:!this.data.showRules})},
  awardPatch(state){
    const receipt=state.day===this.awaitingReceiptDay?state.receipt:null
    return {awardOpen:!!receipt,awardReceipt:receipt||null}
  },
  closeAward(){this.awaitingReceiptDay=null;this.setData({awardOpen:false,awardReceipt:null})},
  awardWallet(){this.closeAward();this.wallet()},
  holdAward(){},
  useTrial(){
    this.closeAward()
    wx.navigateTo({url:'/pages/course-route/course-route?view=map&task=trial&picker=1'})
  },
  wallet(){wx.navigateTo({url:'/pages/shop/shop'})},
  async draw(){
    const current=this.data.state
    if(!current?.can_draw||this.data.pending)return
    const version=this.sequence
    this.awaitingReceiptDay=current.day
    this.setData({pending:true,notice:''})
    let state
    try{state=await api.post(route+'/draw',{day:current.day})}
    catch(e){
      if(!this.visible||version!==this.sequence)return
      if(e.code==='DAY_CHANGED'){
        this.awaitingReceiptDay=null
        await this.reload()
        if(this.visible)this.setData({notice:'新一天的免费机会已更新，请再点一次。'})
      }else if(e.network||e.status>=500){
        this.setData({pending:false,notice:'结果还未确认，请点原按钮重试，不会多抽或重复入账。'})
      }else{
        this.awaitingReceiptDay=null
        this.setData({pending:false})
        throw e
      }
      return
    }
    if(!this.visible||this.disposed||this.sequence!==version)return
    const target=prizeAngle(current,state.receipt)
    const matching=target!==0&&state.receipt.odds_version===current.odds_version
    const animate=matching&&this.data.motion!=='quiet'
    const finish=()=>{
      if(this.visible&&this.sequence===version){
        this.setData({...decorate(state),...this.awardPatch(state),rotation:prizeAngle(state,state.receipt),pending:false,rolling:false,notice:''})
        if(this.data.awardOpen&&this.data.motion!=='quiet')wx.vibrateShort?.({type:'light',fail(){}})
      }
    }
    if(!animate){finish();return}
    this.setData({rolling:true,rotation:1440+target})
    this.spinTimer=setTimeout(finish,duration+50)
  },
  stopTimers(){
    this.visible=false
    clearTimeout(this.dayTimer)
    clearTimeout(this.spinTimer)
  },
  onHide(){this.stopTimers()},
  onUnload(){this.stopTimers()}
},['draw'])

