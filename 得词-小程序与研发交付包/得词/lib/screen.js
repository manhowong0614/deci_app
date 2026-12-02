const api=require('./api')
const appearance=require('./appearance')
function confirm(title,content,confirmText){
  return new Promise(resolve=>wx.showModal({title,content,confirmText,success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
}
function confirmSwitch(previous,next,finished){
  const action=finished?'结算上一局':'结束上一局（本局无法继续）'
  return confirm('切换挑战？','上一局是「'+previous+'」。'+action+'后，开始所选的「'+next+'」。',finished?'结算切换':'确认切换')
}
// Only install a response if this page still wants that request.
function register(config,actions=[]){
  const fetchView=config.fetchView, load=config.onLoad, dispose=config.onUnload
  delete config.fetchView
  config.data={...config.data,loading:true,pageError:''}
  config.reload=async function(){
    const version=this.sequence=(this.sequence||0)+1
    this.setData({loading:true,pageError:''})
    try{
      const patch=await fetchView.call(this)
      if(version!==this.sequence)return
      this.setData({...patch,loading:false})
      if(patch.me)appearance.remember(this,patch.me.preferences)
    }catch(e){
      if(version===this.sequence)this.setData({loading:false,pageError:e.message||'加载失败，请重试'})
    }
  }
  config.enterCredential=function(e){this.devCredential=e.detail.value}
  config.connectLocal=async function(){
    if(this.localLoginPending)return
    this.localLoginPending=true
    try{await api.useDevelopmentToken(this.devCredential||'');this.devCredential='';await this.reload()}
    catch(e){wx.showToast({title:e.message,icon:'none'})}
    finally{this.localLoginPending=false}
  }
  config.onLoad=function(q){this.query=q;this.setData({allowDevLogin:api.developmentLoginAvailable()});if(load)load.call(this,q)}
  config.onShow=function(){return this.reload()}
  config.onUnload=function(){this.sequence++;this.disposed=true;if(dispose)dispose.call(this)}
  // Async event handlers serialize mutations such as answers and redemptions.
  for(const name of actions){
    const action=config[name]
    config[name]=async function(...args){
      if(this.working)return
      this.working=true
      try{return await action.apply(this,args)}catch(e){
        if(!this.disposed)wx.showModal({title:'操作未完成',content:e.message||'请重试',showCancel:false})
      }finally{this.working=false}
    }
  }
  appearance.register(config)
}
module.exports={register,confirm,confirmSwitch,api}
