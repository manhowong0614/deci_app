function cancelCheck(page){
  clearTimeout(page.answerTimer)
  page.answerTimer=null
}

function queueCheck(page,check){
  cancelCheck(page)
  page.answerTimer=setTimeout(()=>{
    page.answerTimer=null
    check()
  },260)
}

function isCompleteText(value,length){
  const text=value.normalize('NFKC').trim()
  if(length)return text.length===length&&!/\s/.test(text)
  return /[A-Za-z]/.test(text)&&/[.!?。]["'”’)]*$/.test(text)
    &&!/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|e\.g|i\.e)|\b[A-Z])\.["'”’)]*$/i.test(text)
}

module.exports={cancelCheck,queueCheck,isCompleteText}
