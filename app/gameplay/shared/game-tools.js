const {confirm}=require('../../lib/screen')
const {cancelCheck}=require('../../lib/answer-completion')

// Use only the public question. These clues never reveal a private answer or spend a tool.
const hints={
  match:'先挑一个认识的英文词，默念它的意思，再找对应的中文卡。',
  maze:'先想想这个词表示人、事物、动作还是特点，排除类别不符的选项。',
  sorting:'试着把这个词放进一句话里。它在说谁、做什么，还是描述样子？',
  'meaning-switch':'先读空格前后两个词，再把候选词放回整句读一遍。',
  courier:'再听一次开头和结尾的音，想想它们能拼成哪个词。',
  fireworks:'先用听到的首音排除几张卡，再比较剩下单词的尾音。',
  'sound-scout':'先比较前两段。若听起来不同，用第三段找出相同的一对。',
  'sound-spell':'把读音拆成几个音节，先写清楚每个音节里的元音。',
  'listen-order':'先抓住句首的两个词，再跟着录音的停顿把词块分组。',
  mine:'先读一遍已有的字母，只填空位，别把整词重复输入。',
  detective:'从左往右读出每个音，检查是否漏了元音或重复了字母。',
  'word-vault':'从首字母开始，按音节拼写，最后再核对尾音。',
  'word-rebuild':'先找能连在一起读的字母组合，再确定词首和词尾。',
  radio:'先听示范在哪里停顿。跟读时按相同节奏分段，不用抢快。',
  relay:'先确定对方是在提问、邀请还是打招呼，再用一句话回应。',
  'picture-reporter':'先说图里有谁，再说正在做什么，最后补上地点。',
  claw:'想想动作通常搭配什么物品，特别注意动词后面的介词。',
  blocks:'先找核心动作，再看动作后面要接哪个介词或物品。',
  'phrase-spotlight':'先找词组的中心词，再向两边看。介词和冠词也可能属于词组。',
  'phrase-edit':'先判断这里表达时间、地点、方向还是固定搭配，再选介词。',
  camera:'先把人物和动作排好，再补上对象、地点或时间。',
  comic:'看看说话人想问什么、答什么。留意人称和说话的语气。',
  'sentence-canvas':'把人物、动作和物品分别找出来，只选原句中明确出现的细节。',
  'question-order':'先找疑问词或助动词，再找主语。问号放在最后。',
  'sentence-translate':'先核对谁做了什么，再排查时间和否定词有没有翻错。',
  'word-label':'看标签的意思，先在心里读一遍英文，再按发音拆开拼写。',
  'phrase-note':'读出空格两侧的词，想一想它们在课文里常和哪个词连用。',
  'word-form':'先找时间词和主语，再检查单复数、时态和词尾。',
  'sentence-gap':'先判断空格需要哪种词，再用中文句意核对。',
  'sentence-repair':'按顺序检查句首大写、人名和 I 的大写，最后补全句末标点。',
  postcard:'接着给出的开头，补充一个动作和一个细节。至少写三个英文单词。',
  'double-context':'先从较容易的句子猜一个词，再把它放进另一句验证。'
}
function hintFor(mode,data){
  const q=data.question
  const clue=hints[mode]
  if(!clue||!q)return ''
  if(q.kind==='pair'){
    const left=(q.cards||[]).filter(card=>!card.removed)
    const card=left.find(c=>c.id===data.missionPair)||left.find(c=>c.side==='en')
    return card?'找找与「'+card.label+'」意思相同的另一种语言的词卡。':clue
  }
  if(q.kind==='order'&&q.chips?.length)return '下一步排第 '+((data.picked?.length||0)+1)+' 块。'+clue
  if(q.answer_length>0&&q.kind==='typed')return '本题需填 '+q.answer_length+' 个字母。'+clue
  return clue
}
const methods={
  closeGameTip(){this.setData({gameTip:''})},
  gameHint(){
    const d=this.data
    if(d.gameTip)return this.closeGameTip()
    if(!d.question||d.busy||d.recording||d.starting||d.checkFailed||d.guideCard)return
    if(this.mission?.mode==='unit-match'&&d.question.review_words?.length)return this.openMatchWords()
    this.setData({gameTip:hintFor(this.mode,d)})
  },
  async replayGame(){
    const d=this.data
    if(this.closed||this.replayConfirming||d.loading||d.complete||!d.question||d.busy||d.checkFailed||
       d.guideCard||d.recording||d.starting||d.matchTransition||d.questionTransition||this.missionPending)return
    if(this.mission?.mode==='unit-match')return this.replayUnitMatch()
    if(this.mission?.desk){
      wx.showToast({title:'同桌 PK 进行中，结束后可单独重玩',icon:'none'})
      return
    }
    const ticket=d.question.ticket,round=d.missionRound?.id
    const cost=this.mission?.mode==='trial'?'新局开始计时后会使用一张体验券。':
      this.mission?'新局开始计时后按规则计次。':d.config.limited?'新局按练习规则计次。':''
    const pendingCheck=!!this.answerTimer
    this.replayConfirming=true
    cancelCheck(this)
    try{
      if(!await confirm('重玩本局？','将回到第一题，清空本局作答。'+cost,'重玩'))return
      const now=this.data
      if(this.closed||this.matchHidden||now.busy||now.complete||now.recording||now.starting||
         now.question?.ticket!==ticket||now.missionRound?.id!==round||this.missionPending)return
      if(this.mission)return await this.restartMission()
      return await this.startRound(now.level,{replay:true})
    }finally{
      this.replayConfirming=false
      if(pendingCheck&&!this.closed&&!this.matchHidden&&this.data.question?.ticket===ticket)this.checkWhenReady()
    }
  }
}
module.exports={methods,hintFor}
