const $ = id => document.getElementById(id);
const canvas = $('scene');
const deck = $('deck');
const seek = $('seek');
const params = new URLSearchParams(location.search);
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
const {camera,groups,duration} = sceneData;
const state = {
  time:clamp(Number(params.get('t'))||0, 0, duration),
  playing:!params.has('pause'), showTitle:!params.has('plain'),
  orbit:0, pitch:0, zoom:1
};

// Interpolate each camera axis without overshooting a close-up or a stop.
function cameraAt(t){
  let i=0;
  while (i<camera.length-2 && t>camera[i+1][0]) ++i;
  const a=camera[i], b=camera[i+1], dt=b[0]-a[0];
  const f=clamp((t-a[0])/dt,0,1);
  return [1,2,3].map(j=>{
    function slope(k) {
      if(!k || k===camera.length-1) return 0;
      const p=camera[k-1],q=camera[k],r=camera[k+1];
      const d=(q[j]-p[j])/(q[0]-p[0]), e=(r[j]-q[j])/(r[0]-q[0]);
      return d*e<=0?0:2*d*e/(d+e);
    }
    return a[j]+(b[j]-a[j])*f*f*(3-2*f)+dt*f*(1-f)*((1-f)*slope(i)-f*slope(i+1));
  });
}

function pipeline(gl, titleImage) {
  const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const type = hdr ? gl.RGBA16F : gl.RGBA8;
  const preamble = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';
  function compile(name) {
    const program=gl.createProgram();
    for (const [kind,file] of [[gl.VERTEX_SHADER,name==='particles'?'particles.vert':'screen.vert'],
                              [gl.FRAGMENT_SHADER,name+'.frag']]) {
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,preamble+shaders[file]);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
        throw new Error(file+' '+gl.getShaderInfoLog(shader));
      }
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const pass={program};
    for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
      const n=gl.getActiveUniform(program,i).name;
      pass[n]=gl.getUniformLocation(program,n);
    }
    return pass;
  }
  const particles=compile('particles'), nebula=compile('nebula'), blur=compile('blur'), finish=compile('finish');
  const use = pass=>gl.useProgram(pass.program);
  function texture() {
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return tex;
  }
  function target(w,h,format=type) {
    const tex=texture(), fbo=gl.createFramebuffer();
    gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw new Error('无法创建粒子缓冲区');
    return {w,h,tex,fbo};
  }
  function setTarget(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,t?t.fbo:null);
    gl.viewport(0,0,t?t.w:canvas.width,t?t.h:canvas.height);
  }
  function bind(i,tex) {
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,tex);
  }
  const screen=()=>gl.drawArrays(gl.TRIANGLES,0,3);
  const caption=texture();
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,titleImage);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.DITHER);
  gl.blendFunc(gl.ONE,gl.ONE);
  gl.clearColor(0,0,0,0);
  const sky=target(1536,768);
  use(nebula);
  setTarget(sky);
  screen();
  use(finish);
  ['field','b0','b1','b2','b3','b4','skyMap','lettering'].forEach((key,unit)=>gl.uniform1i(finish[key],unit));
  gl.uniform1f(finish.exposure,hdr?1.:1.08);
  use(blur);
  gl.uniform1i(blur.field,0);
  let chain=[];
  function resize(budget) {
    const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
    const scale=Math.min(2.5,window.devicePixelRatio||1,Math.sqrt(budget/(width*height)),4096/Math.max(width,height));
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    if (chain.length && canvas.width===w && canvas.height===h) return;
    canvas.width=w;
    canvas.height=h;
    for(const old of chain){ gl.deleteFramebuffer(old.fbo);gl.deleteTexture(old.tex); }
    chain=Array.from({length:6},(_,i)=>target(Math.max(1,Math.round(w/2**i)),Math.max(1,Math.round(h/2**i))));
  }
  function draw(density) {
    const {time,orbit,pitch,zoom}=state;
    setTarget(chain[0]);
    use(particles);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.uniform2f(particles.size,canvas.width,canvas.height);
    gl.uniform3fv(particles.camera,cameraAt(time));
    gl.uniform1f(particles.time,time);
    gl.uniform1f(particles.orbit,orbit);
    gl.uniform1f(particles.pitch,pitch);
    gl.uniform1f(particles.zoom,zoom);
    gl.uniform1f(particles.heading,heading);
    for(let i=0;i<groups.length;i++) {
      const [,count,start,end]=groups[i];
      if(time<start || (end && time>=end)) continue;
      const amount=count<8000?1:density;
      gl.uniform1i(particles.group,i);
      gl.uniform1f(particles.density,amount);
      gl.drawArrays(gl.POINTS,0,Math.round(count*amount));
    }
    gl.disable(gl.BLEND);
    use(blur);
    for(let i=1;i<chain.length;i++){
      const t=chain[i];
      setTarget(t);
      bind(0,chain[i-1].tex);
      gl.uniform2f(blur.delta,1/t.w,1/t.h);
      screen();
    }
    setTarget(null);
    use(finish);
    gl.uniform2f(finish.size,canvas.width,canvas.height);
    gl.uniform1f(finish.time,time);
    gl.uniform1f(finish.heading,heading);
    chain.forEach((t,i)=>bind(i,t.tex));
    bind(6,sky.tex);
    bind(7,caption);
    screen();
  }
  return {draw,resize};
}

