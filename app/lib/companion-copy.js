// Rename only authored UI copy. Never use this for stored answers, nicknames or IDs.
const text=value=>typeof value==='string'?value.replace(/栗\u6817/g,'小得'):value
function labels(value){
 if(Array.isArray(value))return value.map(v=>labels(v))
 if(!value||typeof value!=='object')return value
 const copy={...value}
 for(const [key,child] of Object.entries(copy))if(child&&typeof child==='object'&&!['draft','answer','answers','selection','request','request_body'].includes(key))copy[key]=labels(child)
 for(const key of ['name','title','label','intro','detail','message','artifact','explanation','prompt','clue','greeting','instruction','speaker','context','caption'])if(typeof copy[key]==='string')copy[key]=text(copy[key])
 for(const key of ['steps','stages'])if(Array.isArray(copy[key]))copy[key]=copy[key].map(text)
 return copy
}
module.exports={text,labels}
