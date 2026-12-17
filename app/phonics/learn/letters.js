const {register,open}=require('../page')
const {letters}=require('../catalog')
const sound=require('../audio')

function select(page,letter){
  const names=page.scope?.items.filter(w=>w.word.startsWith(letter.lower)).map(w=>w.word)||[]
  page.setData({letter,names})
}
register('letters',{
  data:{letters,letter:letters[0],names:[]},
  load(){if(this.scope)select(this,letters[this.data.item.word.charCodeAt(0)-97])},
  letterName(e){
    const letter=letters[e.currentTarget.dataset.index]||this.data.letter
    select(this,letter)
    sound.play(this,[sound.clip('abc-'+letter.lower)])
  },
  shortVowel(){
    const {letter,names}=this.data
    if(this.scope&&names.length)return open(this,'blend',{i:this.scope.byWord.get(names[0]).index})
    if(!this.scope&&letter.v>=0)return open(this,'lesson',{v:letter.v})
    const next=letters[(letter.id+1)%26]
    select(this,next)
    sound.play(this,[sound.clip('abc-'+next.lower)])
  }
})