let engine, raf=0, last=0, costs=[], dirty=true, resizing=true, dragging=false;
const levels = [[3456000,1],[2030000,.76],[1380000,.54],[860000,.36],[510000,.24]];
let level = matchMedia('(pointer: coarse)').matches ? 1 : 0;
let lastCostCheck=0, heading=+state.showTitle;
function invalidate() {
  dirty=true;
  if (engine && !raf && !document.hidden) raf=requestAnimationFrame(frame);
}
function frame(now){
  raf=0;
  if(!engine || document.hidden) return;
  const dt=last?Math.max(0,now-last):0;
  last=now;
  const goal=+state.showTitle;
  if(heading!==goal){
    heading+=clamp(goal-heading,-dt/430,dt/430);
    dirty=true;
  }
  if(state.playing) {
    // Background WebViews can throttle callbacks to 1 Hz, but the camera still
    // follows elapsed time. Fully hidden tabs reset their clock on return.
    state.time+=dt/1000;
    if(params.has('loop') && state.time>=duration) state.time%=duration;
    if(dt>0 && dt<450 && !resizing && !dragging) costs.push(dt);
    if((costs.length>=36 && now-lastCostCheck>1900) ||
        (costs.length===6 && costs.every(c=>c>75))) {
      const mean=costs.reduce((a,b)=>a+b,0)/costs.length;
      const next=clamp(level+(mean>74?2:mean>29?1:mean<16.95?-1:0),0,levels.length-1);
      if(next!==level){ level=next; resizing=true; }
      costs=[];lastCostCheck=now;
    }
  }
  if(resizing){engine.resize(levels[level][0]);resizing=false;}
  if(state.playing||dirty){
    engine.draw(levels[level][1]);
    const t=Math.min(state.time,duration);
    seek.value=String(t);
    seek.style.setProperty('--ratio',100*t/duration+'%');
    dirty=false;
  }
  if(state.playing || heading!==goal) raf=requestAnimationFrame(frame);
}
function resize(){resizing=true;invalidate();}
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{
  last=0;
  if(document.hidden){cancelAnimationFrame(raf);raf=0;} else invalidate();
});
function updateControls(){
  const playing=state.playing;
  $('toggle').title=(playing?'暂停':'播放')+' (空格)';
  $('toggle').setAttribute('aria-label',playing?'暂停':'播放');
  $('playIcon').setAttribute('d',playing?'M8 5v14M16 5v14':'M7 5l11 7-11 7Z');
  $('titleToggle').setAttribute('aria-pressed',String(state.showTitle));
  $('titleToggle').title=(state.showTitle?'隐藏':'显示')+'片尾题字 (T)';
}
let timer=0;
function hideDeck(){
  deck.classList.remove('visible');
  document.body.classList.add('quiet');
}
function showDeck(){
  document.body.classList.remove('quiet');
  deck.classList.add('visible');
  clearTimeout(timer);
  timer=setTimeout(hideDeck,2600);
}
function setPlay(value) {
  state.playing=value;
  last=0;
  updateControls();
  invalidate();
}
function resetView(){
  state.orbit=state.pitch=0;
  state.zoom=1;
  invalidate();
}
function restart(){
  state.time=0;
  resetView();
  setPlay(true);
  hideDeck();
}
function reveal(){
  state.time=15.35;
  resetView();
  last=0;
  hideDeck();
}
function changeTitle(){
  state.showTitle=!state.showTitle;
  if(!state.playing) heading=+state.showTitle;
  updateControls();
  invalidate();
}
async function fullscreen(){
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {showDeck();}
}
$('restart').onclick=restart;
$('toggle').onclick=()=>setPlay(!state.playing);
$('reveal').onclick=reveal;
$('titleToggle').onclick=changeTitle;
$('screen').hidden=!document.fullscreenEnabled;
$('screen').onclick=fullscreen;
document.addEventListener('fullscreenchange',()=>{
  $('screen').title=document.fullscreenElement?'退出全屏 (F)':'全屏 (F)';
  $('screen').setAttribute('aria-label',$('screen').title);
  resize();
});
seek.max=duration.toFixed(2);
seek.oninput=()=>{
  state.time=Number(seek.value);
  last=0;
  showDeck();
  invalidate();
};
deck.addEventListener('pointermove',showDeck);
deck.addEventListener('focusin',showDeck);
deck.addEventListener('pointerdown',showDeck);
deck.addEventListener('click',e=>{ if(e.detail) e.target.closest('button')?.blur(); });
window.addEventListener('keydown',event=>{
  if(!engine||event.ctrlKey||event.metaKey||event.altKey) return;
  if(event.target.closest('button') && event.target.matches(':focus-visible') && ['Space','Enter'].includes(event.code)) return;
  switch(event.code) {
    case 'Space':setPlay(!state.playing);break;
    case 'KeyR':restart();break;
    case 'KeyG':reveal();break;
    case 'KeyF':fullscreen();break;
    case 'KeyT':changeTitle();break;
    case 'Digit0':resetView();break;
    case 'ArrowLeft':case 'ArrowRight':
      state.time=clamp(Math.min(duration,state.time)+(event.code==='ArrowLeft'?-1:1),0,duration);
      last=0;showDeck();invalidate();break;
    case 'Escape':hideDeck();break;
    default:return;
  }
  event.preventDefault();
});
// Touch and mouse share orbit controls. A tap brings up only the transport.
const touches=new Map();
let dragDistance=0, pinch=0;
function separation(){
  const [a,b]=touches.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0) return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touches.size===1) dragDistance=0;
  if(touches.size===2) {dragDistance=10;pinch=separation();}
  dragging=true;
});
canvas.addEventListener('pointermove',e=>{
  const pt=touches.get(e.pointerId);
  if(!pt) {
    if(e.pointerType==='mouse' && e.clientY>innerHeight-100) showDeck();
    else document.body.classList.remove('quiet');
    return;
  }
  const dx=e.clientX-pt.x,dy=e.clientY-pt.y;
  pt.x=e.clientX; pt.y=e.clientY;
  dragDistance+=Math.hypot(dx,dy);
  if(dragDistance<4) return;
  hideDeck();
  document.body.classList.remove('quiet');
  if(touches.size===1) {
    state.orbit-=dx*5/Math.min(innerWidth,innerHeight);
    state.pitch=clamp(state.pitch+dy*1.3/innerHeight,-.24,.5);
  } else if(touches.size===2) {
    const span=separation();
    state.zoom=clamp(state.zoom*span/pinch,.63,2.35);
    pinch=span;
  }
  invalidate();
});
function release(e) {
  if(!touches.delete(e.pointerId)) return;
  dragging=touches.size!==0;
  if(!dragging && dragDistance<4 && e.type==='pointerup'){
    if(deck.classList.contains('visible')) hideDeck();else showDeck();
  }
}
canvas.addEventListener('pointerup',release);
canvas.addEventListener('pointercancel',release);
canvas.addEventListener('lostpointercapture',release);
canvas.addEventListener('dblclick',()=>{resetView();hideDeck();});
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  state.zoom=clamp(state.zoom*Math.exp(-e.deltaY*.0011),.63,2.35);
  invalidate();
},{passive:false});

