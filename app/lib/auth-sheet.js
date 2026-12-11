const api=require('./api')
const overlay=require('./page-overlay')
function attach(config){
  config.data={...config.data,authOpen:false,authAgreed:false,authBusy:false,authError:'',authPolicy:''}
  Object.assign(config,{
    openSignin(){if(this.data.authBusy)return;this.setData({authOpen:true,authAgreed:false,authError:'',authPolicy:''});overlay.sync(this)},
    closeAuth(){if(!this.data.authBusy){this.setData({authOpen:false,authError:'',authPolicy:''});overlay.sync(this)}},
    toggleAuthAgreement(){if(!this.data.authBusy)this.setData({authAgreed:!this.data.authAgreed,authError:''})},
    authHold(){},
    showAuthPolicy(e){const policy=require('./legal-copy')[e.currentTarget.dataset.view];if(policy)this.setData({authPolicy:e.currentTarget.dataset.view,authPolicyTitle:policy.title,authPolicyParagraphs:policy.paragraphs})},
    closeAuthPolicy(){this.setData({authPolicy:''})},
    async confirmAuth(){
      if(this.data.authBusy)return
      if(!this.data.authAgreed){this.setData({authError:'请先阅读并同意用户协议和隐私政策'});return}
      this.setData({authBusy:true,authError:''})
      try{
        await api.signIn(true)
        if(this.disposed)return
        this.setData({authOpen:false,authPolicy:''})
        overlay.sync(this)
        if(this.reload)await this.reload()
        else if(this.onAuthSuccess)await this.onAuthSuccess()
      }catch(e){if(!this.disposed)this.setData({authError:e.message||'暂时无法登录，请重试'})}
      finally{if(!this.disposed)this.setData({authBusy:false})}
    }
  })
}
function openCurrent(){
  const pages=typeof getCurrentPages==='function'?getCurrentPages():[]
  const page=pages[pages.length-1]
  if(page?.openSignin){page.openSignin();return}
  const app=typeof getApp==='function'?getApp():null
  if(app?.globalData)app.globalData.authRequested=true
  wx.switchTab({url:'/pages/home/home'})
}
module.exports={attach,openCurrent}
