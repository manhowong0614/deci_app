const {register,api}=require('../../lib/screen')

const path='/spaced-review'
const stale=new Set(['SPACED_EMPTY','SPACED_CLOSED','SPACED_CARD_CHANGED'])
const weekdays=['周日','周一','周二','周三','周四','周五','周六']

function dateLabel(stamp){
  const [,month,date]=stamp.split('-')
  return `${Number(month)}月${Number(date)}日`
}
function nextLabel(value){
  if(!value)return ''
  const [date,time]=value.split(' ')
  return dateLabel(date)+(time&&time!=='00:00'?' '+time:'')
}
function showPlan(plan){
  const peak=Math.max(0,...plan.agenda.map(row=>row.count))
  return {
    dayLabel:dateLabel(plan.day),weekday:weekdays[new Date(plan.day+'T00:00:00Z').getUTCDay()],
    nextLabel:nextLabel(plan.next_label),hasTasks:peak>0,
    agenda:plan.agenda.map((row,index)=>({
      ...row,label:index===0?'今天':row.date.slice(5).split('-').map(Number).join('/'),
      accessible:`${dateLabel(row.date)}，待复习 ${row.count} 词`,percent:peak?100*row.count/peak:0
    }))
  }
}
function showResult(row){return {...row,displayNext:nextLabel(row.next_label)}}
function steps(round){return Array.from({length:round?.total||0},(_,i)=>i)}

register({
  data:{plan:null,round:null,result:null,busy:false,feedback:null,rulesOpen:false},
  async fetchView(){
    const plan=await api.get(path)
    return {plan,schedule:showPlan(plan),round:plan.active,roundSteps:steps(plan.active),intervalText:plan.intervals.join(' → ')}
  },
  async change(post,body){
    this.setData({busy:true})
    try{
      const round=await api.post(post,body)
      if(this.disposed)return
      if(round.state==='completed'){
        this.setData({round:null,result:round,resultRows:round.results.map(showResult),feedback:null})
        await this.reload()
      }else this.setData({round,roundSteps:steps(round),result:null,feedback:round.feedback?showResult(round.feedback):null})
    }catch(error){
      if(stale.has(error.code)&&!this.disposed)await this.reload()
      throw error
    }finally{if(!this.disposed)this.setData({busy:false})}
  },
  start(){return this.change(path+'/sessions',{})},
  reveal(){
    const round=this.data.round
    if(round?.phase==='recall')return this.change(path+'/sessions/'+round.id+'/reveal',{card_id:round.card.id})
  },
  rate(e){
    const round=this.data.round,rating=e.currentTarget.dataset.rating
    if(round?.phase==='revealed'&&['remembered','forgot'].includes(rating)){
      return this.change(path+'/sessions/'+round.id+'/answer',{card_id:round.card.id,rating})
    }
  },
  toggleRules(){this.setData({rulesOpen:!this.data.rulesOpen})},
  async planAgain(){this.setData({result:null,feedback:null});await this.reload()},
  textbookReview(){wx.navigateTo({url:'/pages/course-review/course-review'})},
  wrongWords(){getApp().globalData.libraryTab=2;wx.switchTab({url:'/pages/library/library'})},
  learn(){wx.switchTab({url:'/pages/home/home'})}
},['start','reveal','rate','planAgain'])
