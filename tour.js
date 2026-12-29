'use strict';
const $=s=>document.getElementById(s), body=document.body, view=$('view'), movie=$('movie'), rail=$('rail');
const icons={
sphere:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M2 12c0 5 20 5 20 0M2 12c0-5 20-5 20 0M12 2c-6 1-6 19 0 20 6-1 6-19 0-20',
movie:'M3 5h18v14H3zM3 9h18M7 5l3 4m3-4 3 4M10 12v4l4-2z',
flag75:'M4 21V3h15l-3 5 3 5H4M9 3v10M14 3v10M4 8h12',
foot:'M12 5a1.7 1.7 0 1 0 .1-3.4A1.7 1.7 0 0 0 12 5M5 13l2-4 5-2 3 4 4 1M12 7l-2 7-5 7M10 14l5 2 2 6',
share:'M12 15V2m-4 4 4-4 4 4M7 9H4v12h16V9h-3',help:'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M9 9c.1-4 6-4 6 0 0 2.4-3 2-3 5m0 3v.1',
full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',hide:'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12m7 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',
play:'M7 4l13 8-13 8z',pause:'M8 5v14m8 0V5',sound:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12',
mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6',close:'M5 5l14 14M19 5 5 19'};
const icon=k=>'<svg viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='pause'?3:1.7)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.i)));
let noteTimer;
function note(msg,time=2500){$('note').textContent=msg;$('note').style.opacity=1;clearTimeout(noteTimer);noteTimer=setTimeout(()=>$('note').style.opacity=0,time)}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), n2=v=>String(v).padStart(2,'0'),pi=Math.PI,rad=pi/180;
let stops,here,film=false,auto=false,yaw=0,pitch=0,fov=55,gl,program,tex,pins=[],ready=false,dirty=true,version=0,elapsed=0,last=0,waitFlag=0;
function busy(s){clearTimeout(waitFlag);$('loading').hidden=true;if(s) waitFlag=setTimeout(()=>{$('loading').textContent=s;$('loading').hidden=false},220)}
function initGL(){
 gl=view.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false,depth:false});
 if(!gl)return false;
 program=gl.createProgram();
 const compile=(type,src)=>{let sh=gl.createShader(type);gl.shaderSource(sh,'#version 300 es\n'+src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh)};
 compile(gl.VERTEX_SHADER,`out vec2 p;void main(){p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0.,1.);}`);
 compile(gl.FRAGMENT_SHADER,`precision highp float;in vec2 p;out vec4 color;
 uniform vec3 look,rightDir,upDir;uniform sampler2D panorama;
 void main(){vec3 d=normalize(look+rightDir*p.x+upDir*p.y);
 vec2 uv=vec2(0.5+atan(d.x,d.y)*0.15915494309,0.5-asin(clamp(d.z,-1.,1.))*0.31830988618);
 color=texture(panorama,uv);}`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('全景着色器未就绪');
 gl.useProgram(program);
 tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return true;
}
const getImg=(dir,id,ext)=>dir+'/'+n2(id)+'.'+ext,poster=id=>getImg('preview',id,'jpg'),pano=id=>getImg('pano',id,'webp'),clip=id=>getImg('film',id,'mp4');
async function loadView(s){
 const v=++version;
 ready=false;view.classList.remove('ready');$('pins').replaceChildren();pins=[];
 $('back').style.backgroundImage='url('+poster(s.id)+')';busy('正在载入全景');
 try{
 if(!gl)throw Error('WebGL 2');
 const im=new Image();im.src=pano(s.id);await im.decode();if(version!==v)return;
 const limit=Math.min(6144,gl.getParameter(gl.MAX_TEXTURE_SIZE),navigator.deviceMemory<=2?3072:6144);
 const img=im.width>limit?await createImageBitmap(im,{resizeWidth:limit,resizeHeight:limit/2,resizeQuality:'high'}):im;
 if(v!==version){img.close?.();return}
 gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);img.close?.();
 if(gl.getError()!==gl.NO_ERROR)throw Error('纹理尺寸');
 ready=true;dirty=true;busy();buildPins();draw();view.classList.add('ready');
 }catch(e){if(v!==version)return;busy();stopAuto();show(s.id,true);note(gl?'全景加载失败，已切到影片。点高清全景重试。':'浏览器未开启 WebGL 2，已切到影片。',5500)}
}
function buildPins(){
 pins=here.links.map(id=>{
 let s=stops[id-1],b=document.createElement('button');b.className='pin';b.innerHTML='<span>'+s.name+'</span>';b.onclick=()=>go(id);$('pins').append(b);
 return {b,d:s.pos.map((x,i)=>x-here.pos[i]),w:b.offsetWidth/2}})
}
const dot=(d,w)=>d[0]*w[0]+d[1]*w[1]+d[2]*w[2];
function draw(){
 if(!ready||film||!gl)return;
 const W=innerWidth,H=innerHeight,r=Math.min(window.devicePixelRatio||1,2,Math.sqrt(8400000/(W*H)));
 if(view.width!==Math.round(W*r)||view.height!==Math.round(H*r)){view.width=Math.round(W*r);view.height=Math.round(H*r)}
 gl.viewport(0,0,view.width,view.height);
 const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch),t=Math.tan(fov*rad/2);
 const F=[a*c,b*c,d],R=[b,-a,0],U=[-a*d,-b*d,c];
 for(let [k,D,scale] of [['look',F,1],['rightDir',R,t*W/H],['upDir',U,t]])gl.uniform3fv(gl.getUniformLocation(program,k),D.map(x=>x*scale));
 gl.drawArrays(gl.TRIANGLES,0,3);
 const used=[],top=document.querySelector('nav').getBoundingClientRect().bottom+34,bottom=document.querySelector('footer').getBoundingClientRect().top-32;
 for(const {b,d,w} of pins){let z=dot(d,F),x=W/2+H*dot(d,R)/(2*t*z)+w-12,y=H/2-H*dot(d,U)/(2*t*z);
 let on=z>0&&x>w+12&&x<W-w-12&&y>top&&y<bottom&&!used.some(o=>Math.abs(o.x-x)<w+o.w+8&&Math.abs(o.y-y)<52);
 b.style.display=on?'flex':'none';if(on){b.style.left=x+'px';b.style.top=y+'px';used.push({x,y,w})}}
 dirty=false
}
function tick(now){
 let dt=Math.max(0,Math.min(.11,(now-last)/1000));last=now;
 if(!film&&ready&&auto&&!document.hidden&&!document.querySelector('dialog[open]')){
  elapsed+=dt;yaw-=dt*.048;dirty=true;if(elapsed>9)show(here.id%stops.length+1,false);
 }
 if(dirty&&ready&&!film)draw();
 requestAnimationFrame(tick)
}
const defFov=s=>innerWidth<innerHeight?72:s.pos[2]>65?43:54;
function syncRail(s){
 let active=rail.children[s.id-1];$('zone').textContent=s.group;$('num').textContent=n2(s.id)+' / '+stops.length;
 $('name').textContent=s.name;$('free').href='./lite/index.html?v=85#s'+s.id;
 document.title=s.name+' · 风过相山 · 中山大学深圳校区';
 document.querySelectorAll('.on').forEach(t=>t.classList.remove('on'));document.querySelectorAll('[data-stop="'+s.id+'"]').forEach(t=>t.classList.add('on'));
 rail.scrollTo({left:active.offsetLeft-rail.offsetLeft-rail.clientWidth/2+active.offsetWidth/2,behavior:ready||film?'smooth':'instant'});
 $('where').textContent='当前位置　'+s.name;
}
function show(id,isFilm=false,angles=null,offset=0){
 here=stops[id-1]||stops[22];film=isFilm;elapsed=0;version++;busy();
 body.classList.toggle('film',film);$('playfilm').classList.toggle('selected',film);$('pano').classList.toggle('selected',!film);
 for(let btn of [$('playfilm'),$('pano')])btn.setAttribute('aria-pressed',btn.classList.contains('selected'));
 syncRail(here);
 if(film){ready=false;play(here.id,offset)}
 else{
  movie.pause();yaw=angles?.[0]??here.yaw;pitch=clamp(angles?.[1]??here.pitch,-1.53,1.53);fov=clamp(angles?.[2]??defFov(here),23,96);
  loadView(here);
 }
 save();playIcon()
}
function save(){
 if(!here)return;
 let hash=film?'#f'+here.id:'#s'+here.id+','+[yaw.toFixed(5),pitch.toFixed(5),fov.toFixed(2)].join(',');
 if(location.hash!==hash)history.replaceState(null,'',hash)
}
function openHash(){
 const parts=location.hash.slice(2).split(','),id=Number(parts.shift()),values=parts.map(Number);
 show(Number.isInteger(id)&&id>0&&id<=stops.length?id:23,location.hash.startsWith('#f'),values.length===3&&values.every(Number.isFinite)&&Math.abs(values[0])<1e4?values:null)
}
function go(id){stopAuto();show((id-1+stops.length)%stops.length+1,film)}
function stopAuto(){if(auto){auto=false;save();playIcon()}}
function playIcon(){let on=film?!movie.paused:auto;
 $('auto').innerHTML=icon(on?'pause':'play');$('auto').title=on?'暂停':film?'播放影片':'自动漫游';$('auto').setAttribute('aria-label',$('auto').title)}
