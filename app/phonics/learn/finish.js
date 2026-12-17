const {register,open}=require('../page')
const {courses}=require('../catalog')
register('finish',{
  load(q){
    const {course}=this.data
    const mode=q.mode==='spell'?'spell':'listen'
    const words=course.words.slice()
    if(!this.scope&&mode==='spell')words.push(words.shift())
    const value=this.scope?.summary?.mode===mode?this.scope.summary.result:q.result
    const result=typeof value==='string'&&/^[01]+$/.test(value)&&value.length<=words.length?value:''
    const correct=result.split('1').length-1
    const review=words.slice(0,result.length).map((word,i)=>({word,missed:result[i]==='0'}))
    this.setData({correct,mode,review,answered:result.length,partial:result.length<words.length,
      next:this.scope?null:courses[(course.id+1)%courses.length]})
  },
  again(){open(this,this.data.mode,{v:this.data.course.id,fresh:1},true)},
  nextCourse(){
    if(this.scope){
      if(this.data.partial)return open(this,this.data.mode,{},true)
      return open(this,this.data.mode==='listen'?'spell':'listen',{},true)
    }
    open(this,'lesson',{v:this.data.next.id},true)
  }
})
