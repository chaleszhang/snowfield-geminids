'use strict';
const $=id=>document.getElementById(id)
const stage=$('stage'), renderer=makeRenderer($('sky')), display=$('chrome')
const icons={
 share:'<path d="M12 15V3m-5 5 5-5 5 5M5 11H3v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-9h-2"/>',
 expand:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 collapse:'<path d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5"/>',
 x:'<path d="m5 5 14 14M19 5 5 19"/>',
 hand:'<path d="M7.5 13V5a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 0 1 3.2 0v7-5a1.6 1.6 0 0 1 3.2 0v6-3a1.6 1.6 0 0 1 3.2 0v7q0 7-7 7H12q-3 0-5-3l-4-6a1.6 1.6 0 0 1 2.4-2z"/>',
 mountain:'<path d="M2 19 10 5l4 7 3-5 5 12ZM7 11l3 1 2-2m2 2 2 4"/>',
 galaxy:'<g transform="rotate(-36 12 12)"><ellipse cx="12" cy="12" rx="11" ry="5"/><ellipse cx="12" cy="12" rx="6.5" ry="2.1"/></g><path d="M4 4v2M3 5h2m14 13v3m-1.5-1.5h3"/>',
 zenith:'<path d="M2 19h20M3 16a9 9 0 0 1 18 0M12 3v12M8 7l4-4 4 4"/>',
 radiant:'<circle cx="12" cy="12" r="2"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6M4 4l4 4m8 8 4 4M4 20l4-4m8-8 4-4"/>',
 minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14M12 5v14"/>',
 reset:'<path d="M4 10a8 8 0 1 1 1.5 7.3M4 4v6h6"/>',
 play:'<path d="M8.4 4.7 19 11.3q1.2.7 0 1.4L8.4 19.3Q7 20 7 18.5v-13q0-1.5 1.4-.8Z" fill="currentColor" stroke="none"/>',
 pause:'<path d="M8.5 5v14m7-14v14" stroke-width="3.5"/>'
}
function icon(el,key){el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">'+icons[key]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon))
const rad=Math.PI/180, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), wrap=x=>((x%360)+540)%360-180
const small=()=>stage.clientWidth/stage.clientHeight<.85
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const buttons=Array.from(document.querySelectorAll('[data-view]'))
const maxFov=()=>Math.min(105,2*Math.atan(2.35*stage.clientHeight/stage.clientWidth)/rad)
function destination(index){
 const port=small()
 const [yaw,pitch,fov]=[
  port?[-4,28,99]:[-17,22,82],
  [-111,port?50:46,port?90:70],
  [147.16,62.75,port?92:77],
  [-6,90,port?103:97]
 ][index]
 const angle=Math.min(maxFov(),fov)
 return {yaw,pitch:index===0?Math.atan(Math.tan(angle*rad/2)*(port?.45:.46))/rad:pitch,fov:angle}
}
let cam=destination(0),preset=0,auto=false,anim=null,frame=0,last=0,ready=false,clean=false,toastTimer,tapTime=0,tapPlace
const pointers=new Map()
const params=location.hash.slice(1).split(',').map(Number)
if(params.length===3&&params.every(Number.isFinite)){
 cam={yaw:wrap(params[0]),pitch:params[1],fov:params[2]};preset=-1
}
function limits(){
 cam.fov=clamp(cam.fov,14,maxFov())
 cam.pitch=clamp(cam.pitch,cam.fov/2-23.7,90)
 cam.yaw=wrap(cam.yaw)
}
function selected(index){
 preset=index
 buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)))
}
selected(preset)
function paint(){
 frame=0
 const now=performance.now()
 if(anim){
  const t=clamp((now-anim.at)/anim.duration,0,1), f=t*t*(3-2*t)
  for(const k of ['yaw','pitch','fov'])cam[k]=anim.from[k]+f*(anim.to[k]-anim.from[k])
  if(t>=1)anim=null
 }else if(auto)cam.yaw+=.004*Math.min(48,Math.max(0,now-last))
 last=now
 limits()
 $('less').disabled=cam.fov>=maxFov()-.01
 $('more').disabled=cam.fov<=14.01
 renderer.draw(cam,!!anim||auto||pointers.size>0)
 if(auto||anim)request()
}
function request(){if(!frame)frame=requestAnimationFrame(paint)}
function say(text){
 const el=$('toast');el.textContent=text;el.hidden=false
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,2400)
}
function buttonLabel(btn,text){btn.title=text;btn.setAttribute('aria-label',text)}
function hideHint(){$('hint').hidden=true}
function spinning(flag){
 if(flag===auto)return
 auto=flag
 const label=flag?'暂停环视':'自动环视'
 $('auto').setAttribute('aria-pressed',String(flag))
 buttonLabel($('auto'),label)
 $('auto').querySelector('span').textContent=label
 icon($('auto').querySelector('i'),flag?'pause':'play')
 last=performance.now()
 request()
}
function stop(){anim=null;spinning(false);hideHint();selected(-1)}
function aim(index){
 stop();selected(index)
 const to=destination(index)
 const delta=wrap(to.yaw-cam.yaw)
 to.yaw=cam.yaw+delta
 if(!reduced)anim={from:{...cam},to,at:performance.now(),duration:450+Math.abs(delta)*2.8}
 else cam=to
 request()
}
buttons.forEach((b,i)=>b.onclick=()=>aim(i))
$('reset').onclick=()=>aim(0)
$('auto').onclick=()=>{hideHint();anim=null;selected(-1);spinning(!auto)}
function toggleUI(hidden){
 clean=hidden
 display.inert=hidden
 document.body.classList.toggle('clean',hidden)
 if(hidden)stage.focus({preventScroll:true})
}
function zoom(scale,x=stage.clientWidth/2,y=stage.clientHeight/2){
 stop()
 const tan=Math.tan(cam.fov*rad/2),fov=clamp(2*Math.atan(tan/scale)/rad,14,maxFov())
 const tan2=Math.tan(fov*rad/2)
 const r=(2*x-stage.clientWidth)/stage.clientHeight,t=1-2*y/stage.clientHeight
 cam.pitch+=(Math.atan(t*tan)-Math.atan(t*tan2))/rad
 cam.yaw+=(Math.atan(r*tan)-Math.atan(r*tan2))/rad/Math.max(.54,Math.cos(cam.pitch*rad))
 cam.fov=fov;limits();request()
}
$('less').onclick=()=>zoom(1/1.3)
$('more').onclick=()=>zoom(1.3)
stage.addEventListener('wheel',e=>{
 e.preventDefault();zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?18:1),-180,180)*.0018),e.clientX,e.clientY)
},{passive:false})
let gesture,downAt=0,moved=false
function finger(){
 const [a,b]=pointers.values()
 return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(6,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,dist:0}
}
function startGesture(){gesture={...finger(),cam:{...cam}}}
stage.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.target.closest('button'))return
 stage.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(pointers.size===1){downAt=performance.now();moved=false}
 else{moved=true;stop()}
 startGesture();hideHint()
})
stage.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 const p=finger(),dx=p.x-gesture.x,dy=p.y-gesture.y
 if(!moved&&Math.hypot(dx,dy)<3)return
 if(!moved){stop();moved=true;tapPlace=null}
 const c=gesture.cam
 const sensitivity=2*Math.tan(c.fov*rad/2)/stage.clientHeight/rad
 cam.yaw=c.yaw-dx*sensitivity/Math.max(.6,Math.cos(c.pitch*rad))
 cam.pitch=c.pitch+dy*sensitivity
 if(p.dist&&gesture.dist)cam.fov=2*Math.atan(Math.tan(c.fov*rad/2)*gesture.dist/p.dist)/rad
 limits()
 if(cam.pitch>=90||cam.pitch<=cam.fov/2-23.7)startGesture()
 request()
})
function release(e){
 if(!pointers.delete(e.pointerId))return
 if(pointers.size){startGesture();return}
 const now=performance.now()
 if(!moved&&e.type==='pointerup'&&now-downAt<360){
  const x=e.clientX,y=e.clientY
  toggleUI(!clean)
  if(tapPlace&&now-tapTime<310&&Math.hypot(x-tapPlace.x,y-tapPlace.y)<35){
   zoom(cam.fov<27?.45:1.7,x,y);tapPlace=null
  }else{tapTime=now;tapPlace={x,y}}
 }
 request()
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release)
window.addEventListener('blur',()=>{pointers.clear();request()})
window.addEventListener('keydown',e=>{
 if($('sharing').open||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.key==='Escape'){toggleUI(false);spinning(false);return}
 if(e.key===' '&&e.target.tagName==='BUTTON')return
 if(e.key===' '){e.preventDefault();toggleUI(!clean);return}
 if(e.key==='+'||e.key==='=')zoom(1.25)
 else if(e.key==='-')zoom(.8)
 else if(e.key==='Home'||e.key==='0')aim(0)
 else if(e.key.startsWith('Arrow')){
  stop();const s=cam.fov*.08
  if(e.key==='ArrowLeft')cam.yaw-=s
  if(e.key==='ArrowRight')cam.yaw+=s
  if(e.key==='ArrowUp')cam.pitch+=s
  if(e.key==='ArrowDown')cam.pitch-=s
  limits();request()
 }else return
 e.preventDefault()
})
window.addEventListener('resize',()=>{
 if(preset>=0){anim=null;cam=destination(preset)}
 request()
})
const full=()=>document.fullscreenElement||document.webkitFullscreenElement
function fullscreenChange(){
 icon($('full').querySelector('i'),full()?'collapse':'expand')
 buttonLabel($('full'),full()?'退出全屏':'全屏')
 if(!full())toggleUI(false)
 request()
}
for(const ev of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(ev,fullscreenChange)
$('full').onclick=async()=>{
 hideHint()
 try{
  if(full())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
  else{
   const root=document.documentElement,enter=root.requestFullscreen||root.webkitRequestFullscreen
   if(!enter)throw Error()
   await enter.call(root)
  }
 }catch(e){toggleUI(true);say('轻点画面恢复工具栏')}
}
$('share').onclick=async()=>{
 anim=null;spinning(false);hideHint()
 const url=(location.protocol==='file:'?'https://chaleszhang.github.io/snowfield-geminids/':location.href.split('#')[0])+'#'+[cam.yaw,cam.pitch,cam.fov].map(v=>v.toFixed(2)).join(',')
 if(navigator.share&&matchMedia('(pointer:coarse)').matches){
  try{await navigator.share({title:document.title,url});return}
  catch(e){if(e.name==='AbortError')return}
 }
 $('link').value=url
 $('sharing').showModal()
}
$('close').onclick=()=>$('sharing').close()
$('link').onclick=e=>e.target.select()
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('link').value)}
 catch(e){
  $('link').select()
  if(!document.execCommand('copy')){$('copy').textContent='已选中链接，请手动复制';return}
 }
 $('sharing').close();say('已复制当前视角链接')
}
function load(src){
 return new Promise((resolve,reject)=>{
  const img=new Image();img.decoding='async';img.onload=()=>resolve(img);img.onerror=reject;img.src=src
 })
}
async function init(){
 const low=window.embeddedSky || 'sky.jpg'
 const high=window.embeddedDetail || (renderer.max>=5120&&!matchMedia('(pointer:coarse)').matches?'sky-5k.jpg':'sky-4k.jpg')
 const wait=$('wait')
 wait.textContent='正在展开星空…'
 for(const src of [low,high]){
  try{
   const img=await load(src)
   renderer.upload(img)
   limits();renderer.draw(cam)
   if(!ready){
    document.body.classList.add('ready');wait.hidden=true;ready=true
    if(matchMedia('(pointer:coarse)').matches)$('hint').querySelector('span').textContent='单指环视 · 双指缩放'
    if(preset===0){$('hint').hidden=false;setTimeout(hideHint,4700)}
   }
   if(navigator.connection?.saveData||renderer.max<4096)break
  }catch(e){console.warn('全景图载入失败',e.name)}
 }
 if(!ready){
  wait.textContent='全景载入失败'
  const retry=document.createElement('button')
  retry.textContent='重新加载';retry.onclick=()=>location.reload()
  wait.append(retry)
 }
}
init()
