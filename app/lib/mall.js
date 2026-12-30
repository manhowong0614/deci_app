const studentNav=require('./student-nav')
const {register,api,confirm}=require('./screen')
const {entry}=require('./writing-games')
const categories=[['frame','头像装扮'],['theme','主题皮肤'],['tool','游戏道具']].map(([id,label])=>({id,label}))
const memberContext={practice:'今天这款游戏练完了。开通后，每课每款每天可多练 2 次。',
 formal:'今天这款游戏练完了。开通后，每关每款每天可多练 2 次。'}
const base='/pages/mall/detail'
function expiry(at){return at?new Date((at+28800)*1000).toISOString().slice(0,16).replace('T',' '):''}
function browse(items,category){return items.filter(i=>i.category===category)}
function displayGood(item,balance){
 const owned=item.permanent&&item.count>0
 const after=item.price===null?balance:balance-item.price
 const priceLabel=item.plus_only?'会员专属':`${item.price} 金币${item.quantity>1?' / 包':''}`
 const theme=item.category==='theme'
 const badge=item.equipped?(theme?'使用中':'已穿戴'):item.plus_only?'会员专属':owned?'已拥有':item.count?'库存 '+item.count:''
 const action=item.equipped?'管理':item.usable?(theme?'换主题':item.permanent?'去装扮':'去使用'):
  item.plus_only||item.purchase_blocked_reason||after<0?'看详情':'兑换'
 return {...item,art:item.image_url?api.resource(item.image_url):'',after,priceLabel,badge,action,theme}
}
function pickFeatured(items){
 const options=items.filter(i=>!i.plus_only&&!i.purchase_blocked_reason&&!(i.permanent&&i.count))
 return options.find(i=>i.id==='mint'&&i.after>=0)||options.find(i=>i.after>=0)||options[0]||items[0]||null
}
function mount(detail=false){
 register({
  data:{categories,codeOpen:false,inviteCode:'',featured:null,category:'frame',items:[],visibleGoods:[],view:'item',busy:false,card:null,revealed:false},
  onLoad(q){
   if(detail)this.setData({memberHint:memberContext[q.from]||'',view:['plus','purchases'].includes(q.view)?q.view:'item',title:q.view==='plus'?'超级会员':'商品详情',fromMatch:q.from==='match'&&q.id==='match_hint'})
   else if(categories.some(item=>item.id===q.category))this.setData({category:q.category})
  },
  async fetchView(){
   if(detail&&this.data.view==='purchases'){
    const page=await api.get('/shop/purchases')
    return {title:'购买记录',purchases:purchaseRows(page.items),purchaseCursor:page.next_cursor}
   }
   if(detail&&this.data.view==='plus'){
    const me=await api.get('/me')
    const plus=me.member_until>me.server_time
    const days=Math.ceil((me.member_until-me.server_time)/86400)
    return {me,plus,days,trial_used:me.trial_used,member_until:me.member_until,until:expiry(me.member_until),
      title:'超级会员',wechatService:wx.getExtConfigSync?.()?.wechatService===true}
   }
   const [stock,me]=await Promise.all([api.get('/shop/goods'),api.get('/me')])
   const items=stock.items.filter(item=>categories.some(category=>category.id===item.category))
    .map(item=>displayGood(item,stock.balance))
   const selected=items.find(i=>i.id===this.query.id)||null
   return {...stock,me,items,selected,featured:detail?null:pickFeatured(items),visibleGoods:browse(items,this.data.category),
    until:expiry(stock.member_until),
    title:detail?selected?.title||'商品详情':'金币商城'}
  },
  onShow(){this.refreshClock()},
  refreshClock(){
   clearTimeout(this.expiryProbe)
   if(!this.data.plus||!this.data.me?.server_time)return
   const remaining=Math.max(1000,(this.data.member_until-this.data.me.server_time)*1000)
   this.expiryProbe=setTimeout(()=>{if(this.appearanceVisible&&!this.disposed)this.reload()},Math.min(remaining,2147483647))
   this.expiryProbe?.unref?.()
  },
  onHide(){clearTimeout(this.expiryProbe)},onUnload(){clearTimeout(this.expiryProbe)},
  switchCategory(e){const category=e.currentTarget.dataset.id;if(!categories.some(item=>item.id===category))return;this.setData({category,visibleGoods:browse(this.data.items,category)})},
  item(e){studentNav.open(this,base+'?view=item&id='+encodeURIComponent(e.currentTarget.dataset.id))}, plusPage(){studentNav.membership(this)},
  productAction(e){
   const item=this.data.items.find(good=>good.id===e.currentTarget.dataset.id)
   if(item?.action==='兑换')return this.purchase(e)
   if(item)this.item(e)
  },
  purchaseHistory(){studentNav.open(this,base+'?view=purchases')},
  async morePurchases(){
   if(!this.data.purchaseCursor)return
   const page=await api.get('/shop/purchases',{cursor:this.data.purchaseCursor})
   if(!this.disposed)this.setData({purchases:[...this.data.purchases,...purchaseRows(page.items)],purchaseCursor:page.next_cursor})
  },
  ledger(){studentNav.open(this,'/pages/shop/shop?view=ledger')},
  learn(){studentNav.open(this,require('./course-books').gamesPage)},
  farm(){studentNav.open(this,'/pages/garden/garden')},
  report(){
   const previous=typeof getCurrentPages==='function'&&getCurrentPages().slice(-2,-1)[0]
   if(previous?.route==='pages/account/account'&&previous.data.view==='member')return studentNav.leave(this)
   studentNav.open(this,'/pages/account/account?view=member')
  },
  family(){studentNav.open(this,'/pages/family/family?tab=parent')},
  contactMembership(){studentNav.open(this,'/pages/account/account?view=feedback&topic=membership')},
  privileges(){studentNav.open(this,'/pages/mall/privileges?focus=practice')},
  weak(){studentNav.open(this,'/pages/mall/privileges?focus=weak')},
  reveal(){if(this.data.card)this.setData({revealed:true})},
  async purchase(e){
   const id=e?.currentTarget?.dataset?.id
   const i=id?this.data.items.find(item=>item.id===id):this.data.selected
   if(this.data.refreshing||this.data.busy||!i||(i.permanent&&i.count&&!i.plus_only))return
   const blocked=i.plus_only?'这件装扮是超级会员专属，开通后即可使用。':
    i.purchase_blocked_reason==='NO_PRACTICE_WORDS'?'完成一局词汇练习后即可兑换。':
    i.purchase_blocked_reason?'当前商品暂时无法兑换。':
    i.after<0?'兑换需要 '+i.price+' 金币，你还差 '+(-i.after)+' 金币。':''
   if(blocked){require('./learning-dialog').show({title:i.title,content:blocked,showCancel:false});return}
   const quantity=i.quantity>1?'，共 '+i.quantity+' 件':''
   if(!await confirm('兑换'+i.title+'？','本次花费 '+i.price+' 金币'+quantity+'。兑换后剩余 '+i.after+' 金币。','确认兑换')||this.disposed)return
   const latest=this.data.items.find(item=>item.id===i.id)
   if(this.data.refreshing||!latest||latest.price!==i.price||latest.quantity!==i.quantity||
     latest.purchase_blocked_reason||latest.after!==i.after||latest.count!==i.count)return
   this.setData({busy:true})
   try{
    const receipt=await api.post('/shop/goods/'+encodeURIComponent(i.id)+'/buy',{price:i.price,quantity:i.quantity})
    if(!this.disposed){await this.reload();wx.showToast({title:receipt.debit?'兑换成功':'已拥有此装扮',icon:'none'})}
   }catch(error){
    if(['OFFER_CHANGED','OFFER_UNAVAILABLE','GAME_NOT_OPEN','INSUFFICIENT_COINS'].includes(error.code)&&!this.disposed){await this.reload();throw error}
    if(i.id!=='recall'||error.code!=='NO_PRACTICE_WORDS')throw error
    if(!this.disposed){
     await this.reload()
     require('./learning-dialog').show({title:'先练几个词吧',content:'先完成一局有效词汇练习，有可回想的词后再兑换',showCancel:false})
    }
   }finally{if(!this.disposed)this.setData({busy:false})}
  },
  async useGood(){
   const i=this.data.selected
   if(this.data.busy||this.data.refreshing||!i?.usable||i.equipped||i.id==='recall'&&this.data.card&&!this.data.revealed)return
   if(i.in_game){
    const route=i.in_game==='match'?'/gameplay/word-match/word-match?mode=textbook':entry(i.in_game)
    if(this.data.fromMatch){studentNav.leave(this,route);return}
    studentNav.open(this,route);return
   }
   this.setData({busy:true})
   try{
    const receipt=await api.post('/shop/goods/'+encodeURIComponent(i.id)+'/use')
    if(!this.disposed){
     this.setData({card:receipt.card||null,revealed:false})
     await this.reload()
     if(i.permanent)wx.showToast({title:i.theme?'主题已应用':'已穿戴',icon:'none'})
    }
   }finally{if(!this.disposed)this.setData({busy:false})}
  },
  showProfile(){studentNav.open(this,'/pages/profile/profile')},
  async removeLook(){
   const i=this.data.selected
   if(!i?.permanent||!i.equipped)return
   this.setData({busy:true})
   try{await api.post('/shop/goods/'+encodeURIComponent(i.id)+'/remove');if(!this.disposed)await this.reload()}
   finally{if(!this.disposed)this.setData({busy:false})}
  },
  toggleCode(){if(!this.data.busy)this.setData({codeOpen:!this.data.codeOpen,inviteCode:''})},
  typeCode(e){this.setData({inviteCode:e.detail.value})},
  async redeemCode(){
   const code=this.data.inviteCode.replace(/[ -]/g,'').toUpperCase()
   if(this.data.busy||this.data.refreshing||this.confirming)return
   if(!/^[A-Z2-9]{12}$/.test(code)){wx.showToast({title:'请输入 12 位邀请码',icon:'none'});return}
   this.confirming=true
   try{
    if(!await confirm('确认领取会员','将绑定到当前学员 #'+this.data.me.learner_id+'。领取后不能转给其他账号。','确认领取')||this.disposed)return
    this.setData({busy:true})
    const receipt=await api.post('/me/member-code',{code})
    if(this.disposed)return
    this.setData({codeOpen:false,inviteCode:'',memberHint:''})
    await this.reload()
    if(!this.disposed){
     this.refreshClock()
     require('./learning-dialog').show({title:'已领取 '+receipt.days+' 天会员',content:'有效至 '+expiry(receipt.member_until)+'（北京时间）',showCancel:false})
    }
   }finally{
    this.confirming=false
    if(!this.disposed)this.setData({busy:false})
   }
  },
  async trial(){
   if(this.data.plus||this.data.trial_used||this.data.busy||this.data.refreshing)return
   if(!await confirm('领取 7 天超级会员体验？','每个账号可领取一次。','确认领取')||this.disposed)return
   this.setData({busy:true})
   try{await api.post('/me/trial');if(!this.disposed){await this.reload();this.refreshClock();wx.showToast({title:'会员体验已开启',icon:'none'})}}
   finally{if(!this.disposed)this.setData({busy:false})}
  }
 },['purchase','useGood','removeLook','trial','redeemCode','morePurchases'])
}
const purchaseRows=rows=>rows.map(row=>({...row,date:expiry(row.at)}))
module.exports={mount}