function toggle(){if(film){if(movie.paused)movie.play().catch(()=>note('请在浏览器中允许播放视频'));else movie.pause()}else{auto=!auto;elapsed=0;save();playIcon()}}
function time(s){return Math.floor(s/60)+':'+n2(Math.floor(s%60))}
let cached;
function play(id,offset){
 busy('正在载入影片');movie.src=clip(id);movie.poster=poster(id);if(offset>0)movie.currentTime=offset;
 movie.play().catch(e=>{if(e.name==='NotAllowedError'){busy();playIcon();note('点播放键观看影片')}});
 if(id<stops.length){cached=document.createElement('video');cached.preload='auto';cached.src=clip(id+1)}
}
movie.onplaying=()=>{busy();playIcon()};movie.onwaiting=()=>{if(film)busy('影片缓冲中')};
movie.onpause=()=>{busy();playIcon()};movie.onclick=toggle;
movie.onerror=()=>{if(film){busy();note('影片载入失败，请切换地点或重新播放',4400)}};
movie.onended=()=>{if(film){if(here.id<stops.length)show(here.id+1,true);else show(here.id,false)}};
let seeking=false;
movie.ontimeupdate=()=>{if(!film||seeking)return;let s=here.start+Math.min(here.duration,movie.currentTime);$('current').textContent=time(s);$('seek').value=s};
$('seek').oninput=()=>{seeking=true;$('current').textContent=time(+$('seek').value)};
$('seek').onchange=()=>{seeking=false;let s=+$('seek').value,h=stops.filter(v=>v.start<=s).pop();show(h.id,true,null,Math.min(h.duration-.08,s-h.start))};
$('sound').onclick=()=>{movie.muted=!movie.muted;$('sound').innerHTML=icon(movie.muted?'mute':'sound')};
const pointers=new Map();
let dist=0;
const gap=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
view.onpointerdown=e=>{stopAuto();view.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2)dist=gap()};
view.onpointermove=e=>{
 const old=pointers.get(e.pointerId);if(!old)return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===1){
 let scale=2*Math.tan(fov*rad/2)/innerHeight;
 yaw+=(e.clientX-old.x)*scale;pitch=clamp(pitch+(e.clientY-old.y)*scale,-1.53,1.53)
 }else{const g=gap();if(dist>0&&g>0)fov=clamp(fov*dist/g,23,96);dist=g}
 dirty=true
};
view.onlostpointercapture=view.onpointerup=view.onpointercancel=e=>{pointers.delete(e.pointerId);save()};
view.onwheel=e=>{e.preventDefault();stopAuto();fov=clamp(fov+e.deltaY*.034,23,96);dirty=true;save()};
view.ondblclick=()=>{yaw=here.yaw;pitch=here.pitch;fov=defFov(here);dirty=true;save()};
rail.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();rail.scrollLeft+=e.deltaY}};
$('next').onclick=()=>go(here.id+1);$('prev').onclick=()=>go(here.id-1);$('auto').onclick=toggle;
$('playfilm').onclick=()=>{stopAuto();film?toggle():show(here.id,true)};
$('pano').onclick=()=>{stopAuto();show(here.id,false)};
$('hide').onclick=()=>{body.classList.toggle('clean');dirty=true};
$('fold').onclick=()=>{body.classList.toggle('fold');dirty=true;if(!body.classList.contains('fold'))syncRail(here)};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{body.classList.toggle('clean');dirty=true;note('此浏览器不支持全屏，已切换界面显示')}};
function popup(el){stopAuto();if(film)movie.pause();el.showModal()}
$('event75').onclick=()=>popup($('games80'));
$('help').onclick=()=>popup($('guide'));
$('map').onclick=()=>{
 $('search').value='';directory('');popup($('atlas'));
 const b=$('list').querySelector('.on');if(b)b.scrollIntoView({block:'center'});
};
document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close').onclick=()=>d.close();d.onclick=e=>{if(e.target===d&&!d.getBoundingClientRect().toJSON)return;if(e.target===d){const r=d.getBoundingClientRect();if(e.x<r.left||e.x>r.right||e.y<r.top||e.y>r.bottom)d.close()}}});
async function share(){
 stopAuto();save();let url=location.href;$('url').value=url;
 try{await navigator.clipboard.writeText(url);$('link').close();note(film?'已复制这一幕的链接':'已复制当前视角的链接')}
 catch{if(!$('link').open)popup($('link'));$('url').select();note('长按或按 Ctrl+C 复制链接')}
}
$('share').onclick=share;$('copy').onclick=share;
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||!here||['INPUT','TEXTAREA'].includes(e.target.tagName))return;
 if(e.key.toLowerCase()==='h')$('hide').click();
 if(e.key==='Escape'){body.classList.remove('clean');dirty=true}
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(here.id+(e.key==='ArrowRight'?1:-1))}
});
function choose(id){$('atlas').close();go(id)}
function tabFor(s){let b=document.createElement('button');b.dataset.stop=s.id;b.title=s.name;
 b.innerHTML='<img loading="lazy" src="'+poster(s.id)+'" alt=""><span>'+s.name+'</span>';return b}
