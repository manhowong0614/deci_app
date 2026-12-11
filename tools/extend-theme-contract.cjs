// Extend the OpenAPI enum without rewriting unrelated schemas or line endings.
const fs=require('node:fs')
const file=process.argv[2]||'docs/openapi.json'
const original=fs.readFileSync(file,'utf8')
const schemas=['Preferences','PreferenceUpdate']
const read=input=>JSON.parse(input.replace(/^\uFEFF/,'')).components.schemas
const known=read(original)
let next=original
for(const schema of schemas){
  const values=known[schema].properties.theme.enum
  if(values.includes('moss'))continue
  if(values.join(',')!=='green,blue,orange,pink')throw new Error('Unexpected theme enum in '+schema)
  const start=next.indexOf('"'+schema+'": {')
  if(start<0)throw new Error('Schema definition missing: '+schema)
  const tail=next.slice(start)
  const match=tail.match(/("theme"\s*:\s*\{\s*"enum"\s*:\s*\[\s*"green",\s*"blue",\s*"orange",\s*)("pink")(\r?\n)(\s*\])/)
  if(!match)throw new Error('Theme property layout changed: '+schema)
  const indent=match[1].match(/[^\n]*$/)[0]
  next=next.slice(0,start)+tail.slice(0,match.index)+match[1]+match[2]+','+match[3]+indent+'"moss"'+match[3]+match[4]+tail.slice(match.index+match[0].length)
}
const expected=JSON.parse(JSON.stringify(known))
for(const schema of schemas)if(!expected[schema].properties.theme.enum.includes('moss'))expected[schema].properties.theme.enum.push('moss')
if(JSON.stringify(read(next))!==JSON.stringify(expected))throw new Error('Only the two theme enums may change')
if(original!==next)fs.writeFileSync(file,next)
console.log('Both theme enums include moss')
