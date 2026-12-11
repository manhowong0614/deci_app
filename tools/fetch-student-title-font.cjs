const fs=require('node:fs'),path=require('node:path')
async function main(){
fs.mkdirSync('.tmp',{recursive:true})
for(const [dest,url] of [
 ['.tmp/rounded.css','https://fontsapi.zeoseven.com/989/main/result.css'],
 ['.tmp/RHR-OFL.txt','https://raw.githubusercontent.com/CyanoHao/Resource-Han-Rounded/master/OFL-License.txt']
])if(!fs.existsSync(dest)){const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(r.status+' '+url);fs.writeFileSync(dest,Buffer.from(await r.arrayBuffer()))}
const config=require('../app/app.json'),excluded=new Set(['pages/play/play','pages/training/training','pages/session/session'])
let text='得词橡果探险社探险补给站我的学习工具我的探险护照我的词语标本馆每天进步一点点今天去哪儿冒险查单词复习计划我的错词每日挑战每日惊喜学习词库伙伴奖励我的设置选择学习教材外观与动效学习记录从第一个单词开始给喜欢的单词留个位置这个词换个方式找找看你的第一张发现卡正在路上暂时没有自由挑战错词当前列表没有找到这个词'
for(const route of config.pages.filter(r=>!excluded.has(r))){
 for(const ext of ['wxml','js']){
  const s=fs.readFileSync('app/'+route+'.'+ext,'utf8')
  for(const m of s.matchAll(/(?:headline|title|name):\s*'([^']+)'/g))text+=m[1]
  for(const m of s.matchAll(/class="[^"]*(?:title|section|headline|heading|journal-section)[^"]*"[^>]*>([^<]+)/g))text+=m[1]
 }
}
const chars=[...new Set([...text].filter(c=>/[\u3400-\u9fff]/.test(c)))].sort()
fs.writeFileSync('.tmp/rounded-characters.json',JSON.stringify(chars))
const needed=chars.map(c=>c.codePointAt(0)),css=fs.readFileSync('.tmp/rounded.css','utf8'),files=new Set()
for(const face of css.matchAll(/@font-face\{([^}]+)\}/g)){
 const ranges=[...face[1].matchAll(/U\+([A-F0-9]+)(?:-([A-F0-9]+))?/gi)].map(m=>[parseInt(m[1],16),parseInt(m[2]||m[1],16)])
 if(needed.some(cp=>ranges.some(([a,b])=>cp>=a&&cp<=b)))files.add(face[1].match(/url\("\.\/([^"()]+)"\)/)[1])
}
fs.mkdirSync('.tmp/rounded-chunks',{recursive:true})
const queue=[...files];let done=0
async function run(){while(queue.length){const file=queue.shift(),dest=path.join('.tmp/rounded-chunks',file);if(!fs.existsSync(dest)){const r=await fetch('https://fontsapi.zeoseven.com/989/main/'+file,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(r.status+' '+file);fs.writeFileSync(dest,Buffer.from(await r.arrayBuffer()))}done++}}
await Promise.all(Array.from({length:4},run))
console.log(JSON.stringify({characters:chars.length,chunks:done}))
}
main().catch(e=>{console.error(e);process.exitCode=1})
