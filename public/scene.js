(()=>{
const canvas=document.querySelector('#sky'),c=canvas.getContext('2d')
function draw(){
const h=260,w=canvas.width=Math.round(innerWidth/innerHeight*h)
canvas.height=h
let seed=89
const rand=()=> (seed=seed*16807%2147483647)/2147483647
const box=(x,y,a,b,f)=>{c.fillStyle=f;c.fillRect(Math.round(x),Math.round(y),Math.ceil(a),Math.ceil(b))}
const dark='#100f29',ink='#211839',gold='#ffcc77'
const gradient=c.createLinearGradient(0,0,0,193)
;['#211b52','#674592','#e86a84','#ffa465','#ffd881'].forEach((v,i)=>gradient.addColorStop(i/4,v))
box(0,0,w,h,gradient)
for(let i=0;i<w/3;i++)box(rand()*w,rand()*73,1,1,'#ffe6bc99')
const x=Math.round(w*(matchMedia("(max-aspect-ratio:15/13), (max-width:760px)").matches?.5:.735)),y=matchMedia("(max-aspect-ratio:15/13), (max-width:760px)").matches?66:102
for(let i=-43;i<=43;i++){let r=Math.round(Math.sqrt(1849-i*i));box(x-r,y+i,r*2,1,i<12?'#fff3bd':'#ffe498')}
for(let i=0;i<44;i++){
let a=rand()*w,b=45+rand()*98
for(let j=0;j<6;j++)box(a+rand()*38,b-j,rand()*54,1,'#ffb58b55')
}
function hills(base,amp,color){
let noise=0
for(let i=0;i<w;i++){
noise=noise*.94+rand()*3-1.5
let top=base+amp*(Math.sin(i*.042+base)+.36*Math.sin(i*.115))+noise
box(i,top,1,h,color)
}}
hills(152,17,'#b75470');hills(170,21,'#733e69')
box(0,184,w,76,'#bf6078')
for(let i=0;i<430;i++)box(rand()*w,184+rand()*51,rand()*24,1,'#ffac7180')
function tower(a,b,n){
box(a-1,b-19*n-12,2,20,ink)
for(let j=0;j<n;j++){
let r=16-j*2
box(a-r,b-17,r*2,19,ink)
for(let k=-r+3;k<r;k+=5)box(a+k,b-12,2,5,gold)
for(let k=-r-9;k<=r+9;k++)box(a+k,b-15-Math.round(9*(1-Math.min(1,Math.abs(k)/r))**2)-Math.max(0,Math.abs(k)-r-4),1,4,ink)
b-=18
}}
tower(Math.round(w*.94),175,4)
hills(213,15,'#392553')
for(let i=0;i<w;i++){
let d=Math.abs(i-x)
box(i,Math.min(252,190+Math.max(0,d-28)*.72)+rand()*4,1,80,dark)
}
function shape(points,f=dark){
c.fillStyle=f;c.beginPath()
for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
c.closePath();c.fill()
}
c.save();c.translate(x,y+3)
shape([-9,25,-20,5,30,65,33,72,27,69])
shape([-7,27,12,22,28,35,50,39,39,41,22,38,13,34,27,48,55,56,29,55,3,42,-10,36],'#ac253b')
shape([-6,27,12,22,28,34,50,39,27,37,11,29,-6,32],'#ff5336')
shape([-8,10,8,10,6,24,15,32,19,52,12,48,21,74,10,71,15,89,8,89,0,66,-9,89,-17,89,-10,69,-25,76,-15,56,-23,59,-14,33,-6,24])
shape([-24,16,-5,4,4,4,25,16,10,18,-16,18])
shape([-24,15,-5,3,4,3,25,15,4,6,-5,6],'#733546')
shape([-12,30,9,24,12,28,-9,35],'#ef4231')
shape([-12,37,-7,34,-19,68,-13,50], '#523050')
box(-8,48,18,3,'#913045')
for(let j=0;j<6;j++){let a=-65+rand()*36,b=-23+rand()*32;shape([a,b,a+4,b+1,a+8,b-1,a+4,b+3],ink)}
c.restore()
}
draw();addEventListener('resize',draw)
})()
