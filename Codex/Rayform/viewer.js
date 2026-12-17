const $=s=>document.querySelector(s),screenEl=$('#screen')

const regions=[
 ['Skull',[[0,21]]],['Chest',[[28,42],[52,65],[71,115],[146,147]]],
 ['Spine',[[23,70]]],['Pelvis',[[45,47],[69,70],[178,179]]],
 ['Hand',[[119,145]]],['Foot',[[184,210]]]
]
const meshes=parts.map(([name,n,encoded])=>{
 const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0))
 return {name,v:new Int16Array(bytes.buffer,0,n*6),f:new Uint16Array(bytes.buffer,n*12),p:new Float32Array(n*5)}
})
function prepare([name,ranges]){
 const list=ranges.flatMap(([a,b])=>meshes.slice(a,b+1))
 let min=[Infinity,Infinity,Infinity],max=min.map(a=>-a)
 for(let {v} of list)for(let i=0;i<v.length;i+=6)for(let j=0;j<3;j++){
  min[j]=Math.min(min[j],v[i+j]);max[j]=Math.max(max[j],v[i+j])
 }
 const dims=max.map((x,i)=>x-min[i])
 return {name,list,center:min.map((x,i)=>(max[i]+x)/2),dims}
}
const models=regions.map(prepare)
let model=models[1],yaw=0,pitch=0,zoom=1,solid=false,spin=false,drag=null,request=0
let params=[100,100,60]
// Orthographic projection. Interpolate depth and normals at each covered pixel.
// Integrate signed surface crossings and approximate the denser outer shell.
function render(canvas,obj,az,el,z,opaque,thumb=false,pick=null){
 const {list,center,dims}=obj,w=canvas.width,h=canvas.height,N=w*h
 let density=new Float32Array(N),depth=new Float32Array(N),shade=new Float32Array(N),shell=new Float32Array(N)
 depth.fill(-1e8)
 const rad=Math.PI/180,A=Math.cos(az*rad),B=Math.sin(az*rad),C=Math.cos(el*rad),D=Math.sin(el*rad)
 const fit=Math.min(w*(thumb?.93:.85)/Math.max(dims[0],dims[2]),h*(thumb?.94:.70)/Math.max(dims[1],dims[2]))*z
 const flipped=obj.name==='Hand'?-1:1
 for(let part of list){
  const {v,p,f,name}=part,partId=list.indexOf(part)+1
  const weight=/disc|cartilage/.test(name)?.26:1
  for(let i=0,j=0;i<v.length;i+=6,j+=5){
   let x=(v[i]-center[0])*flipped,y=(v[i+1]-center[1])*flipped,t=v[i+2]-center[2],q=A*t-B*x
   p[j]=w/2+fit*(A*x+B*t)
   p[j+1]=h*(thumb?.5:.48)-fit*(C*y-D*q)
   p[j+2]=(D*y+C*q)/14000
   let nx=v[i+3]*flipped/32000,ny=v[i+4]*flipped/32000,nz=v[i+5]/32000,r=A*nz-B*nx
   p[j+3]=D*ny+C*r
   p[j+4]=-.38*(A*nx+B*nz)+.57*(C*ny-D*r)+.69*p[j+3]
  }
  for(let i=0;i<f.length;i+=3){
   const a=f[i]*5,b=f[i+1]*5,d=f[i+2]*5
   let x=p[a],y=p[a+1],u=p[b]-x,vv=p[b+1]-y,s=p[d]-x,t=p[d+1]-y,det=u*t-vv*s
   if(Math.abs(det)<1e-6)continue
   let x0=Math.max(0,Math.ceil(Math.min(x,p[b],p[d]))),x1=Math.min(w-1,Math.floor(Math.max(x,p[b],p[d])))
   let y0=Math.max(0,Math.ceil(Math.min(y,p[b+1],p[d+1]))),y1=Math.min(h-1,Math.floor(Math.max(y,p[b+1],p[d+1])))
   for(let Y=y0;Y<=y1;Y++)for(let X=x0;X<=x1;X++){
    let l=((X-x)*t-(Y-y)*s)/det,k=((Y-y)*u-(X-x)*vv)/det,m=1-l-k
    if(l<0||k<0||m<0)continue
    let idx=Y*w+X,Z=m*p[a+2]+l*p[b+2]+k*p[d+2],normal=Math.abs(m*p[a+3]+l*p[b+3]+k*p[d+3])
    density[idx]+=Z*(det<0?weight:-weight)
    shell[idx]+=weight/(.19+normal)
    if(Z>depth[idx]){
     if(pick)pick.ids[idx]=partId
     depth[idx]=Z
     shade[idx]=.18+.72*Math.max(0,m*p[a+4]+l*p[b+4]+k*p[d+4])+.15*(1-normal)**3
    }
   }
  }
 }
 const ctx=canvas.getContext('2d'),frame=ctx.createImageData(w,h),pix=frame.data
 let [gain,contrast,edge]=thumb?[105,100,50]:params
 for(let i=0;i<N;i++){
  if(!shell[i])continue
  let value=opaque?shade[i]:1-Math.exp(-gain*.01*(Math.abs(density[i])*7.5+shell[i]*(.045+edge*.0016)))
  value=Math.max(.015,Math.min(1,((opaque?value*gain/100:value)-.48)*contrast/100+.48))
  let j=i*4
  pix[j]=255*Math.pow(value,opaque?1.1:1.33)
  pix[j+1]=255*Math.pow(value,.86)
  pix[j+2]=255*Math.pow(value,.64)
  if(pick&&pick.active===pick.ids[i]){pix[j]=245*value+10;pix[j+1]=150*value+40;pix[j+2]=45*value}
  pix[j+3]=255
 }
 ctx.putImageData(frame,0,0)
}
function select(id,index){
 Array.from($(id).children).forEach((b,i)=>{b.classList.toggle('on',i===index);b.setAttribute('aria-pressed',i===index)})
}
function paint(){
 request=0
 const ratio=Math.min(drag||spin?1:2,1500/Math.max(screenEl.clientWidth,screenEl.clientHeight))
 screenEl.width=Math.round(screenEl.clientWidth*ratio);screenEl.height=Math.round(screenEl.clientHeight*ratio)
 render(screenEl,model,yaw,pitch,zoom,solid)
 $('h1').textContent=model.name
 $('.meta').textContent=solid?'Solid 3D':'Simulated X-ray'
 $('.angle').innerHTML='Yaw '+Math.round(yaw)+'°<br>Tilt '+Math.round(pitch)+'°'
 $('nav span').textContent=Math.round(zoom*100)+'%'
 select('#view',pitch===0?[0,45,90].indexOf(yaw):-1)
 select('#regions',models.indexOf(model));select('#mode',+solid)
 $('#spin').classList.toggle('on',spin)
}
function redraw(){if(!request)request=requestAnimationFrame(paint)}
function resetView(){spin=false;yaw=pitch=0;zoom=1;redraw()}
models.forEach((obj,i)=>{
 let b=document.createElement('button'),cv=document.createElement('canvas')
 cv.width=120;cv.height=144
 render(cv,obj,i===5?65:12,0,1,true,true)
 b.append(cv,obj.name);b.onclick=()=>{model=obj;resetView();if(i===5)yaw=90}
 $('#regions').append(b)
})
function settings(){
 $('#settings').replaceChildren()
 ;(solid?['Brightness','Contrast']:['Exposure','Contrast','Edge detail']).forEach((name,i)=>{
 const label=document.createElement('label')
 label.innerHTML='<span class="row">'+name+'<output></output></span><input type="range" aria-label="'+name+'" min="'+(i===2?0:20)+'" max="'+(i===2?100:180)+'" value="'+params[i]+'">'
 const r=label.querySelector('input')
 r.oninput=()=>{
  params[i]=+r.value;label.querySelector('output').textContent=r.value+'%'
  r.style.background='linear-gradient(to right,var(--mint) '+(r.value-r.min)/(r.max-r.min)*100+'%,#33414e 0)'
  redraw()
 }
 $('#settings').append(label);r.oninput()
 })
 $('#note').textContent=solid?'Surface lighting shows the shape of each bone. Drag the model to inspect it from another angle.':'Overlapping bones appear brighter. Exposure changes simulated brightness in relative units.'
}
$('#reset').onclick=()=>{params=[100,100,60];settings()}
Array.from($('#mode').children).forEach((b,i)=>b.onclick=()=>{solid=!!i;settings()})
Array.from($('#view').children).forEach((b,i)=>b.onclick=()=>{spin=false;yaw=i*45;pitch=0;redraw()})
$('#home').onclick=resetView
function magnify(d){zoom=Math.min(3,Math.max(.4,Math.round((zoom+d)*10)/10));redraw()}
$('#less').onclick=()=>magnify(-.1);$('#more').onclick=()=>magnify(.1)
$('#spin').onclick=()=>{spin=!spin;redraw()}
function turn(a,b){yaw=((yaw+a+540)%360)-180;pitch=Math.max(-90,Math.min(90,pitch+b));redraw()}
let last=0
function loop(t){if(spin)turn(Math.min(2,(t-last)*.028),0);last=t;requestAnimationFrame(loop)}
requestAnimationFrame(loop)
screenEl.onpointerdown=e=>{spin=false;drag=e;screenEl.setPointerCapture(e.pointerId)}
screenEl.onpointermove=e=>{if(drag&&drag.pointerId===e.pointerId){turn((e.clientX-drag.clientX)*.53,(e.clientY-drag.clientY)*.53);drag=e}}
screenEl.onlostpointercapture=()=>{drag=null;redraw()}
screenEl.onwheel=e=>{e.preventDefault();magnify(-Math.sign(e.deltaY)*.1)}
screenEl.onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();spin=false;turn(e.key==='ArrowRight'?5:e.key==='ArrowLeft'?-5:0,e.key==='ArrowUp'?-5:e.key==='ArrowDown'?5:0)
}
$('#export').onclick=()=>{
 let cv=document.createElement('canvas');cv.width=1500;cv.height=1500
 render(cv,model,yaw,pitch,zoom,solid)
 let ctx=cv.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#071019';ctx.fillRect(0,0,1500,1500)
 ctx.globalCompositeOperation='source-over';ctx.fillStyle='white';ctx.font='32px sans-serif'
 ctx.fillText('Rayform  /  '+model.name+'  /  '+(solid?'Solid 3D':'Simulated X-ray')+'  /  Educational only',46,65)
 ctx.font='21px sans-serif';ctx.fillText('BodyParts3D, © The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan.',46,1450)
 let a=document.createElement('a');a.href=cv.toDataURL();a.download='Rayform-'+model.name+'.png';a.click()
}
onresize=redraw;settings()