function directory(term){
 const el=$('list');el.replaceChildren();
 for(let zone of new Set(stops.map(s=>s.group))){
 const rows=stops.filter(s=>s.group===zone&&(s.group+' '+s.name+' '+n2(s.id)+(s.id>=21&&s.id<=24?' 图书馆 孙中山':'')+([8,9,10,11,12,13,35,36,37,38,39,40,41,42].includes(s.id)?' 宿舍 住宿区':'')).includes(term));
 if(!rows.length)continue;
 const title=document.createElement('h3');title.textContent=zone;el.append(title);
 for(let s of rows){let b=tabFor(s);b.onclick=()=>choose(s.id);if(s===here)b.classList.add('on');el.append(b)}
 }
 if(!el.children.length)el.textContent='没有找到，试试片区名或机位号。'
}
$('search').oninput=e=>directory(e.target.value.trim());
function mapOf(buildings){
 const el=$('plan');
 el.innerHTML=buildings.map(p=>'<polygon points="'+p.map(([x,y])=>[x,-y].join(',')).join(' ')+'"/>').join('');
 const placed=[];
 for(const s of stops){
 let [x,y]=s.pos;y=-y;const orig=[x,y];
 for(let i=1;placed.some(([p,q])=>Math.hypot(x-p,y-q)<94)&&i<90;i++){x=orig[0]+45*Math.sqrt(i)*Math.cos(i*2.4);y=orig[1]+45*Math.sqrt(i)*Math.sin(i*2.4)}
 placed.push([x,y]);
 if(x!==orig[0])el.insertAdjacentHTML('beforeend','<line x1="'+orig[0]+'" y1="'+orig[1]+'" x2="'+x+'" y2="'+y+'" stroke="#d7e9bd" stroke-width="3" />');
 const c=document.createElementNS(el.namespaceURI,'circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',34);c.setAttribute('class','dot');c.dataset.stop=s.id;
 c.setAttribute('tabindex',0);c.setAttribute('role','button');c.setAttribute('aria-label',s.name);
 c.onfocus=c.onpointerenter=()=>$('where').textContent=s.name;c.onpointerleave=c.onblur=()=>$('where').textContent='当前位置　'+here.name;
 c.onclick=()=>choose(s.id);c.onkeydown=e=>{if(['Enter',' '].includes(e.key))c.click()};el.append(c)
 }
}
window.addEventListener('resize',()=>{dirty=true});
window.addEventListener('hashchange',()=>{if(stops){stopAuto();openHash()}});
view.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;note('正在恢复全景画面')});
view.addEventListener('webglcontextrestored',()=>{initGL();if(!film)loadView(here)});
async function init(){
 let data=await (await fetch('./stops.json')).json();stops=data.stops;
 for(let s of stops){let b=tabFor(s);b.className='tile';b.onclick=()=>go(s.id);rail.append(b)}
 const end=stops.at(-1);$('seek').max=end.start+end.duration;$('end').textContent=time(+$('seek').max);
 mapOf(data.b);try{initGL()}catch{gl=null}
 openHash();requestAnimationFrame(tick)
}
init().catch(e=>{console.error(e);busy();note('未能加载校园，请检查网络并刷新页面',10000)});
