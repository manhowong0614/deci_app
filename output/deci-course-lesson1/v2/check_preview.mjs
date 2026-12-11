// Opens the local review page in a disposable, headless browser profile.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const tmp=join(root,'..','..','..','.tmp','lesson-preview-check');
mkdirSync(tmp,{recursive:true});
const profile=mkdtempSync(join(tmp,'edge-'));
const executable=process.argv[2] ?? join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)','Microsoft','Edge','Application','msedge.exe');
const page=pathToFileURL(join(root,'lesson1-preview.html')).href;
const browser=spawn(executable,[
  '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--remote-debugging-port=0','--autoplay-policy=no-user-gesture-required','--mute-audio',
  '--window-size=850,920',`--user-data-dir=${profile}`,page
],{windowsHide:true,stdio:'ignore'});
let spawnError;
browser.on('error',error=>{ spawnError=error; });
let socket;

try {
  const portFile=join(profile,'DevToolsActivePort');
  let socketUrl;
  for(let attempt=0;attempt<75 && !socketUrl;attempt++){
    if(spawnError)throw spawnError;
    if(existsSync(portFile)){
      const [port]=readFileSync(portFile,'utf8').split(/\r?\n/);
      const devices=await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(3000)}).then(r=>r.json());
      socketUrl=devices.find(device=>device.type==='page' && device.url.startsWith('file:'))?.webSocketDebuggerUrl;
    }
    if(!socketUrl)await delay(140);
  }
  if(!socketUrl)throw new Error('No review page opened');
  socket=new WebSocket(socketUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;
  const pending=new Map();
  socket.onmessage=msg=>{const packet=JSON.parse(msg.data); const callback=pending.get(packet.id); if(callback){ pending.delete(packet.id); callback(packet); }};
  function send(method,params={}){
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{pending.delete(id);reject(new Error(`${method} timed out`));},8000);
      pending.set(id,packet=>{clearTimeout(timeout);packet.error?reject(new Error(packet.error.message)):resolve(packet.result);});
      socket.send(JSON.stringify({id,method,params}));
    });
  }
  const checked=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
    const fail=condition=>{if(!condition)throw new Error('Preview assertion failed');};
    for(let i=0;i<40&&document.readyState!=='complete';i++) await new Promise(r=>setTimeout(r,70));
    const covers=[...document.querySelectorAll('#covers img')];
    fail(covers.length===2);
    await Promise.all(covers.map(image=>image.decode()));
    fail(covers.every(image=>image.naturalWidth>200));
    const buttons=[...document.querySelectorAll('#tabs button')];
    const modes={recognize:['认词',6],listen:['听力',2],spell:['拼写',6],speak:['口语',2],phrase:['词组',1],sentence:['句子',3]};
    fail(buttons.length===6);
    for(const button of buttons){
      const [name,count]=modes[button.dataset.mode];
      button.click();
      fail(button.getAttribute('aria-pressed')==='true');
      fail(document.querySelector('#practice-title').textContent===name+' · '+count+' 个目标');
      if(button.dataset.mode==='sentence')fail(document.querySelectorAll('#practice article').length===3 && document.querySelector('#practice').textContent.includes('3 节车厢'));
    }
    buttons.find(button=>button.dataset.mode==='listen').click();
    const audio=document.querySelector('#practice audio');
    await audio.play();
    await new Promise(r=>setTimeout(r,250));
    fail(audio.currentTime>0.06 && audio.duration>0.15);
    audio.pause();
    return {entries:buttons.length,covers:covers.length,audioPlayed:true};
  })()`});
  if(checked.exceptionDetails)throw new Error(checked.exceptionDetails.exception?.description ?? 'Review page failed');
  console.log(checked.result.value);
  const snap=await send('Page.captureScreenshot',{format:'png'});
  writeFileSync(join(tmp,'lesson1-preview.png'),Buffer.from(snap.data,'base64'));
  await send('Browser.close').catch(()=>{});
} finally {
  socket?.close();
  if(browser.exitCode===null)browser.kill();
}
