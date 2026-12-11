const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const game='phrase-claw'
const key=()=>`claw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const idPattern=/^[\w-]{16,96}$/
const slots=['16.67%','50%','83.33%']

guidedPage('claw',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,run:null,item:null,
    prize:null,result:'',target:'',arm:'50%',quiet:false,limit:false},
  onLoad(){
    this.active=true
    return this.load(false)
  },
  onUnload(){
    this.active=false
    this.endAnimation?.()
  },
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({loading:true,busy:true,error:'',notice:'',limit:false})
    try{
      this.storage=this.storage||`deci.course.phrase-claw:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.storage)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===game&&current.lesson_no===1)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{mode:'phrase',lesson_no:1,game,start_key:this.startKey})
        this.startKey=null
      }
      if(this.active){
        wx.setStorageSync(this.storage,run.id)
        this.request=null
        this.present(run)
      }
    }catch(e){
      if(this.active)this.setData({error:e.message||'抓抓机暂时打不开，请重试。'})
    }finally{
      if(this.active)this.setData({loading:false,busy:false})
    }
  },
  present(run){
    if(!run?.id||(!run.complete&&!run.item))throw new Error('抓抓机没有收到新一轮词组。')
    const prize=!run.complete&&run.last?.verdict==='miss'?run.last:null
    this.setData({run,item:run.item,prize,result:prize?'miss':'',target:prize?.option_id||'',
      arm:'50%',pending:false,notice:'',limit:false})
  },
  choose(e){
    const {run,item,busy,result,limit}=this.data
    if(busy||this.request||result==='caught'||limit||!item)return
    const value=e.currentTarget.dataset.choice
    const index=item.options.findIndex(option=>option.id===value)
    if(index<0)return
    this.request={runId:run.id,item_id:item.id,action:'grab',value,request_key:key()}
    this.setData({arm:slots[index],target:value})
    return this.send()
  },
  animate(){
    if(this.data.quiet)return Promise.resolve()
    return new Promise(resolve=>{
      const timer=setTimeout(()=>this.endAnimation?.(),540)
      this.endAnimation=()=>{clearTimeout(timer);this.endAnimation=null;resolve()}
    })
  },
  async send(){
    if(!this.request||this.data.busy)return
    const {runId,...body}=this.request
    this.setData({busy:true,notice:'',result:'grabbing',prize:null,pending:false})
    const motion=this.animate()
    try{
      const [run]=await Promise.all([api.coursePreview('POST',`${route}/${runId}/actions`,body),motion])
      this.request=null
      if(this.active)this.setData({run,prize:run.last,result:run.last.verdict})
    }catch(e){
      this.endAnimation?.()
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({result:'',limit:true,notice:'这局已经试了很多次。可以开一局新的。'})
      }else{
        this.setData({result:'',pending:true,notice:'这次没收到结果，点「再试一次」就好。'})
      }
    }finally{
      if(this.active)this.setData({busy:false})
    }
  },
  next(){
    if(!this.data.busy&&this.data.result==='caught')this.present(this.data.run)
  },
})
