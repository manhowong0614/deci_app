const {register,confirm,api}=require('../../lib/screen')
const courseBooks=require('../../lib/course-books')
const {image}=require('../../lib/image-assets')

const root='/garden/orchard'
const gardenPage='/pages/garden/garden'
const validInvite=value=>/^[a-f0-9]{32}$/.test(value||'')
const scenery=image('/assets/journey/farm.jpg')
const staleCodes=new Set(['STALE_REVISION','ORCHARD_PLOT_CHANGED','ORCHARD_STOCK_CHANGED','ORCHARD_FRIEND_REQUIRED','ORCHARD_STEAL_UNAVAILABLE','ORCHARD_NO_WEEDS','ORCHARD_WATER_UNAVAILABLE','ORCHARD_WEEDS_UNAVAILABLE','DAY_CHANGED','ORCHARD_ORDER_CHANGED','ORCHARD_ORDER_DONE','ORCHARD_DAILY_CLAIMED'])
const visitDetails={
  water:{icon:'💧',note:'帮你浇了水'},
  weed:{icon:'🌿',note:'帮你清掉了杂草'},
  add_weeds:{icon:'🍃',note:'在地里放了一撮杂草'},
  steal:{icon:'🧺',note:'偷摘了 1 份作物'}
}

function timeLabel(seconds){
  if(seconds<60)return seconds+' 秒'
  return Math.floor(seconds/60)+' 分 '+String(seconds%60).padStart(2,'0')+' 秒'
}

function coopView(garden,offset){
  if(!garden.coop)return null
  const {ready_at,eggs,price}=garden.coop
  const seconds=Math.max(0,ready_at-Math.floor((Date.now()-offset)/1000))
  const corn=garden.goods.find(item=>item.id==='corn')
  return {corn,total:eggs*price,seconds,ready:!!ready_at&&!seconds,
    label:seconds?timeLabel(seconds)+' 后收蛋':ready_at?'鸡蛋可以收啦':'等待喂食'}
}

function shown(source,offset,index){
  const at=Math.floor((Date.now()-offset)/1000)
  const plots=source.plots.map(plot=>{
    if(!plot.id)return {...plot,label:'待播种'}
    const seconds=Math.max(0,plot.ready_at-at)
    return {...plot,status:seconds?'growing':'ready',seconds,countdown:timeLabel(seconds),
      label:plot.weeds?'待除草':seconds?(plot.watered?'已浇水':'生长中'):'可收获'}
  })
  const counts={ready:0,growing:0,empty:0}
  let nextReady=null
  for(const plot of plots){
    counts[plot.status]++
    if(plot.status==='growing'&&(!nextReady||plot.ready_at<nextReady.ready_at))nextReady=plot
  }
  return {plots,selected:plots.find(plot=>plot.index===index)||plots[0],counts,nextReady}
}

function timeOfVisit(at){
  const time=new Date((at+8*3600)*1000)
  return (time.getUTCMonth()+1)+'/'+time.getUTCDate()+' '+String(time.getUTCHours()).padStart(2,'0')+':'+String(time.getUTCMinutes()).padStart(2,'0')
}

