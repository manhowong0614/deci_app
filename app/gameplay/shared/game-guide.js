const {entries}=require('../../lib/published-games')
const surface=require('./game-surface')

const instructions={
 match:['点一张英文卡，再找意思相同的中文卡。','配对成功，卡片消失；配错可以再找。','消完所有词卡就通关，点「提示」可看本课词表。'],
 maze:['读小得面前的词义提示，从相邻路牌里找对应的英文。','选对才能往前走，走错留在原地；需要时可以点亮路牌。','走到终点打开宝箱，回看沿路练过的词。'],
 sorting:['先点桌上的英文卡，再点动物、颜色或数字柜。','放错会提示词义，卡片不消失，可以换一个柜子。','收完词卡，就能看三类单词的中英对照。'],
 courier:['先听完包裹的英文。','点邮筒或把包裹拖过去，送给正确的中文意思。','送错不会丢包裹；送完本课全部包裹就完成。'],
 fireworks:['先按顺序听完两个英文声音。','照刚才的顺序，点两个对应的中文烟花。','点错可以重试；两枚都点对才会一起绽放。'],
 'sound-scout':['把 A、B、C 三个播音站各听一遍。','其中两个读的是同一个词，选出另外一个。','可以反复听。找对后再侦察下一组。'],
 mine:['看中文提示，按顺序把字模印到面团上。','烘烤时，印对的字母会留下；只要补好错的格子。','饼干都入盒后，还可以不用字模独立拼写。'],
 'mine-recall':['看中文提示，用键盘写出完整英文。','这一轮不提供字模；拼错可以留在本题修改。','拼对就烤好一块饼干，收满一盒完成练习。'],
 detective:['读提示，先圈出单词里写错的字母。','给它换上正确字母，修好后就能结案。','看不出来可以用提示，所有案件都能在结案簿回看。'],
 'word-vault':['看中文提示和字母格数，输入完整英文。','拼对才开门；拼错不换题，可以继续改。','需要时可看首字母，打开本轮所有门就完成。'],
 radio:['先听完参考音，再读出同一句话。','可以录两次比较，回听想保留的那一段，再点亮电台。','录音只在本机回听，不上传、不打分。'],
 relay:['先听小得说什么，再用英文接一句。','录好后先回听自己的回答，满意了再交棒。','停下来可以重录，录音不上传，也不打分。'],
 'picture-reporter':['先看图自己用英文说一句，不用照着念。','说完后先听参考播报，再回听自己的录音。','确认后完成这一站。录音不上传、不打分。'],
 claw:['看中文任务，从扭蛋里找出对应的英文词组。','点一下扭蛋，抓杆会跟过去抓取。','抓错可以重来，抓到的词组会装进回顾袋。'],
 blocks:['看中文动作，把缺的英文词块接到积木上。','只补空着的那一段，拼对了小得才会做出动作。','选错可以重试，完成后可以回看动作。'],
 'phrase-spotlight':['看中文提示，在整句英文里找对应的词组。','点词组两端的单词，两个方向都行。','框选要正好包含整个词组，照亮后再看下一句。'],
 camera:['先读中文，按英文顺序依次点词块。','点错不会打乱已拼好的词；需要时可以提示下一块。','整句拼对，相机就会拍照，作品会放进相册。'],
 comic:['先看漫画情境，再选一句贴切的英文台词。','拿不准可以先看句意；选错不会进入下一格。','配对后会看到角色接话，全部配好就有完整漫画。'],
 'sentence-canvas':['读整句英文，再在画板上选对象。','按句子调整数量、大小或年龄，画面会跟着变。','完成后点对照，画对的作品会收进回顾册。'],
}

const localNotice='教材选练不发地图星或金币，也不会解锁地图。'
function guide(id){
 const steps=instructions[id]
 const game=entries[id==='mine-recall'?'mine':id]
 return game?.id&&Array.isArray(steps)?{title:game.name,steps}:null
}

function show(page,id,initial){
 if(page.guideModal||page.guideDisposed)return Promise.resolve('ignored')
 const rule=guide(id)
 if(!rule)return Promise.resolve('unavailable')
 page.guideModal=true
 return new Promise(resolve=>{
  if(!wx.showModal){resolve('unavailable');return}
  try{
   wx.showModal({title:rule.title,content:rule.steps.join('\n')+'\n\n'+localNotice,
    confirmText:'开始练习',cancelText:initial?'返回':'取消',confirmColor:'#34684d',
    success:result=>resolve(result.confirm?'confirm':'cancel'),fail:()=>resolve('unavailable')})
  }catch(_){resolve('unavailable')}
 }).finally(()=>{page.guideModal=false})
}

const guideError='玩法说明没打开，点「再试一次」重新打开。'
function guidedPage(identify,page,replays={restart:true}){
 async function enter(){
  if(this.guideStarted||this.guideDisposed)return
  const id=this.guideId
  // An invalid route is handled by the original page, without creating a game.
  const answer=guide(id)?await show(this,id,true):'confirm'
  if(this.guideDisposed||answer==='ignored')return
  if(answer==='cancel'){
   wx.navigateBack?.({delta:1,fail:()=>wx.reLaunch?.({url:'/pages/home/home'})})
   this.setData({loading:false,guideRetry:true,error:'还没开始练习，可以重新打开玩法说明。'})
   return
  }
  if(answer!=='confirm'){this.setData({loading:false,guideRetry:true,error:guideError});return}
  this.guideStarted=true
  if(this.data.guideRetry)this.setData({guideRetry:false})
  const original=page.onLoad?.call(this,this.guideQuery)
  // The framework calls onShow while the native dialog is still waiting.
  if(this.guideVisible)page.onShow?.call(this)
  return original
 }
 const wrapped={...page,
  onLoad(query={}){
   this.guideQuery=query
   this.guideId=typeof identify==='function'?identify(query):identify
   surface.paint(this)
   return enter.call(this)
  },
  onShow(){this.guideVisible=true;surface.paint(this);if(this.guideStarted)return page.onShow?.call(this)},
  onHide(){this.guideVisible=false;if(this.guideStarted)return page.onHide?.call(this)},
  onUnload(){this.guideDisposed=true;if(this.guideStarted)return page.onUnload?.call(this)},
  retry(...args){if(!this.guideStarted)return enter.call(this);return (page.retry||page.load)?.apply(this,args)},
 }
 for(const [method,options] of Object.entries(replays)){
  if(!page[method])continue
  wrapped[method]=async function(...args){
   if(!this.guideStarted||this.guideDisposed||this.guideModal||this.loading||this.data.loading||this.data.busy||this.data.pending||this.data.recording||this.data.micStarting)return
   if(options?.when&&!options.when.call(this,...args))return
   const answer=await show(this,options?.guide||this.guideId,false)
   if(this.guideDisposed)return
   if(answer==='confirm')return page[method].apply(this,args)
   if(answer==='unavailable')wx.showToast?.({title:'玩法说明暂时打不开，请重试',icon:'none'})
  }
 }
 return Page(wrapped)
}

function changedLesson(e){return Number(e.currentTarget.dataset.lesson)!==this.data.lessonNo}
module.exports={guidedPage,guide,changedLesson}
