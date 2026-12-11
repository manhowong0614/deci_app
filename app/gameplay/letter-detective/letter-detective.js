const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const game='letter-detective'
const idPattern=/^[\w-]{16,96}$/
const key=()=>`case-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`

guidedPage('detective',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,tiles:[],choices:[],
    repaired:null,turn:1,quiet:false},
  onLoad(){this.active=true;return this.load(false)},
  onUnload(){this.active=false},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.letter-detective:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===game&&current.lesson_no===1)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{lesson_no:1,mode:'spell',game,start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||(!run.complete&&!run.item?.letters?.length))throw new Error('没有收到拼写案件，请重试。')
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'侦探事务所暂时打不开。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const item=run.item
    const mistake=run.last?.verdict==='miss'?run.last.index:-1
    const mistakenOption=run.last?.verdict==='bad_repair'?run.last.option_id:null
    const tiles=(item?.letters||[]).map((letter,index)=>({letter,index,
      marked:item.marked===index,hint:item.hint===index,miss:index===mistake}))
    const choices=(item?.options||[]).map(choice=>({...choice,miss:choice.id===mistakenOption}))
    this.setData({run,tiles,choices,repaired:null,turn:Math.min(run.total,run.done+1),pending:false,limit:false,
      notice:mistake>=0?'这格是对的，再找找。':mistakenOption?'这颗不合适，可疑字母还圈着。':''})
  },
  inspect(e){
    const index=Number(e.currentTarget.dataset.index)
    if(this.data.run?.item?.marked===null&&this.data.tiles.some(tile=>tile.index===index)){
      return this.submit('inspect',index)
    }
  },
  hint(){
    const item=this.data.run?.item
    if(item?.hint===null&&item.marked===null)return this.submit('trace',null)
  },
  replace(e){
    const value=e.currentTarget.dataset.choice
    if(this.data.choices.some(choice=>choice.id===value))return this.submit('repair',value)
  },
  submit(action,value){
    const {run,busy,repaired,limit}=this.data
    if(!run?.item||busy||repaired||limit||this.request)return
    this.request={id:run.id,item_id:run.item.id,action,value,request_key:key()}
    return this.send()
  },
  async send(){
    if(this.data.busy||!this.request)return
    const {id,...body}=this.request
    this.setData({busy:true,pending:false,notice:''})
    try{
      const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
      this.request=null
      if(!this.active)return
      this.present(run)
      if(run.last?.verdict==='closed'){
        const c=run.last.case
        const before=[...c.broken].map((letter,index)=>({letter,index,changed:index===c.index}))
        const after=[...c.word].map((letter,index)=>({letter,index,changed:index===c.index}))
        this.setData({repaired:{...c,before,after}})
      }
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮已经试了很多次，可以重新开一轮。'})
      }else this.setData({pending:true,notice:'刚才没收到回执，重试不会重复结案。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
  next(){if(this.data.repaired)this.present(this.data.run)},
})
