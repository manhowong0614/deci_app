const {register,confirm,api}=require('../../lib/screen')
const stamp=n=>new Date((n+28800)*1000).toISOString().slice(0,16).replace('T',' ')
const withPrice=item=>({...item,price:(item.amount/100).toFixed(2)})
const title={simulate:'模拟付款成功',cancel:'取消订单',refund:'申请模拟退款'}
register({
  data:{child:0,offers:[],orders:[],busy:false},
  onLoad(q){this.setData({child:Number(q.child)||0})},
  onHide(){this.sequence++;this.hasView=false;this.setData({loading:true,offers:[],orders:[],nickname:''})},
  async fetchView(){
    const child=this.data.child
    const receipts=await api.get('/family/orders')
    if(!receipts.sandbox||receipts.sales)throw new Error('当前仅支持内部验收。')
    const report=child?await api.get('/family/report',{child}):null
    return {offers:(report?.offers||[]).map(withPrice),nickname:report?.nickname,
      orders:receipts.orders.map(r=>({...withPrice(r),createdAt:stamp(r.created),expiresAt:stamp(r.expires)}))}
  },
  async submit(path,body){
    this.setData({busy:true})
    try{
      const result=await api.post('/family/orders'+path,body)
      if(this.disposed)return
      await this.reload()
      wx.showToast({title:result.label,icon:'none'})
    }finally{if(!this.disposed)this.setData({busy:false})}
  },
  async create(e){
    const plan=this.data.offers.find(p=>p.id===e.currentTarget.dataset.id)
    if(!plan||this.data.busy)return
    if(await confirm('确认验收订单','学员 #'+this.data.child+' · '+plan.label+' · 模拟金额 ¥'+plan.price+'。新套餐会替换该学员的未支付订单。','模拟下单')){
      await this.submit('',{child:this.data.child,plan:plan.id,amount:plan.amount})
    }
  },
  async act(e){
    const {id,action}=e.currentTarget.dataset
    const order=this.data.orders.find(item=>item.id===id)
    if(!order||!title[action]||this.data.busy)return
    const note={simulate:'将发放测试会员权益，不会扣款。',cancel:'取消后不会开通会员。',refund:'审核通过后将撤回对应的剩余会员时间，无实际款项退回。'}
    if(await confirm(title[action],'学员 #'+order.child+' · '+order.days+' 天 · ¥'+order.price+'。'+note[action],'确认')){
      await this.submit('/action',{order:id,action})
    }
  }
},['create','act'])
