const {register,api}=require('../../lib/screen')
const {loadInvite,message}=require('../../lib/invitation')

register({
  data:{invite:null,fromFriend:false},
  onLoad(query){
    this.fromFriend=/^[a-f0-9]{32}$/.test(query.code||'')
    if(this.fromFriend){
      api.rememberReferral(query.code)
      this.setData({fromFriend:true})
    }
  },
  async fetchView(){
    const invite=this.fromFriend?await api.get('/referrals'):await loadInvite()
    return {invite,fromFriend:this.fromFriend}
  },
  home(){wx.switchTab({url:'/pages/home/home'})},
  async prepareShare(){
    const result=await api.post('/referrals/share')
    this.setData({'invite.code':result.code,fromFriend:false})
  },
  onShareAppMessage(){return message(this.data.invite?.code)}
},['prepareShare'])
