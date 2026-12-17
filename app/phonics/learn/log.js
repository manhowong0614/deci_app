const {register}=require('../page')
const progress=require('../progress')
register('log',{
  data:{seen:0,count:0,rows:[],percent:0},
  showProgress(data){this.setData(data)},
  sync(){
    if(this.data.guest){this.openSignin();return}
    if(!this.data.unsynced&&this.data.merge)return progress.attach(this,{merge:true})
    return progress.attach(this,{refresh:true,retry:true})
  },
  onAuthSuccess(){return progress.attach(this,{refresh:true,merge:true})}
})
