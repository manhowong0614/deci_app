const api=require('../../lib/api')
const empty={prompt:null,nextPrompt:null,feedback:null,attempt:'',submitting:false,recallError:'',retryPending:false}
function hint(typed,expected){
  const clean=value=>value.trim().toLowerCase().replace(/’/g,"'").replace(/\s+/g,' ')
  const a=clean(typed),b=clean(expected)
  let i=0
  while(i<a.length&&i<b.length&&a[i]===b[i])i++
  if(i===a.length)return '开头对了，检查一下末尾缺了什么。'
  if(i===b.length)return '检查词尾，看看多写了什么。'
  return '从第 '+(i+1)+' 个字符开始核对拼写。'
}
const methods={
  startRecall(e){
    const index=Number(e.currentTarget.dataset.index)
    const list=this.data.detail?.practice
    if(!list?.[index]||this.data.refreshing||this.data.submitting)return
    this.setData({...empty,prompt:list[index],nextPrompt:list[index+1]||null})
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  leaveRecall(){if(!this.data.submitting)this.setData(empty)},
  typeRecall(e){
    if(!this.data.submitting&&!this.data.retryPending)this.setData({attempt:e.detail.value,recallError:''})
  },
  retryRecall(){this.setData({feedback:null,attempt:'',recallError:'',retryPending:false})},
  nextRecall(){
    if(this.data.nextPrompt)this.setData({...empty,prompt:this.data.nextPrompt})
  },
  reviewPlan(){wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
  async checkRecall(e){
    const {prompt,feedback,submitting,detail,refreshing}=this.data
    if(!prompt||feedback||submitting||refreshing)return
    const text=(e?.detail?.value??this.data.attempt).trim()
    if(!text){this.setData({recallError:'请先写下你的答案。'});return}
    this.setData({submitting:true,attempt:text,recallError:''})
    try{
      const result=await api.post('/dictionary/words/'+encodeURIComponent(detail.word_id)+'/recall',{key:prompt.key,text})
      if(this.disposed||this.data.prompt?.key!==prompt.key)return
      this.setData({feedback:{...result,hint:result.correct?'':hint(text,result.expected)},retryPending:false})
    }catch(error){
      if(this.disposed||this.data.prompt?.key!==prompt.key)return
      if(error.status===409||error.status===404){
        this.setData(empty)
        wx.showToast({title:'词条已更新，请重新练习',icon:'none'})
        await this.reload()
      }else if(error.status===401)this.openSignin()
      else this.setData({retryPending:!!error.network||error.status>=500,recallError:error.message||'同步失败，请重试。'})
    }finally{if(!this.disposed)this.setData({submitting:false})}
  }
}
module.exports={empty,methods}
