// Orthographic height field from the selected image. No anatomical depth is inferred.
function createSurface(onPoint){
 const canvas=$('#surface'),ctx=canvas.getContext('2d')
 let nx,ny,raw,tone,vertices,hit,zbuf,rgba,point,angle,tilt,drag,frame,spinning,last
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
 function schedule(){if(raw&&!frame&&!$('#mapPanel').hidden)frame=requestAnimationFrame(renderMap)}
 function stop(){spinning=false;$('#auto').classList.remove('on');$('#auto').textContent='Rotate'}
 function clear(){
  stop();cancelAnimationFrame(frame);frame=0;raw=tone=vertices=hit=zbuf=rgba=point=drag=null
  canvas.width=1;$('#reading').textContent=''
 }
 function reset(){
  stop();angle=-.36;tilt=.70;$('#height').value=54;$('#mapZoom').value=100;schedule()
 }
 function load(src){
  clear()
  const tmp=document.createElement('canvas'),r=Math.min(1,300/Math.max(src.width,src.height))
  nx=tmp.width=Math.max(2,Math.round(src.width*r));ny=tmp.height=Math.max(2,Math.round(src.height*r))
  const g=tmp.getContext('2d');g.imageSmoothingQuality='high';g.fillStyle='black';g.fillRect(0,0,nx,ny);g.drawImage(src,0,0,nx,ny)
  const data=g.getImageData(0,0,nx,ny).data
  raw=new Float32Array(nx*ny);tone=new Float32Array(nx*ny);vertices=new Float32Array(nx*ny*4)
  for(let i=0;i<raw.length;i++)raw[i]=(.2126*data[i*4]+.7152*data[i*4+1]+.0722*data[i*4+2])/255
  reset()
 }
 function update(light,contrast,invert,mark){
  if(!raw)return
  point=mark
  for(let i=0;i<raw.length;i++){
   let v=clamp((raw[i]*light/100-.5)*contrast/100+.5)
   tone[i]=invert?1-v:v
  }
  schedule()
 }
 function triangle(a,b,c,w,h){
  const p=vertices,x=p[a],y=p[a+1],u=p[b]-x,v=p[b+1]-y,s=p[c]-x,t=p[c+1]-y,det=u*t-v*s
  if(Math.abs(det)<1e-7)return
  const x0=Math.max(0,Math.ceil(Math.min(x,p[b],p[c]))),x1=Math.min(w-1,Math.floor(Math.max(x,p[b],p[c])))
  const y0=Math.max(0,Math.ceil(Math.min(y,p[b+1],p[c+1]))),y1=Math.min(h-1,Math.floor(Math.max(y,p[b+1],p[c+1])))
  for(let Y=y0;Y<=y1;Y++)for(let X=x0;X<=x1;X++){
   let l=((X-x)*t-(Y-y)*s)/det,k=((Y-y)*u-(X-x)*v)/det,m=1-l-k
   if(l<0||k<0||m<0)continue
   let i=Y*w+X,Z=m*p[a+2]+l*p[b+2]+k*p[c+2]
   if(Z<=zbuf[i])continue
   zbuf[i]=Z
   hit[i]=(m>=l&&m>=k?a:l>=k?b:c)/4
   let f=m*p[a+3]+l*p[b+3]+k*p[c+3],j=i*4
   rgba.data[j]=13+230*f*f;rgba.data[j+1]=39+217*f;rgba.data[j+2]=61+213*f;rgba.data[j+3]=255
  }
 }
 function renderMap(now){
  frame=0
  if(!raw||!canvas.clientWidth)return
  if(spinning){angle+=Math.min(80,now-last)*.00065;last=now;schedule()}
  const ratio=Math.min(1.6,devicePixelRatio,1050/Math.max(canvas.clientWidth,canvas.clientHeight))
  const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
  if(!rgba||canvas.width!==w||canvas.height!==h){
   canvas.width=w;canvas.height=h;rgba=ctx.createImageData(w,h);hit=new Int32Array(w*h);zbuf=new Float32Array(w*h)
  }
  rgba.data.fill(0);hit.fill(-1);zbuf.fill(-Infinity)
  const A=Math.cos(angle),B=Math.sin(angle),C=Math.cos(tilt),D=Math.sin(tilt)
  const high=Math.max(nx,ny)*$('#height').value*.0038
  const scale=.88*$('#mapZoom').value/100*Math.min(w/(nx*Math.abs(A)+ny*Math.abs(B)),h/((ny*Math.abs(A)+nx*Math.abs(B))*C+high*D))
  for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
   const X=x-(nx-1)/2,Y=y-(ny-1)/2,Z=(tone[i]-.34)*high,R=B*X+A*Y
   let j=i*4
   vertices[j]=w/2+scale*(A*X-B*Y)
   vertices[j+1]=h/2+scale*(R*C-Z*D)
   vertices[j+2]=R*D+Z*C
   let dx=(tone[x?i-1:i]-tone[x<nx-1?i+1:i])*high*.5
   let dy=(tone[y?i-nx:i]-tone[y<ny-1?i+nx:i])*high*.5
   let light=(.76-.32*(A*dx-B*dy)-.56*(B*dx+A*dy))/Math.hypot(1,dx,dy)
   vertices[j+3]=clamp(tone[i]*(.78+.31*light)+.05*(light-.5))
  }
  for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
   let a=(y*nx+x)*4,b=a+nx*4
   triangle(a,a+4,b,w,h);triangle(b,b+4,a+4,w,h)
  }
  ctx.putImageData(rgba,0,0)
  let msg='Drag to rotate · Tap the map to mark the X-ray'
  if(point){
   const i=Math.round(point[0]*(nx-1))+nx*Math.round(point[1]*(ny-1))
   const x=vertices[i*4],y=vertices[i*4+1]
   ctx.beginPath();ctx.arc(x,y,10*ratio,0,Math.PI*2);ctx.lineWidth=5*ratio;ctx.strokeStyle='#071019';ctx.stroke();ctx.lineWidth=2.5*ratio;ctx.strokeStyle='#ffb14f';ctx.stroke()
   msg='Marked point · Display brightness '+Math.round(tone[i]*100)+'%'
  }
  $('#reading').textContent=msg
 }
 $('#height').oninput=$('#mapZoom').oninput=schedule
 $('#flat').onclick=()=>{stop();angle=tilt=0;schedule()}
 $('#tilt').onclick=()=>{stop();angle=-.36;tilt=.70;schedule()}
 $('#mapReset').onclick=reset
 $('#auto').onclick=()=>{
  if(spinning)return stop()
  spinning=true;last=performance.now();$('#auto').classList.add('on');$('#auto').textContent='Stop';schedule()
 }
 canvas.onpointerdown=e=>{stop();canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,angle,tilt]}
 canvas.onpointermove=e=>{
  if(!drag)return
  angle=drag[2]+(e.clientX-drag[0])*.009;tilt=clamp(drag[3]+(e.clientY-drag[1])*.008,0,1.43);schedule()
 }
 canvas.onpointerup=e=>{
  if(drag&&hit&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){
   const i=hit[Math.floor(e.offsetY*canvas.height/canvas.clientHeight)*canvas.width+Math.floor(e.offsetX*canvas.width/canvas.clientWidth)]
   if(i>=0)onPoint([(i%nx)/(nx-1),Math.floor(i/nx)/(ny-1)])
  }
  drag=null
 }
 canvas.onlostpointercapture=()=>drag=null
 canvas.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();stop();angle+=e.key==='ArrowLeft'?-.1:e.key==='ArrowRight'?.1:0
  tilt=clamp(tilt+(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0),0,1.43);schedule()
 }
 return {load,clear,update,schedule,stop}
}
