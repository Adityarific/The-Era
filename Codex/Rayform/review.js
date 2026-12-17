;(()=>{
const dialog=$('#review'),film=$('#film'),ref=$('#ref'),file=$('#file'),part=$('#part'),notes=$('#notes')
let image=null,session=0,scale=1,dx=0,dy=0,point=null,marking=false,inverted=false,az=0,el=0,selected=0,ids,frame=0
const surface=createSurface(p=>{point=p;setMark(false);draw()})
function switchPanel(map){
 $('#mapPanel').hidden=!map;$('#bonePanel').hidden=map
 $('#mapMode').classList.toggle('on',map);$('#boneMode').classList.toggle('on',!map)
 if(map)surface.schedule()
 else{surface.stop();queue()}
}
$('#mapMode').onclick=()=>switchPanel(true)
$('#boneMode').onclick=()=>switchPanel(false)
for(const s of [part,$('#anatomy')])models.forEach((m,i)=>s.add(new Option(m.name,i)))
$('#open').onclick=()=>{
 spin=false;redraw();$('#anatomy').value=models.indexOf(model);dialog.showModal();welcome()
}
$('#closeReview').onclick=()=>dialog.close()
dialog.oncancel=e=>{if(image){e.preventDefault();dialog.close()}}
dialog.onclose=()=>{
 const reviewing=!!image
 surface.clear();session++;image?.close?.();image=ids=point=null;file.value=notes.value=''
 for(const c of [film,ref])c.width=1
 $('#terms').textContent=$('#error').textContent=$('#format').textContent=''
 $('#workbench').hidden=true;$('#intro').hidden=false;$('#choose').disabled=false
 if(reviewing)$('#open').click()
}
function check(w,h){
 if(!(w>0&&h>0&&w<=8192&&h<=8192&&w*h<=24000000))throw Error('size')
}
function dicom(bytes){
 const ds=dicomParser.parseDicom(bytes),get=t=>ds.uint16('x0028'+t),str=t=>ds.string('x0028'+t)?.trim()
 const w=get('0011'),h=get('0010'),bits=get('0100'),stored=get('0101'),signed=get('0103'),photo=str('0004'),px=ds.elements.x7fe00010
 check(w,h)
 if(!['1.2.840.10008.1.2','1.2.840.10008.1.2.1'].includes(ds.string('x00020010'))||
 !px||px.encapsulatedPixelData||get('0002')!==1||!['MONOCHROME1','MONOCHROME2'].includes(photo)||
 Number(str('0008')||1)!==1||![8,16].includes(bits)||!(stored>0&&stored<=bits)||get('0102')!==stored-1||
 ![0,1].includes(signed)||px.length< w*h*bits/8||ds.elements.x00283000||ds.elements.x00283010)throw Error('format')
 const buf=new DataView(bytes.buffer,px.dataOffset,px.length),mask=(1<<stored)-1
 const pixel=i=>{
  let v=(bits===8?buf.getUint8(i):buf.getUint16(i*2,true))&mask
  return signed&&v>(mask>>1)?v-mask-1:v
 }
 const slope=Number(str('1053')??1),offset=Number(str('1052')??0)
 if(!Number.isFinite(slope)||slope<=0||!Number.isFinite(offset))throw Error('scale')
 let wc=parseFloat(str('1050')),ww=parseFloat(str('1051'))
 if(!Number.isFinite(wc)||!Number.isFinite(ww)||ww<=1){
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<w*h;i++){let v=pixel(i)*slope+offset;lo=Math.min(lo,v);hi=Math.max(hi,v)}
  wc=(lo+hi+1)/2;ww=Math.max(2,hi-lo+1)
 }
 const out=document.createElement('canvas');out.width=w;out.height=h
 const ctx=out.getContext('2d'),data=ctx.createImageData(w,h)
 for(let i=0;i<w*h;i++){
  let g=255*((pixel(i)*slope+offset-wc+.5)/(ww-1)+.5)
  data.data[i*4]=data.data[i*4+1]=data.data[i*4+2]=photo==='MONOCHROME1'?255-g:g
  data.data[i*4+3]=255
 }
 ctx.putImageData(data,0,0);return out
}
$('#demo').onclick=()=>{
 const c=document.createElement('canvas');c.width=c.height=900
 render(c,models[$('#anatomy').value],$('#anatomy').value==='5'?90:0,0,1.14,false)
 const ctx=c.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='black';ctx.fillRect(0,0,900,900)
 const key=session
 c.toBlob(blob=>{if(key===session&&dialog.open)load(blob,true)})
}
async function load(f,demo=false){
 if(!f)return
 const key=++session
 $('#error').textContent='Opening locally…';$('#choose').disabled=true
 try{
  if(f.size>64*1024*1024)throw Error('size')
  const bytes=new Uint8Array(await f.arrayBuffer())
  if(session!==key)return
  const type=bytes[0]===255&&bytes[1]===216?'JPEG':bytes[0]===137&&bytes[1]===80?'PNG':'DICOM'
  const src=type==='DICOM'?dicom(bytes):await createImageBitmap(f)
  if(session!==key){src.close?.();return}
  check(src.width,src.height);image=src
  $('#error').textContent=''
  $('#film').previousElementSibling.firstElementChild.textContent=demo?'Simulated example':'Opened X-ray'
  $('#format').textContent=type+' · '+src.width+' × '+src.height
  $('#closeReview').textContent='Close & clear ×';$('#intro').hidden=true;$('#workbench').hidden=false;dialog.scrollTop=0
  switchPanel(true);surface.load(image)
  part.value=$('#anatomy').value;selected=el=0;az=part.value==='5'?90:0;setMark(false);fit()
 }catch(e){
  if(key===session)$('#error').textContent=e.message==='size'?'Choose a file under 64 MB and up to 24 megapixels, with each side at most 8192 pixels.':'Unable to display this file. Try a PNG, JPEG or single-frame uncompressed little-endian grayscale DICOM without lookup tables.'
 }finally{if(key===session){file.value='';$('#choose').disabled=false}}
}
$('#choose').onclick=()=>file.click()
file.onchange=()=>load(file.files[0])
const drop=$('#drop')
dialog.ondragover=e=>e.preventDefault()
drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
drop.ondragleave=()=>drop.classList.remove('over')
dialog.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(!image)load(e.dataTransfer.files[0])}
function sizes(c){
 const ratio=Math.min(2,devicePixelRatio)
 c.width=Math.round(c.clientWidth*ratio);c.height=Math.round(c.clientHeight*ratio)
}
function layout(){
 const s=Math.min(film.width/image.width,film.height/image.height)*scale
 const w=image.width*s,h=image.height*s
 dx=Math.min(w*.48,Math.max(-w*.48,dx));dy=Math.min(h*.48,Math.max(-h*.48,dy))
 return [(film.width-w)/2+dx,(film.height-h)/2+dy,w,h]
}
function draw(){
 if(!image)return
 surface.update($('#light').value,$('#contrast').value,inverted,point)
 const ctx=film.getContext('2d'),[x,y,w,h]=layout()
 ctx.clearRect(0,0,film.width,film.height);ctx.save()
 ctx.filter='brightness('+$('#light').value+'%) contrast('+$('#contrast').value+'%) invert('+(inverted?1:0)+')'
 ctx.drawImage(image,x,y,w,h);ctx.restore()
 if(point){
  ctx.beginPath();ctx.arc(x+w*point[0],y+h*point[1],Math.min(w,h)*.056,0,Math.PI*2)
  ctx.strokeStyle='#221904';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#ffb14f';ctx.lineWidth=3;ctx.stroke()
 }
}
function fit(){
 scale=1;dx=dy=0;inverted=false;$('#invert').classList.remove('on')
 $('#light').value=$('#contrast').value=100;sizes(film);draw()
}
$('#fit').onclick=fit
$('#light').oninput=$('#contrast').oninput=draw
$('#invert').onclick=()=>{inverted=!inverted;$('#invert').classList.toggle('on',inverted);draw()}
$('#plus').onclick=()=>{scale=Math.min(6,scale*1.25);draw()}
$('#minus').onclick=()=>{scale=Math.max(1,scale/1.25);draw()}
function setMark(b){marking=b;$('#mark').classList.toggle('on',b);$('#mark').textContent=b?'Tap image':'Mark area';film.style.cursor=b?'crosshair':'grab'}
$('#mark').onclick=()=>setMark(!marking)
$('#clearMark').onclick=()=>{point=null;setMark(false);draw()}
film.onpointerdown=e=>{
 if(marking){
  if(film.hasPointerCapture(e.pointerId))film.releasePointerCapture(e.pointerId)
  const [x,y,w,h]=layout(),a=(e.offsetX*film.width/film.clientWidth-x)/w,b=(e.offsetY*film.height/film.clientHeight-y)/h
  if(a>=0&&a<=1&&b>=0&&b<=1){point=[a,b];setMark(false);draw()}
 }else film.setPointerCapture(e.pointerId)
}
film.onpointermove=e=>{if(film.hasPointerCapture(e.pointerId)){
 dx+=e.movementX*film.width/film.clientWidth;dy+=e.movementY*film.height/film.clientHeight;draw()
}}
function reference(){
 frame=0;if(!image||$('#bonePanel').hidden)return
 const m=models[part.value];sizes(ref);ids=new Uint16Array(ref.width*ref.height)
 render(ref,m,az,el,1.12,true,false,{ids,active:selected})
 $('#selected').textContent=selected?'Highlighted by viewer · '+m.list[selected-1].name.replaceAll('-',' '):'Drag to rotate · Tap a bone to highlight it'
}
function queue(){if(!frame)frame=requestAnimationFrame(reference)}
part.onchange=()=>{selected=el=0;az=part.value==='5'?90:0;reference()}
$('#front').onclick=()=>{az=el=0;reference()}
$('#side').onclick=()=>{az=90;el=0;reference()}
$('#deselect').onclick=()=>{selected=0;reference()}
let start
ref.onpointerdown=e=>{start=[e.clientX,e.clientY,az,el];ref.setPointerCapture(e.pointerId)}
ref.onpointermove=e=>{
 if(!ref.hasPointerCapture(e.pointerId))return
 az=start[2]+(e.clientX-start[0])*.55;el=Math.min(90,Math.max(-90,start[3]+(e.clientY-start[1])*.55));queue()
}
ref.onpointerup=e=>{
 if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<5){
  const idx=Math.floor(e.offsetX*ref.width/ref.clientWidth)+Math.floor(e.offsetY*ref.height/ref.clientHeight)*ref.width
  selected=ids[idx]||0;queue()
 }
}
addEventListener('resize',()=>{if(image){sizes(film);draw();queue()}})

