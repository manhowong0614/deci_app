const {register}=require('../page')
const sound=require('../audio')
register('lesson',{
  example(e){
    const item=this.data.examples[e.currentTarget.dataset.index]
    this.setData({item})
    sound.word(this,item.word)
  },
  sample(e){
    const partIndex=Number(e.currentTarget.dataset.index??this.data.partIndex)
    const currentPart=this.data.item.parts[partIndex]
    this.setData({partIndex,currentPart})
    sound.play(this,sound.partClips(currentPart,{lit:partIndex}))
  }
})
