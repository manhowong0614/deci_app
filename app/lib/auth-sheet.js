const api=require('./api')
const overlay=require('./page-overlay')
const legal=require('./legal-copy')
const sectionTitles={
  terms:['服务与登录','账号与对战','使用与联系'],
  privacy:['账号与学习数据','权限与反馈','资料管理']
}
function attach(config){
  config.data={...config.data,authOpen:false,authAgreed:false,authBusy:false,authError:'',authPolicy:''}
  Object.assign(config,{
    openSignin(){if(this.data.authBusy||this.data.authOpen)return;this.setData({authOpen:true,authAgreed:false,authError:'',authPolicy:''});overlay.sync(this)},
    closeAuth(){if(!this.data.authBusy){this.afterSignin=null;this.setData({authOpen:false,authAgreed:false,authError:'',authPolicy:''});overlay.sync(this)}},
    changeAuthAgreement(e){
      if(!this.data.authOpen||this.data.authBusy||this.data.authPolicy)return
      const values=e.detail.value
      this.setData({authAgreed:Array.isArray(values)&&values.includes('agree'),authError:''})
    },
    authHold(){},
    showAuthPolicy(e){
      if(!this.data.authOpen||this.data.authBusy)return
      const view=e.currentTarget.dataset.view, policy=legal[view]
      if(!sectionTitles[view]||!policy)return
      this.setData({authPolicy:view,authPolicyTitle:policy.title,
        authPolicySections:policy.paragraphs.map((text,index)=>({title:sectionTitles[view][index],text}))})
    },
    openAuthPrivacyGuide(){legal.openPrivacyGuide()},
    closeAuthPolicy(){this.setData({authPolicy:''})},
    async confirmAuth(){
      if(!this.data.authOpen||this.data.authPolicy||this.data.authBusy)return
      if(!this.data.authAgreed){this.setData({authError:'请先阅读并同意用户协议和隐私政策'});return}
      this.setData({authBusy:true,authError:''})
      try{
        await api.signIn(true)
        if(this.disposed)return
        this.setData({authOpen:false,authAgreed:false,authPolicy:''})
        overlay.sync(this)
        const resume=this.afterSignin
        this.afterSignin=null
        if(this.reload)await this.reload()
        else if(this.onAuthSuccess)await this.onAuthSuccess()
        if(resume&&!this.disposed&&this.data.me)await resume.call(this)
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
