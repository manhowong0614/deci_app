// Main package and the phonics subpackage share the same per-learner word IDs.
const api=require('./api')
module.exports=function progressKey(id,book){
  return 'deci.phonics.v1.'+api.base()+'.'+(id||'guest')+(book?'.'+book:'')
}
