const api=require('./api')

const LIFETIME=60000
const catalog=new Map()

// Coalesce read-only lesson directory requests between the lobby and the game.
// Round creation, resume and actions always go to the service.
function lessons(){
  const base=api.base()
  const prior=catalog.get(base)
  if(prior&&(prior.pending||prior.expires>Date.now()))return prior.promise
  const entry={pending:true,expires:0}
  entry.promise=Promise.resolve().then(()=>api.coursePreview('GET','/lessons')).then(result=>{
    if(!Array.isArray(result?.lessons))throw new Error('教材目录暂时无法打开，请重试')
    entry.expires=Date.now()+LIFETIME
    return result
  }).catch(error=>{if(catalog.get(base)===entry)catalog.delete(base);throw error}).finally(()=>{entry.pending=false})
  catalog.set(base,entry)
  return entry.promise
}

module.exports={lessons,warm:()=>lessons().catch(()=>null)}