function fallback(reason) {
  console.warn('视频模式',reason);
  cancelAnimationFrame(raf);raf=0;engine=null;
  canvas.hidden=true;
  deck.hidden=true;
  const video=$('backup');
  video.hidden=false;
  video.onerror=()=>{
    video.hidden=true;
    $('notice').hidden=false;
    $('notice').textContent='当前浏览器无法显示 WebGL 2 动画。请在支持硬件加速的浏览器中打开，或播放同目录下的《鎏金星河》视频。';
  };
  video.src=innerWidth<innerHeight?'鎏金星河-竖屏.mp4':'鎏金星河.mp4';
  video.play().catch(()=>{});
}
const lettering=new Image();
function start() {
  try {
    const gl=canvas.getContext('webgl2',{
      alpha:false,antialias:false,depth:false,stencil:false,
      powerPreference:'high-performance',preserveDrawingBuffer:false
    });
    if(!gl) throw new Error('WebGL 2 unavailable');
    engine=pipeline(gl,lettering);
    updateControls();
    resizing=true;last=0;
    invalidate();
  } catch(error) {fallback(error);}
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();cancelAnimationFrame(raf);raf=0;engine=null;
});
canvas.addEventListener('webglcontextrestored',start);
lettering.onload=start;
lettering.onerror=()=>fallback('字形加载失败');
lettering.src=titleURL;