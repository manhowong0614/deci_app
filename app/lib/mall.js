const {register,api,confirm}=require('./screen')
const {entry}=require('./writing-games')
const categories=[['frame','头像装扮'],['theme','主题皮肤'],['tool','游戏道具']].map(([id,label])=>({id,label}))
const benefits=[
 {title:'更多教材闯关机会',description:'每项必练能力每天可挑战 6 次，每个拓展玩法每天可练 4 次。'},
 {title:'进阶游戏畅玩',description:'听句拼轨道、问句过桥、句意摆渡、一词两扇门不限局数。'},
 {title:'金币奖励 ×2',description:'教材首次过关及签到领取双倍金币。'},
 {title:'薄弱词专练',description:'集中重练容易出错的教材词。'},
 {title:'家长周报',description:'查看近 7 天的学习进度、薄弱词和复练情况。'},
 {title:'会员专属装扮',description:'有效期内可使用极光光环头像。'},
]
const base='/pages/mall/detail'
function expiry(at){return at?new Date((at+28800)*1000).toISOString().slice(0,16).replace('T',' '):''}
function browse(items,category){return items.filter(i=>i.category===category)}
function displayGood(item,balance){
 const owned=item.permanent&&item.count>0
 const after=item.price===null?balance:balance-item.price
 const priceLabel=item.plus_only?'会员专属':`${item.price} 金币${item.quantity>1?' / 包':''}`
 const theme=item.category==='theme'
 const badge=item.equipped?(theme?'使用中':'已穿戴'):item.plus_only?'会员专属':owned?'已拥有':item.count?'库存 '+item.count:''
 const action=item.equipped?'管理':item.usable?(theme?'换主题':item.permanent?'去装扮':'去使用'):'兑换'
 return {...item,art:item.image_url?api.resource(item.image_url):'',after,priceLabel,badge,action,theme}
}
function pickFeatured(items){
 const options=items.filter(i=>!i.plus_only&&!i.purchase_blocked_reason&&!(i.permanent&&i.count))
 return options.find(i=>i.id==='mint')||options[0]||items[0]||null
}
function toDetail(view,id){wx.navigateTo({url:base+'?view='+view+(id?'&id='+encodeURIComponent(id):'')})}
function mount(detail=false){
 register({
  data:{categories,benefits,featured:null,category:'frame',items:[],visibleGoods:[],view:'item',busy:false,card:null,revealed:false},
  onLoad(q){
   if(detail)this.setData({view:['plus','purchases'].includes(q.view)?q.view:'item',title:q.view==='plus'?'超级会员':'商品详情',fromMatch:q.from==='match'&&q.id==='match_hint'})
   else if(categories.some(item=>item.id===q.category))this.setData({category:q.category})
  },
  async fetchView(){
   if(detail&&this.data.view==='purchases'){
    const page=await api.get('/shop/purchases')
    return {title:'购买记录',purchases:purchaseRows(page.items),purchaseCursor:page.next_cursor}
   }
   const [stock,me]=await Promise.all([api.get('/shop/goods'),api.get('/me')])
   const items=stock.items.filter(item=>categories.some(category=>category.id===item.category))
    .map(item=>displayGood(item,stock.balance))
   const selected=items.find(i=>i.id===this.query.id)||null
   return {...stock,me,items,selected,featured:detail?null:pickFeatured(items),visibleGoods:browse(items,this.data.category),
    memberArt:items.find(item=>item.id==='aurora')?.art||'',until:expiry(stock.member_until),
    title:detail?(this.data.view==='plus'?'超级会员':selected?.title||'商品详情'):'金币商城'}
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
  item(e){toDetail('item',e.currentTarget.dataset.id)}, plusPage(){toDetail('plus')},
  productAction(e){
   const item=this.data.items.find(good=>good.id===e.currentTarget.dataset.id)
   if(item?.action==='兑换')return this.purchase(e)
   if(item)this.item(e)
  },
  purchaseHistory(){toDetail('purchases')},
  async morePurchases(){
   if(!this.data.purchaseCursor)return
   const page=await api.get('/shop/purchases',{cursor:this.data.purchaseCursor})
   if(!this.disposed)this.setData({purchases:[...this.data.purchases,...purchaseRows(page.items)],purchaseCursor:page.next_cursor})
  },
  ledger(){wx.navigateTo({url:'/pages/shop/shop?view=ledger'})},
  learn(){wx.switchTab({url:'/pages/home/home'})},
  report(){wx.navigateTo({url:'/pages/account/account?view=member'})},
  contactMembership(){wx.navigateTo({url:'/pages/account/account?view=feedback&topic=membership'})},
  weak(){wx.navigateTo({url:api.roundUrl({source:'weak',mode:'review'})})},
  reveal(){if(this.data.card)this.setData({revealed:true})},
  async purchase(e){
   const id=e?.currentTarget?.dataset?.id
   const i=id?this.data.items.find(item=>item.id===id):this.data.selected
   if(!i||(i.permanent&&i.count&&!i.plus_only))return
   const blocked=i.plus_only?'这件装扮是超级会员专属，开通后即可使用。':
    i.purchase_blocked_reason==='NO_PRACTICE_WORDS'?'完成一局词汇练习后即可兑换。':
    i.purchase_blocked_reason?'当前商品暂时无法兑换。':
    i.after<0?'兑换需要 '+i.price+' 金币，你还差 '+(-i.after)+' 金币。':''
   if(blocked){wx.showModal({title:i.title,content:blocked,showCancel:false});return}
   const quantity=i.quantity>1?'，共 '+i.quantity+' 件':''
   if(!await confirm('兑换'+i.title+'？','本次花费 '+i.price+' 金币'+quantity+'。兑换后剩余 '+i.after+' 金币。','确认兑换')||this.disposed)return
   this.setData({busy:true})
   try{
    const receipt=await api.post('/shop/goods/'+encodeURIComponent(i.id)+'/buy',{price:i.price,quantity:i.quantity})
    if(!this.disposed){await this.reload();wx.showToast({title:receipt.debit?'兑换成功':'已拥有此装扮',icon:'none'})}
   }catch(error){
    if(['OFFER_CHANGED','OFFER_UNAVAILABLE'].includes(error.code)&&!this.disposed){await this.reload();throw error}
    if(i.id!=='recall'||error.code!=='NO_PRACTICE_WORDS')throw error
    if(!this.disposed){
     await this.reload()
     wx.showModal({title:'先练几个词吧',content:'先完成一局有效词汇练习，有可回想的词后再兑换',showCancel:false})
    }
   }finally{if(!this.disposed)this.setData({busy:false})}
  },
  async useGood(){
   const i=this.data.selected
   if(!i?.usable||i.equipped||i.id==='recall'&&this.data.card&&!this.data.revealed)return
   if(i.in_game){
    const route=i.in_game==='match'?'/gameplay/word-match/word-match?mode=textbook':entry(i.in_game)
    if(this.data.fromMatch){wx.navigateBack({delta:1,fail:()=>wx.redirectTo({url:route})});return}
    wx.navigateTo({url:route});return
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
  showProfile(){wx.navigateTo({url:'/pages/profile/profile'})},
  async removeLook(){
   const i=this.data.selected
   if(!i?.permanent||!i.equipped)return
   this.setData({busy:true})
   try{await api.post('/shop/goods/'+encodeURIComponent(i.id)+'/remove');if(!this.disposed)await this.reload()}
   finally{if(!this.disposed)this.setData({busy:false})}
  },
  async trial(){
   if(this.data.plus||this.data.trial_used)return
   if(!await confirm('领取 7 天超级会员体验？','每个账号可领取一次。','确认领取'))return
   this.setData({busy:true})
   try{await api.post('/me/trial');if(!this.disposed){await this.reload();this.refreshClock();wx.showToast({title:'会员体验已开启',icon:'none'})}}
   finally{if(!this.disposed)this.setData({busy:false})}
  }
 },['purchase','useGood','removeLook','trial','morePurchases'])
}
const purchaseRows=rows=>rows.map(row=>({...row,date:expiry(row.at)}))
module.exports={mount}
