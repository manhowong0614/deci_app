const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/practice/rounds'
const game='action-blocks'
const lesson=6
const idPattern=/^[\w-]{16,96}$/
const key=()=>`blocks-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
function pucks(item){
  if(!item)return []
  const fixed={id:'fixed',label:item.anchor},gap={id:'gap',label:'?'}
  return item.side==='left'?[gap,fixed]:[fixed,gap]
}

guidedPage('blocks',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,pucks:[],options:[],
    stages:[],quiet:false},
  onLoad(){this.active=true;this.frames=0;return this.load(false)},
  onUnload(){this.active=false},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.action-blocks:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===game&&current.lesson_no===lesson)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{lesson_no:lesson,mode:'phrase',game,start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==game||(!run.complete&&!run.item))throw new Error('没有收到可拼的动作词组。')
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'积木屋没有打开，请重试。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const missed=run.last?.verdict==='miss'?run.last.option_id:null
    this.setData({run,pucks:pucks(run.item),options:(run.item?.options||[]).map(o=>({...o,missed:o.id===missed})),
      stages:[],notice:missed?'这块和现在的中文意思不搭，再试一块。':'',pending:false,limit:false})
  },
  choose(e){
    const {run,busy,stages,limit}=this.data
    const value=e.currentTarget.dataset.choice
    if(!run?.item||busy||limit||stages.length||this.request||!this.data.options.some(o=>o.id===value))return
    this.request={id:run.id,item_id:run.item.id,action:'snap',value,request_key:key()}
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
      if(run.last?.verdict==='acted')this.act(run.last.act)
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这轮已经试了很多次，可以开一轮新的。'})
      }else this.setData({pending:true,notice:'刚才没收到回执。重试不会重复播放或多算一题。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
  act(scene){if(scene)this.setData({stages:[{...scene,frame:++this.frames}]})},
  replay(){this.act(this.data.stages[0])},
  next(){if(this.data.stages.length)this.present(this.data.run)},
})
