// Practice audio and pronunciation take priority over game music.
let owner=null
let listener
function acquire(next){
  if(owner&&owner!==next){const previous=owner;owner=next;previous.stopAudio()}
  owner=next
  listener?.(true)
}
function release(previous){
  if(owner===previous){owner=null;listener?.(false)}
}
module.exports={acquire,release,busy:()=>!!owner,setListener:fn=>{listener=fn}}

