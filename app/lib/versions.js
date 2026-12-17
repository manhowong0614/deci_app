// A device preference only. All family data still requires a confirmed server-side link.
const teacherEnabled=false
const options=[
  {id:'child',name:'学生版',icon:'review',title:'学单词，练拼读'},
  {id:'parent',name:'家长版',icon:'profile',title:'看进度，定目标'},
  {id:'teacher',name:'教师版',icon:'books',title:'推荐练习，看参与'}
].filter(item=>teacherEnabled||item.id!=='teacher')
const key=id=>'deci.startVersion.'+id
const valid=id=>options.some(o=>o.id===id)
function preference(learner){
  const id=learner&&wx.getStorageSync(key(learner))
  return valid(id)?id:'child'
}
function url(id){
  return !valid(id)||id==='child'?'/pages/home/home':'/pages/family/family?workspace=1&tab='+id
}
function choose(learner,id){
  if(!learner||!valid(id))return
  const previous=preference(learner)
  wx.setStorageSync(key(learner),id)
  wx.reLaunch({url:url(id),fail:()=>{
    wx.setStorageSync(key(learner),previous)
    wx.showToast({title:'切换失败，请重试',icon:'none'})
  }})
}
function open(){
  wx.navigateTo({url:'/pages/family/versions'})
}
module.exports={options,preference,choose,open,url}
