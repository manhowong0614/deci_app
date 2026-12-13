const {register,api}=require('../../lib/screen')

register({
  data:{invite:null,fromFriend:false},
  onLoad(query){
    this.fromFriend=/^[a-f0-9]{32}$/.test(query.code||'')
    if(this.fromFriend)api.rememberReferral(query.code)
  },
  async fetchView(){
    const invite=await api.get('/referrals')
    if(!invite.code&&!this.fromFriend){
      const {code}=await api.post('/referrals/share')
      invite.code=code
    }
    return {invite,fromFriend:this.fromFriend}
  },
  home(){wx.switchTab({url:'/pages/home/home'})},
  async prepareShare(){
    const result=await api.post('/referrals/share')
    this.setData({'invite.code':result.code,fromFriend:false})
  },
  onShareAppMessage(){
    const code=this.data.invite?.code
    return {title:'来得词一起学英语，新同学注册领金币',
      path:code?'/pages/referral/referral?code='+code:'/pages/home/home'}
  }
},['prepareShare'])
