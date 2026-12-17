const {image}=require('../lib/image-assets')
const courses=[
  ['a','æ','ae','嘴巴张大，嘴角向两边咧。',['cat','bag','hat']],
  ['e','ɛ','eh','嘴巴微张，舌尖轻抵下齿。',['pen','bed','red']],
  ['i','ɪ','ih','嘴唇放松，短促地发音。',['pig','sit','big']],
  ['o','ɑ','ah','嘴巴张开，舌头稍向后。',['hot','pot','mom']],
  ['u','ʌ','uh','下巴放松，轻轻发一个短音。',['sun','bus','cup']]
].map(([letter,ipa,clip,tip,words],id)=>({id,letter,upper:letter.toUpperCase(),ipa,tip,words,sound:'ph-'+clip}))
const meaning={cat:'小猫',bag:'书包',hat:'帽子',pen:'钢笔',bed:'床',red:'红色',pig:'小猪',sit:'坐',big:'大',hot:'热的',pot:'锅',mom:'妈妈',sun:'太阳',bus:'巴士',cup:'杯子'}
const entries={}
for(const course of courses){
  course.words.forEach((word,index)=>{
    const parts=word.split('').map((letter,i)=>{
      if(i===1)return {index:i,letter,ipa:course.ipa,sound:course.sound}
      const ph=letter==='c'?'k':letter
      return {index:i,letter,sound:'ph-'+ph,ipa:({r:'ɹ',g:'ɡ'})[ph]||ph}
    })
    const picture=image(word==='cat'?'/assets/brand/xiaode-avatar.png':'/assets/phonics/'+word+'.svg')
    entries[word]={word,zh:meaning[word],v:course.id,index,parts,picture}
  })
}
const letters='abcdefghijklmnopqrstuvwxyz'.split('').map((lower,id)=>({
  id,lower,upper:lower.toUpperCase(),v:courses.findIndex(c=>c.letter===lower)
}))
const menu=[
  ['letters','字母乐园','mine','26 个字母'],['blend','拆音合读','word-rebuild','听音再合读'],
  ['listen','听音辨词','sound-scout','听音选单词'],['spell','听音拼词','sound-spell','听音拼单词']
].map(([view,title,cover,subtitle])=>({view,title,subtitle,cover:image('/assets/game-covers/'+cover+'.jpg')}))
function index(value,size){
  const n=Number(value)
  return Number.isInteger(n)&&n>=0&&n<size?n:0
}
function lesson(v,i=0){
  const course=courses[index(v,courses.length)]
  return {course,item:entries[course.words[index(i,course.words.length)]],examples:course.words.map(w=>entries[w])}
}
function order(list){
  const shuffled=list.slice()
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]
  }
  return shuffled
}
function question(course,round,mode){
  const word=course.words[mode==='spell'?(round+1)%course.words.length:round]
  if(mode==='listen'){
    const others=order(courses.filter(c=>c!==course)).slice(0,2).map(c=>c.words[round])
    const choices=order([word,...others]).map((w,i)=>({...entries[w],key:'ABC'[i]}))
    return {target:entries[word],choices}
  }
  const extra=order('mnspt'.split('')).find(c=>!word.includes(c))
  const pool=order([...word,extra]).map((letter,id)=>({id,letter}))
  return {target:entries[word],pool}
}
module.exports={courses,letters,menu,entries,lesson,question,index,order}
