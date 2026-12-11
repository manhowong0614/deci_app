const api=require('../../lib/api')
const {guidedPage}=require('../shared/game-guide')
const route='/maze/rounds'
const kind='word-maze'
const key=()=>`maze-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const idPattern=/^[\w-]{16,96}$/
const centers=['16.667%','50%','83.333%']
const lanes=[0,1,2]
const rowHeight=89

function trail(run){
  const step=run.done, finalRow=run.total+1
  const hit=run.last?.verdict==='miss'?run.last.road:null
  const rows=Array.from({length:finalRow+1},(_,index)=>{
    const roads=index===step+1&&run.fork?run.fork.roads:[]
    const links=index>0&&index<=step?[run.path[index]]:
      index===finalRow&&run.complete?[1]:roads.map(road=>road.col)
    const prev=run.path[index-1]
    const edges=links.map(col=>({id:col,dir:col===prev?'straight':col>prev?'right':'left',
      left:centers[Math.min(col,prev)],done:index<=step||run.complete}))
    const cells=lanes.map(col=>{
      const sign=roads.find(road=>road.col===col)
      const passed=index>0&&index<=step&&run.path[index]===col
      const tile=index===0&&col===1?'start':index===finalRow&&col===1?'exit':passed?'visited':
        sign?'road':(index>step+1&&index<finalRow?'mist':'grove')
      return {col,tile,label:sign?.label||(passed?run.visited[index-1].en:''),
        roadId:sign?.id||'',hinted:!!sign&&sign.id===run.fork.hint,missed:!!sign&&sign.id===hit}
    })
    return {index,edges,cells}
  })
  return {rows,playerLeft:centers[run.complete?1:run.path[step]],playerTop:rowHeight*(run.complete?finalRow:step)}
}

guidedPage('maze',{
  data:{loading:true,busy:false,error:'',notice:'',pending:false,limit:false,run:null,rows:[],
    playerLeft:'50%',playerTop:0,quiet:false,chestOpen:false},
  onLoad(){this.active=true;return this.load(false)},
  onUnload(){this.active=false},
  retry(){return this.load(false)},
  restart(){return this.load(true)},
  async load(fresh){
    if(this.data.busy)return
    this.setData({loading:true,busy:true,error:'',notice:''})
    try{
      this.slot=this.slot||`deci.course.word-maze:${api.base()}`
      this.setData({quiet:wx.getStorageSync('deci.ui.appearance')?.motion==='quiet'})
      const saved=!fresh&&!this.startKey&&wx.getStorageSync(this.slot)
      let run
      if(typeof saved==='string'&&idPattern.test(saved)){
        try{
          const current=await api.coursePreview('GET',`${route}/${saved}`)
          if(current.game===kind&&current.unit_no===1)run=current
        }catch(e){if(e.code!=='ROUND_NOT_FOUND')throw e}
      }
      if(!run){
        this.startKey=this.startKey||key()
        run=await api.coursePreview('POST',route,{start_key:this.startKey})
        this.startKey=null
      }
      if(!this.active)return
      if(run.game!==kind||!run.path?.length)throw new Error('没有收到迷宫地图，请重试。')
      this.request=null
      wx.setStorageSync(this.slot,run.id)
      this.setData({chestOpen:false})
      this.present(run)
    }catch(e){if(this.active)this.setData({error:e.message||'迷宫暂时打不开，请重试。'})}
    finally{if(this.active)this.setData({loading:false,busy:false})}
  },
  present(run){
    const notice=run.last?.verdict==='miss'?'这条是岔路，小得还在原地。再选一块路牌。':''
    this.setData({run,...trail(run),notice,pending:false,limit:false})
  },
  move(e){
    const id=e.currentTarget.dataset.road
    if(this.data.run?.fork?.roads.some(road=>road.id===id))return this.submit('step',id)
  },
  hint(){if(!this.data.run?.fork?.hint)return this.submit('hint',null)},
  submit(action,road){
    const {run,busy,limit}=this.data
    if(!run?.fork||busy||limit||this.request)return
    this.request={id:run.id,kind:action,step:run.done,road,request_key:key()}
    return this.send()
  },
  async send(){
    if(this.data.busy||!this.request)return
    const {id,...body}=this.request
    this.setData({busy:true,pending:false,notice:''})
    try{
      const run=await api.coursePreview('POST',`${route}/${id}/actions`,body)
      this.request=null
      if(this.active)this.present(run)
    }catch(e){
      if(!this.active)return
      if(['STALE_CARDS','ROUND_COMPLETE','ROUND_NOT_FOUND'].includes(e.code)){
        this.request=null
        this.setData({busy:false})
        return await this.retry()
      }
      if(e.code==='ROUND_LIMIT'){
        this.request=null
        this.setData({limit:true,notice:'这局已经试了很多次，可以重新开一局。'})
      }else this.setData({pending:true,notice:'刚才没收到回执，重试不会多走一步。'})
    }finally{if(this.active)this.setData({busy:false})}
  },
  openChest(){if(this.data.run?.complete)this.setData({chestOpen:true})},
})
