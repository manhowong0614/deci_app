const {register,api}=require('../../lib/screen')
const {create,actions}=require('../../lib/game-session')
const config=create(),load=config.onLoad
config.data={...config.data,redirectError:'',transferring:false}
config.transfer=function(){this.setData({transferring:true,redirectError:''});wx.redirectTo({url:'/gameplay/session/session?'+api.query(this.query),fail:()=>{if(!this.disposed)this.setData({transferring:false,redirectError:'场景暂未打开，本局进度已保留。'})}})}
config.onLoad=function(q){load.call(this,q);this.transfer()}
register(config,actions)
