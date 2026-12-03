const api=require('./api')
const appearance=require('./appearance')
const personal=require('./personal')
const studentNav=require('./student-nav')
function confirm(title,content,confirmText){
  return new Promise(resolve=>wx.showModal({title,content,confirmText,success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
}
function confirmSwitch(previous,next,finished){
  const action=finished?'结算上一局':'结束上一局（本局无法继续）'
  return confirm('切换挑战？','上一局是「'+previous+'」。'+action+'后，开始所选的「'+next+'」。',finished?'结算切换':'确认切换')
}
// Only install a response if this page still wants that request.
function register(config,actions=[]){
  const fetchView=config.fetchView, load=config.onLoad, dispose=config.onUnload, show=config.onShow
  delete config.fetchView
  config.data={...config.data,loading:true,refreshing:false,pageError:'',refreshError:''}
  config.reload=async function(){
    const version=this.sequence=(this.sequence||0)+1
    const refreshing=!!this.hasView
    this.setData({loading:!refreshing,refreshing,pageError:'',refreshError:'',guestLocked:false})
    try{
      const patch=await fetchView.call(this)
      if(version!==this.sequence)return
      this.hasView=true
      this.setData({...patch,loading:false,refreshing:false})
      studentNav.refresh(this)
      if(patch.me){
        appearance.remember(this,patch.me.preferences)
        personal.remember(patch.me.preferences,patch.me.stage)
      }
    }catch(e){
      if(version===this.sequence){
        const message=e.message||'加载失败，请重试'
        if(refreshing&&e.code!=='LOGIN_REQUIRED')this.setData({loading:false,refreshing:false,refreshError:message})
        else{this.hasView=false;this.setData({loading:false,refreshing:false,guestLocked:e.code==='LOGIN_REQUIRED',pageError:message})}
      }
    }
  }
  config.openSignin=function(){wx.navigateTo({url:'/pages/signin/signin'})}
  config.onLoad=function(q){this.query=q;if(load)load.call(this,q)}
  config.onShow=show?async function(){
    await this.reload()
    if(!this.disposed&&!this.data.refreshing&&!this.data.pageError&&!this.data.refreshError)return show.call(this)
  }:function(){return this.reload()}
  config.onUnload=function(){this.sequence++;this.disposed=true;if(dispose)dispose.call(this)}
  // Async event handlers serialize mutations such as answers and redemptions.
  for(const name of actions){
    const action=config[name]
    config[name]=async function(...args){
      if(this.working)return
      this.working=true
      try{return await action.apply(this,args)}catch(e){
        if(!this.disposed){
          if(e.code==='LOGIN_REQUIRED')this.openSignin()
          else wx.showModal({title:'操作未完成',content:e.message||'请重试',showCancel:false})
        }
      }finally{this.working=false}
    }
  }
  appearance.register(config)
}
module.exports={register,confirm,confirmSwitch,api}
