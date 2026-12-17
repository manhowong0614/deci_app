const api=require('./api')
const personal=require('./personal')

async function loadInvite(active=()=>true){
  const invite=await api.get('/referrals')
  if(invite.code||!active())return invite
  const {code}=await api.post('/referrals/share')
  if(!code)throw new Error('暂时无法生成邀请，请重试。')
  return {...invite,code}
}
function message(code){
  return code?{title:'来得词一起学英语，新同学注册领金币',
    path:'/pages/referral/referral?code='+encodeURIComponent(code)}:personal.share()
}
const methods={
  async inviteFriends(){
    if(this.data.layoutEditing||this.data.inviteBusy)return
    if(!this.data.me){this.openSignin();this.afterSignin=this.inviteFriends;return}
    const request={}
    this.inviteRequest=request
    this.setData({inviteOpen:true,invite:null,inviteBusy:true,inviteError:''})
    try{
      const active=()=>this.inviteRequest===request&&!this.disposed
      const invite=await loadInvite(active)
      if(active())this.setData({invite,inviteBusy:false})
    }catch(error){
      if(this.inviteRequest!==request||this.disposed)return
      if(error.code==='LOGIN_REQUIRED'){
        this.closeInvite()
        this.openSignin()
        this.afterSignin=this.inviteFriends
      }else this.setData({inviteBusy:false,inviteError:error.message||'未能读取邀请信息，请重试。'})
    }
  },
  closeInvite(){
    this.inviteRequest=null
    this.setData({inviteOpen:false,invite:null,inviteBusy:false,inviteError:''})
  },
  onShareAppMessage(event){
    if(event?.from==='button'&&this.data.inviteOpen&&this.data.invite?.code)return message(this.data.invite.code)
    return personal.share()
  }
}
module.exports={methods,loadInvite,message}