const glossary=[
 [/\bfractures?\b/i,'Fracture','A break or crack in a bone.'],
 [/\bdisplaced\b/i,'Displaced','Moved out of the usual position.'],
 [/\bnondisplaced\b|\bnon-displaced\b/i,'Nondisplaced','The pieces of bone remain aligned.'],
 [/\bdislocation\b/i,'Dislocation','Bones at a joint have moved out of their usual alignment.'],
 [/\beffusion\b/i,'Effusion','A collection of fluid, for example around a lung or in a joint.'],
 [/\bopacity\b|\bopacities\b/i,'Opacity','An area appearing whiter than its surroundings. The term alone does not specify a cause.'],
 [/\bdegenerative\b/i,'Degenerative','Describes changes that develop over time, often in joints.'],
 [/\bacute\b/i,'Acute','Usually describes a recent or new change.'],
 [/\bunremarkable\b/i,'Unremarkable','The reader saw nothing unusual in the area described.'],
 [/\bimpression\b/i,'Impression','The radiologist’s summary of the main findings.']
]
notes.oninput=()=>{
 const box=$('#terms');box.replaceChildren()
 const matched=glossary.filter(([re])=>re.test(notes.value))
 if(!matched.length)return
 const title=document.createElement('b');title.textContent='Word meanings only. A report may rule these out, as in “no fracture.”';box.append(title)
 for(const [,term,definition] of matched){let p=document.createElement('p');p.textContent=term+' — '+definition;box.append(p)}
}
})()
