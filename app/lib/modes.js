const modes = [
  {id:'clear', name:'单词消消乐', tip:'在混排的词卡中，依次点选一个英文单词和它的中文释义。配对正确的两张卡会消除，配错的卡会留在原处，可以重新选择。消除所有词卡即可完成本局。'},
  {id:'pair', name:'单词配对', tip:'左边是英文单词，右边是中文释义。左右各选一张，意思相同就能配对消除。先独立尝试，使用提示或配错的词不计入首次独立答对数。配完所有词卡即可查看成绩。'},
  {id:'spell', name:'单词填空', tip:'先看中文释义和已经给出的字母，想一想完整单词该怎么拼。在输入框填入缺少的字母，也可以写出整个单词。点「核对答案」查看正确拼写，再继续下一题。'},
  {id:'listen', name:'听音选词', tip:'点「播放发音」，听清后从选项中选出你听到的英文单词。没听清可以再播放一次。点选就会提交答案，随后可以核对这个词的拼写和中文意思。'},
  {id:'flash', name:'背单词', tip:'先看英文单词，试着自己说出中文意思，再点「翻看释义」核对。能独立想出就选「记住了」，还需要提示就选「还不熟」。看完本组词卡后，可以查看自己的记忆情况。'},
  {id:'article', name:'文章拆词', tip:'先通读短文，遇到不熟悉的下划线词，可以点开查看释义。读完后点「开始短文词义挑战」，根据刚读过的内容，为每个英文单词选择中文释义。'},
  {id:'context', name:'语境侦探', tip:'先读含有空格的英文句子，结合中文提示判断这里要表达的意思，再选出最适合填入的单词。提交后读一遍完整例句，看看这个词在句中是怎么用的。'},
  {id:'order', name:'句子拼图', tip:'先读中文句意，再按英文语序依次点选短语，拼成完整句子。顺序有误时，点「撤回上一块」调整。用完所有短语后，点「核对句序」对照完整例句。'},
  {id:'gauntlet', name:'首领试炼', tip:'本关依次轮换听音、语境选词、拼写和组句四种题型。'}
]
const lanes = [
  {id:'words', name:'词义与拼写', ids:['clear','pair','spell']},
  {id:'reading', name:'听读练习', ids:['listen','flash','article']},
  {id:'quest', name:'综合挑战', ids:['context','order','gauntlet']}
]
function activityLanes(activities){
  return lanes.map(lane=>({...lane,items:activities.filter(a=>lane.ids.includes(a.id))}))
    .filter(lane=>lane.items.length)
}
function modeName(id){const mode=modes.find(m=>m.id===id);return mode ? mode.name : id==='book'?'教材挑战':'错词复习'}
function modeTip(id) {
  const mode=modes.find(item=>item.id===id)
  if(mode)return mode.tip
  if(id==='book')return '本组单词来自你选定的教材单元。读英文单词，从选项中选出对应的中文释义。每题只能提交一次，核对后再做下一词。答完整组即可查看成绩。'
  if(id==='articleQuiz')return '回想这个单词在短文里表达的意思，从选项中选出对应的中文释义。点选后核对答案，再继续下一词。答完本局所有单词，即可查看哪些词还需要巩固。'
  return '逐个复习本组单词。先看英文回想词义，再从选项中选出对应的中文释义。点选后可以核对答案，答完整组后查看哪些词还需要练习。'
}
module.exports={modes,modeName,modeTip,activityLanes}
