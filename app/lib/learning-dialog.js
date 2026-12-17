const overlay=require('./page-overlay')

function settle(page,answer,render=true){
  const resolve=page.dialogResolve
  if(!resolve)return
  page.dialogResolve=null
  if(render){
    page.setData({learningDialog:null,dialogDraft:'',dialogError:''})
    overlay.sync(page)
  }
  resolve(answer)
}

function attach(page){
  page.inputDialog=function(e){
    if(this.data.learningDialog?.editable)this.setData({dialogDraft:e.detail.value,dialogError:''})
  }
  page.acceptDialog=function(event){
    if(!this.data.learningDialog?.editable)return settle(this,true)
    const value=(event?.detail?.value??this.data.dialogDraft).trim()
    if(!value||Array.from(value).length>30){
      this.setData({dialogError:value?'昵称最多 30 个字':'请输入昵称'})
      return
    }
    wx.hideKeyboard?.()
    settle(this,value)
  }
  page.dismissDialog=function(){settle(this,false)}
  page.holdDialog=function(){}
  const unload=page.onUnload
  page.onUnload=function(){
    settle(this,false,false)
    return unload?.call(this)
  }
}

function show({title,content,confirmText,showCancel=true,editable=false}){
  const stack=typeof getCurrentPages==='function'?getCurrentPages():[]
  const page=stack[stack.length-1]
  if(!page?.dismissDialog){
    return new Promise(resolve=>wx.showModal({title,content,confirmText,showCancel,editable,
      success:result=>resolve(editable&&result.confirm?result.content?.trim():result.confirm),fail:()=>resolve(false)}))
  }
  if(page.dialogResolve||page.disposed||page.guideDisposed)return Promise.resolve(false)
  wx.hideKeyboard?.()
  return new Promise(resolve=>{
    page.dialogResolve=resolve
    page.setData({dialogDraft:editable?content:'',dialogError:'',
      learningDialog:{title,content,editable,showCancel,confirmText:confirmText||(showCancel?'确定':'知道了')}})
    overlay.sync(page)
  })
}

module.exports={attach,show}
