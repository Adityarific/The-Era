const sample=$('#sample'),choice=$('#anatomy')
let rotation=0,tiltAngle=0,hold=null,pending=false
function sampleFrame(){
 pending=false
 if(!sample.clientWidth)return
 const d=hold?1:Math.min(2,devicePixelRatio)
 sample.width=Math.round(sample.clientWidth*d);sample.height=Math.round(sample.clientHeight*d)
 render(sample,models[choice.value],rotation,tiltAngle,1.17,false)
}
function enqueueSample(){if(!pending){pending=true;requestAnimationFrame(sampleFrame)}}
function welcome(){
 $('#closeReview').textContent='Anatomy atlas ↗'
 $('#review').scrollTop=0
 choice.onchange()
}
choice.onchange=()=>{rotation=choice.value==='5'?75:-13;tiltAngle=0;enqueueSample()}
sample.onpointerdown=e=>{sample.setPointerCapture(e.pointerId);hold=[e.clientX,e.clientY,rotation,tiltAngle]}
sample.onpointermove=e=>{
 if(!hold)return
 rotation=hold[2]+(e.clientX-hold[0])*.55
 tiltAngle=Math.max(-90,Math.min(90,hold[3]+(e.clientY-hold[1])*.55))
 enqueueSample()
}
sample.onlostpointercapture=()=>{hold=null;enqueueSample()}
addEventListener('resize',enqueueSample)
$('#open').click()
