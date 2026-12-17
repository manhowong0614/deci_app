const {register,api}=require('../../lib/screen')
const versions=require('../../lib/versions')

register({
  data:{versions:versions.options,current:'child'},
  async fetchView(){
    try{
      const me=await api.get('/me')
      return {me,current:versions.preference(me.learner_id)}
    }catch(error){
      if(error.code!=='LOGIN_REQUIRED')throw error
      return {me:null,current:'child'}
    }
  },
  choose(e){
    const id=e.currentTarget.dataset.id
    if(!this.data.me){
      if(id==='child')return wx.reLaunch({url:versions.url(id)})
      return this.openSignin()
    }
    versions.choose(this.data.me.learner_id,id)
  }
},['choose'])
