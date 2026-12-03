const personal=require('../../lib/personal')
const api=personal.api
require('../../lib/appearance').register({
  data:{agreed:false,busy:false,pageError:''},
  onLoad(){},
  onShow(){},
  toggle(){this.setData({agreed:!this.data.agreed,pageError:''})},
  policy(e){personal.account(e.currentTarget.dataset.view)},
  close(){wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/home/home'})})},
  async login(){await this.run(()=>api.signIn(this.data.agreed))},
  async run(authorize){
    if(this.data.busy)return
    this.setData({busy:true,pageError:''})
    try{
      await authorize()
      try{const me=await api.get('/me');personal.remember(me.preferences,me.stage)}catch(_){}
      this.close()
    }catch(e){this.setData({pageError:e.message||'暂时无法登录，请重试'})}
    finally{this.setData({busy:false})}
  }
})