register({
  data:{garden:null,plotOpen:false,tab:'field',market:'orders',area:'own',plots:[],selected:null,friend:null,invite:null,shareInvite:null,
    inviteError:'',notice:'',busy:false,scenery},
  onLoad(query){
    this.client=api
    this.inviteCode=validInvite(query.invite)?query.invite:''
  },
  ownPatch(garden){
    this.ownClock=Date.now()-garden.at*1000
    const reserved={}
    const orders=garden.orders.map(order=>{
      const items=order.items.map(item=>({...item,missing:Math.max(0,item.needed-item.stock)}))
      if(!order.done)for(const item of items)reserved[item.crop]=(reserved[item.crop]||0)+item.needed
      const missing=items.filter(item=>item.missing).map(item=>item.name+' '+item.missing+' 份').join('、')
      return {...order,items,missing}
    })
    const current={...garden,orders,readyOrders:orders.filter(order=>order.ready).length,
      fruit:garden.goods.reduce((sum,item)=>sum+item.stock,0),
      goods:garden.goods.map(item=>({...item,saleTotal:item.stock*item.sale_price,
        reserved:reserved[item.id]||0,spare:Math.max(0,item.stock-(reserved[item.id]||0))})),
      visits:garden.visits.map(visit=>({...visit,...visitDetails[visit.action],date:timeOfVisit(visit.at)}))}
    return {garden:current,coop:coopView(current,this.ownClock),cornPlanted:garden.plots.some(p=>p.crop==='corn')}
  },
  async fetchView(){
    const garden=await this.client.get(root)
    const patch=this.ownPatch(garden)
    if(this.pendingBook){
      await courseBooks.choose(this.pendingBook)
      this.pendingBook=null
    }
    const previous=this.data.garden?.goods.find(item=>item.id==='apple').seeds
    const seeds=garden.goods.find(item=>item.id==='apple').seeds
    if(this.returningFromPractice&&seeds>previous)patch.notice='练词获得 '+(seeds-previous)+' 颗苹果种子。'
    this.returningFromPractice=false
    if(this.inviteCode){
      try{
        const invite=await this.client.get(root+'/invites/'+this.inviteCode)
        Object.assign(patch,{invite:{...invite,code:this.inviteCode},inviteError:''})
      }catch(error){
        if(error.status!==404&&error.status!==409)throw error
        this.inviteCode=''
        Object.assign(patch,{invite:null,inviteError:error.message})
      }
    }
    if(this.friendId){
      try{
        const friend=await this.client.get(root+'/friends/'+this.friendId)
        this.friendClock=Date.now()-friend.at*1000
        return {...patch,friend,...shown(friend,this.friendClock,this.data.selected?.index)}
      }catch(error){
        if(error.status!==403)throw error
        this.friendId=''
        Object.assign(patch,{friend:null,notice:error.message})
      }
    }
    return {...patch,...shown(garden,this.ownClock,this.data.selected?.index)}
  },
  display(){
    const {friend,garden,selected,tab,area,shareInvite}=this.data
    if(garden&&!this.working&&!this.data.refreshing&&Date.now()>(this.retryDayAt||0)){
      const today=new Date(Date.now()-this.ownClock+28800000).toISOString().slice(0,10)
      if(today!==garden.daily.day){
        this.retryDayAt=Date.now()+30000
        return this.reload()
      }
    }
    if(shareInvite&&shareInvite.expires_at*1000<=Date.now()-this.ownClock)this.setData({shareInvite:null})
    if(tab==='coop'&&garden?.coop){
      const coop=coopView(garden,this.ownClock)
      if(coop.seconds!==this.data.coop?.seconds)this.setData({coop})
    }
    if(tab!=='field')return
    const source=friend||(area==='own'&&garden)
    if(!source)return
    const next=shown(source,friend?this.friendClock:this.ownClock,selected?.index)
    if(next.plots.some((plot,index)=>plot.countdown!==this.data.plots[index]?.countdown||plot.status!==this.data.plots[index]?.status)){
      this.setData(next)
    }
  },
  onShow(){
    clearInterval(this.timer)
    this.timer=setInterval(()=>this.display(),500)
    this.timer.unref?.()
  },
  onHide(){clearInterval(this.timer)},
  onUnload(){clearInterval(this.timer)},
  onPullDownRefresh(){return this.reload().finally(()=>wx.stopPullDownRefresh?.())},
  tabTo(e){
    const {tab,market}=e.currentTarget.dataset
    this.setData({tab,plotOpen:false,notice:'',...(market?{market}:{})})
    wx.pageScrollTo?.({scrollTop:0,duration:0})
    this.display()
  },
  marketTo(e){this.setData({market:e.currentTarget.dataset.market,notice:''})},
  findCorn(){
    const own=shown(this.data.garden,this.ownClock)
    const target=own.plots.find(p=>p.crop==='corn'&&p.status==='ready')||
      own.plots.find(p=>p.crop==='corn')||own.plots.find(p=>p.status==='empty')
    this.friendId=''
    this.setData({...own,area:'own',friend:null,tab:'field',selected:target||own.selected,
      plotOpen:!!target,notice:target?(target.crop?'':'选玉米播种，收获后去鸡舍喂鸡。'):'先收获一块地，再种玉米。'})
  },
  async henAction(e){
    const {garden,coop,refreshing,busy}=this.data
    const action=e.currentTarget.dataset.action
    if(!garden?.coop||refreshing||busy)return
    if(action==='feed'&&coop.corn.spare<1&&!await confirm('用订单需要的玉米喂鸡？',
      '未交订单还需要 '+coop.corn.reserved+' 份玉米，喂鸡后要补种。','确认喂鸡'))return
    if(this.disposed||this.data.garden!==garden)return
    this.setData({busy:true,notice:''})
    try{
      const result=await this.client.post(root+'/coop',{action,revision:garden.coop.revision})
      const notes={feed:'喂了 1 份玉米，等母鸡下蛋吧。',collect:'收获 1 枚鸡蛋，可以卖出或继续喂鸡。',sell:'鸡蛋已卖出，金币 +'+result.coins+'。'}
      this.applyResult(result,notes[action])
    }catch(error){await this.actionError(error)}
    finally{this.setData({busy:false})}
  },
  goTask(e){
    const id=e.currentTarget.dataset.id
    if(id==='delivered'){
      this.setData({tab:'market',market:'orders',notice:''})
      return
    }
    this.friendId=''
    const own=shown(this.data.garden,this.ownClock)
    const target=own.plots.find(plot=>plot.status===(id==='planted'?'empty':'ready'))
    const notice=target?'':id==='planted'?'先收完一块地，就可以播种。':'有作物成熟后，就可以收获。'
    this.setData({...own,area:'own',friend:null,tab:'field',notice,selected:target||own.selected,plotOpen:!!target})
  },
  areaTo(e){
    if(this.working)return
    const area=e.currentTarget.dataset.area
    this.friendId=''
    this.setData({area,plotOpen:false,friend:null,notice:'',...shown(this.data.garden,this.ownClock)})
  },
  select(e){
    const {index,status}=e.currentTarget.dataset
    const plot=this.data.plots.find(item=>status?item.status===status:item.index===Number(index))
    if(plot)this.setData({selected:plot,plotOpen:true,notice:''})
  },
  closePlot(){if(!this.data.busy)this.setData({plotOpen:false})},
  holdPlot(){},
  async openFriend(id){
    const friend=await this.client.get(root+'/friends/'+id)
    this.friendId=id
    this.friendClock=Date.now()-friend.at*1000
    this.setData({friend,area:'friends',tab:'field',notice:'',...shown(friend,this.friendClock)})
  },
  visit(e){return this.openFriend(e.currentTarget.dataset.id)},
  applyResult(result,notice,index=this.data.selected?.index){
    const patch=this.ownPatch(result.garden)
    if(result.friend){
      this.friendClock=Date.now()-result.friend.at*1000
      Object.assign(patch,{friend:result.friend},shown(result.friend,this.friendClock,index))
    }else if(!this.data.friend){
      Object.assign(patch,shown(result.garden,this.ownClock,index))
    }
    this.setData({...patch,notice})
  },
  async actionError(error){
    if(!staleCodes.has(error.code)&&error.code!=='ORCHARD_COOP_CHANGED')throw error
    await this.reload()
    this.setData({notice:error.message})
  },
  async plotAction(e){
    const {action,crop}=e.currentTarget.dataset
    const {selected,friend}=this.data
    if(!selected)return
    const path=friend?root+'/friends/'+this.friendId+'/plots':root+'/plots'
    const body={action,plot:selected.index,...(crop?{crop}:{plant_id:selected.id})}
    this.setData({busy:true,notice:''})
    try{
      const result=await this.client.post(path,body)
      const notices={plant:'种下了，等作物成熟就能收获。',water:'浇水成功，提前 '+result.garden.water_seconds+' 秒成熟。',
        fertilize:'施肥成功，提前 '+result.garden.fertilizer_seconds+' 秒成熟。',weed:'杂草清掉了，恢复 1 份收成。',
        add_weeds:'杂草已放下，对方可以除草恢复收成。',steal:'偷摘 1 份收成，已放进收成篮。',
        harvest:'收获 '+result.harvested+' 份作物，空地可以再播种。'}
      this.applyResult(result,notices[action])
      this.setData({plotOpen:false})
    }catch(error){await this.actionError(error)}
    finally{this.setData({busy:false})}
  },
  async marketAction(e){
    const {action,crop,count}=e.currentTarget.dataset
    const {garden,refreshing}=this.data
    if(!garden||refreshing)return
    if(action==='sell'){
      const good=garden.goods.find(item=>item.id===crop)
      const qty=Number(count)
      if(!good||!Number.isInteger(qty)||qty<1||qty>good.stock)return
      const warning=qty>good.spare?'今日未交订单还需 '+good.reserved+' 份，卖出后需要补种。':''
      if((warning||qty>1)&&!await confirm('确认卖出收成？',
        good.name+' '+qty+' 份可得 '+qty*good.sale_price+' 金币，剩余 '+(good.stock-qty)+' 份。'+warning,'确认卖出'))return
    }
    if(action==='expand'&&!await confirm('确认开垦新地？',
      '本次使用 '+garden.land_price+' 金币，开垦后剩 '+(garden.balance-garden.land_price)+' 金币。','确认开垦'))return
    if(this.disposed||garden!==this.data.garden)return
    this.setData({busy:true,notice:''})
    try{
      const body={action,...(crop?{crop}:{}),...(count?{count:Number(count)}:{})}
      const result=await this.client.post(root+'/market',body)
      const notice={buy_seed:'买到 1 颗种子。',buy_fertilizer:'买到 1 份肥料。',
        expand:'新地开好了，可以播种。',sell:'收成已卖出，金币 +'+result.coins+'。'}
      if(action==='expand'){
        this.friendId=''
        this.setData({area:'own',friend:null,tab:'field'})
      }
      this.applyResult(result,notice[action],action==='expand'?result.garden.plots.length:undefined)
    }catch(error){await this.actionError(error)}
    finally{this.setData({busy:false})}
  },
  async submitWork(e){
    const order=e.currentTarget.dataset.order
    const today=this.data.garden.daily.day
    const endpoint=order?root+'/orders':root+'/daily/claim'
    this.setData({busy:true,notice:''})
    try{
      const result=await this.client.post(endpoint,{day:today,...(order?{id:order}:{})})
      this.applyResult(result,order?'订单已交付，金币 +'+result.coins+'。':
        '农事奖励已领取，金币 +'+result.reward.coins+'，肥料 +'+result.reward.fertilizer+'。')
    }catch(error){await this.actionError(error)}
    finally{this.setData({busy:false})}
  },
  async prepareInvite(){
    this.setData({shareInvite:await this.client.post(root+'/invites')})
  },
  async joinInvite(){
    const invite=this.data.invite
    if(!invite)return
    const friend=invite.friend_id?{id:invite.friend_id}:await this.client.post(root+'/invites/'+invite.code+'/accept')
    this.inviteCode=''
    this.setData({invite:null})
    await this.reload()
    await this.openFriend(friend.id)
  },
  dismissInvite(){
    this.inviteCode=''
    this.setData({invite:null,inviteError:''})
  },
  async removeFriend(){
    const id=this.friendId
    if(!id||!await confirm('解除农场好友','解除后，你们将无法再互相访问农场。','解除'))return
    await this.client.post(root+'/friends/'+id+'/remove')
    this.friendId=''
    this.setData({friend:null})
    await this.reload()
  },
  onShareAppMessage(){
    const invite=this.data.shareInvite
    return invite?{title:'来小得农场串门',path:gardenPage+'?invite='+invite.id}:{title:'小得农场',path:gardenPage}
  },
  learn(){
    this.returningFromPractice=true
    wx.navigateTo({url:'/gameplay/word-match/word-match?mode=garden',fail:()=>{
      this.returningFromPractice=false
      this.setData({notice:'练词没打开，请重试。'})
    }})
  },
  material(){
    courseBooks.openPracticePicker('match',null,id=>{this.pendingBook=id})
  }
},['visit','plotAction','marketAction','henAction','submitWork','prepareInvite','joinInvite','removeFriend'])
