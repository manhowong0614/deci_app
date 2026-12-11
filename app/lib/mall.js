const {register,api,confirm}=require('./screen')
const {url}=require('./training')
const categories=[['frame','头像装扮','★'],['theme','主题皮肤','◈'],['tool','游戏道具','✦']].map(([id,label,icon])=>({id,label,icon}))
const benefits=['教材基础奖励与签到金币 ×2','薄弱词专练','七日学报','限定装扮']
const base='/pages/mall/detail'
function expiry(at){return at?new Date((at+28800)*1000).toISOString().slice(0,16).replace('T',' '):''}
function browse(items,category){return items.filter(i=>i.category===category)}
function displayGood(item,balance){
 const owned=item.permanent&&item.count>0
 const after=item.price===null?balance:balance-item.price
 const priceLabel=item.plus_only?'PLUS 限定':`${item.price} 金币${item.quantity>1?' / 包':''}`
 const theme=item.category==='theme'
 const badge=item.equipped?(theme?'使用中':'已穿戴'):item.plus_only?'PLUS 限定':owned?'已拥有':''
 const action=item.equipped?'管理':item.usable?(theme?'换主题':item.permanent?'去装扮':'去使用'):
  item.plus_only||item.purchase_blocked_reason||after<0?'查看':'去兑换'
 return {...item,after,priceLabel,badge,action,theme}
}
function pickFeatured(items){
 const options=items.filter(i=>!i.plus_only&&!i.purchase_blocked_reason&&!(i.permanent&&i.count))
 return options.find(i=>i.id==='mint')||options[0]||items[0]||null
}
function toDetail(view,id){wx.navigateTo({url:base+'?view='+view+(id?'&id='+encodeURIComponent(id):'')})}
function mount(detail=false){
 register({
  data:{categories,benefits,featured:null,category:'frame',items:[],visibleGoods:[],view:'item',busy:false,card:null,revealed:false},
  onLoad(q){if(detail)this.setData({view:['plus','purchases'].includes(q.view)?q.view:'item',title:q.view==='plus'?'PLUS 会员':'商品与背包'})},
  async fetchView(){
   if(detail&&this.data.view==='purchases'){
    const page=await api.get('/shop/purchases')
    return {title:'购买记录',purchases:purchaseRows(page.items),purchaseCursor:page.next_cursor}
   }
   const [stock,me]=await Promise.all([api.get('/shop/goods'),api.get('/me')])
   const items=stock.items.filter(item=>categories.some(category=>category.id===item.category))
    .map(item=>displayGood(item,stock.balance))
   const selected=items.find(i=>i.id===this.query.id)||null
   return {...stock,me,items,selected,featured:detail?null:pickFeatured(items),visibleGoods:browse(items,this.data.category),until:expiry(stock.member_until),title:detail?(this.data.view==='plus'?'PLUS 会员':selected?.title||'商品与背包'):'金币商城'}
  },
  onShow(){
   if(!detail){
    const state=getApp().globalData
    if(state.mallCategory){this.switchCategory({currentTarget:{dataset:{id:state.mallCategory}}});delete state.mallCategory}
   }
   this.refreshClock()
  },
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
  purchaseHistory(){toDetail('purchases')},
  async morePurchases(){
   if(!this.data.purchaseCursor)return
   const page=await api.get('/shop/purchases',{cursor:this.data.purchaseCursor})
   if(!this.disposed)this.setData({purchases:[...this.data.purchases,...purchaseRows(page.items)],purchaseCursor:page.next_cursor})
  },
  ledger(){wx.navigateTo({url:'/pages/shop/shop?view=ledger'})},
  learn(){wx.switchTab({url:'/pages/home/home'})},
  report(){wx.navigateTo({url:'/pages/account/account?view=member'})},
  weak(){wx.navigateTo({url:api.roundUrl({source:'weak',mode:'review'})})},
  reveal(){if(this.data.card)this.setData({revealed:true})},
  async purchase(){
   const i=this.data.selected
   if(!i||i.plus_only||i.purchase_blocked_reason||i.after<0||(i.permanent&&i.count))return
   if(!await confirm('兑换'+i.title+'？','账户余额 '+this.data.balance+' 金币，本次共 '+i.price+' 金币。','确认兑换'))return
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
    const me=this.data.me
    wx.navigateTo({url:url('training',{book:me?.book_id,unit:me?.unit_id,mode:'free',game:'W01'})});return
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
  async removeLook(){
   const i=this.data.selected
   if(!i?.permanent||!i.equipped)return
   this.setData({busy:true})
   try{await api.post('/shop/goods/'+encodeURIComponent(i.id)+'/remove');if(!this.disposed)await this.reload()}
   finally{if(!this.disposed)this.setData({busy:false})}
  },
  async trial(){
   if(this.data.plus||this.data.trial_used)return
   if(!await confirm('领取 7 天 PLUS 体验？','每个账号仅一次。到期不自动续费，不影响基础学习。','确认领取'))return
   this.setData({busy:true})
   try{await api.post('/me/trial');if(!this.disposed){await this.reload();this.refreshClock();wx.showToast({title:'PLUS 体验已开启',icon:'none'})}}
   finally{if(!this.disposed)this.setData({busy:false})}
  }
 },['purchase','useGood','removeLook','trial','morePurchases'])
}
const purchaseRows=rows=>rows.map(row=>({...row,date:expiry(row.at)}))
module.exports={mount}
