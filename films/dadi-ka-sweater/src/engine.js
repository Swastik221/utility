// Hand-drawn look: boiling ink ribbons, watercolour washes, knit stitches, lamp light.
const W=1080,H=1920,PI=Math.PI;
let ctx,BOIL=0,SEED=1;
const INK='#2b2224',SOFT='#5a4640',SKIN='#c08a63',SKIN_D='#8f5d43';
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ss=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)};
const mix=(p,q,t)=>p.map((v,i)=>lerp(v,q[i],t));
function hash(n){n|=0;n=Math.imul(n^(n>>>15),0x2c1b3c6d);n=Math.imul(n^(n>>>12),0x297a2d39);return((n^(n>>>15))>>>0)/4294967296}
function vn(x,s){const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return(hash(i+s*7919+13)*(1-u)+hash(i+1+s*7919+13)*u)*2-1}
function mk(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
let MOT,PAPER;const MPAT={};const PATS={};
function initTex(){
  const N=1024;MOT=mk(N,N);let g=MOT.getContext('2d'),im=g.createImageData(N,N);
  const lat=(x,y,p,s)=>hash(((x%p+p)%p)+((y%p+p)%p)*p+s*99991);
  const n2=(x,y,p,s)=>{const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    return lerp(lerp(lat(X,Y,p,s),lat(X+1,Y,p,s),u),lerp(lat(X,Y+1,p,s),lat(X+1,Y+1,p,s),u),v)};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v=0;
    v+=.40*n2(x/128,y/128,8,1)+.28*n2(x/42.67,y/42.67,24,2)+.17*n2(x/16,y/16,64,3)+.15*n2(x/3,y/3,341,4);
    v=clamp((v-.5)*2.1+.5);const e=Math.abs(n2(x/64,y/64,16,7)-.5);if(e<.018)v-=.13; // tide lines
    const k=(y*N+x)*4;im.data[k]=im.data[k+1]=im.data[k+2]=v*255;im.data[k+3]=255}
  g.putImageData(im,0,0);
  PAPER=mk(W,H);g=PAPER.getContext('2d');im=g.createImageData(W,H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=232+14*n2(x/2.2,y/2.2,2048,11)+9*hash(x*7+y*W*3);const k=(y*W+x)*4;
    im.data[k]=v;im.data[k+1]=v-1;im.data[k+2]=v-5;im.data[k+3]=255}
  g.putImageData(im,0,0);
}
function pat(c){ if(PATS[c])return PATS[c];
  const t=mk(256,256),g=t.getContext('2d');g.fillStyle=c;g.fillRect(0,0,256,256);
  const im=g.getImageData(0,0,256,256);for(let i=0;i<65536;i++){const r=hash(i*3+5);im.data[i*4+3]=r<.13?95+r*600:r<.4?205:248}
  g.putImageData(im,0,0);return PATS[c]=ctx.createPattern(t,'repeat')}
function spl(p,closed,step=5){const n=p.length;if(n<3&&!closed){const o=[],L=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]),m=Math.max(2,Math.ceil(L/step));for(let i=0;i<=m;i++)o.push(mix(p[0],p[1],i/m));return o}
  const o=[],g=i=>closed?p[(i+n)%n]:p[clamp(i,0,n-1)],e=closed?n:n-1;
  for(let i=0;i<e;i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2),m=Math.max(1,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/step));
    for(let k=0;k<m;k++){const t=k/m,t2=t*t,t3=t2*t;o.push(b.map((_,q)=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(3*b[q]-a[q]-3*c[q]+d[q])*t3)))}}
  if(!closed)o.push(p[n-1].slice());return o}
function poly(p,closed=true,step=8){const o=[],n=p.length;for(let i=0;i<(closed?n:n-1);i++){const a=p[i],b=p[(i+1)%n],m=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let k=0;k<m;k++)o.push(mix(a,b,k/m))}if(!closed)o.push(p[n-1]);return o}
function trace(d,closed){ctx.beginPath();d.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));if(closed)ctx.closePath()}
function ink(p,o={}){const {w=3.4,c=INK,closed=false,raw=false,j=1.1,a=1,taper=!closed,dbl=true}=o;const s=o.seed??SEED++;
  let d=raw?p.slice():spl(p,closed);if(closed)d.push(d[0],d[1]||d[0]);const n=d.length;if(n<2)return;
  const run=(sd,ww,jj,al)=>{const L=[],R=[];for(let i=0;i<n;i++){const A=d[Math.max(0,i-1)],B=d[Math.min(n-1,i+1)];let dx=B[0]-A[0],dy=B[1]-A[1];const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
      const u=i/(n-1),t=taper?Math.pow(Math.sin(PI*clamp(.06+u*.88)),.55):1,of=vn(i*.11,sd*31+BOIL)*jj+vn(i*.5,sd*17+BOIL)*jj*.25;
      const h=ww*.5*t*(.78+.42*vn(i*.07,sd));const x=d[i][0]-dy*of,y=d[i][1]+dx*of;L.push([x-dy*h,y+dx*h]);R.push([x+dy*h,y-dx*h])}
    ctx.globalAlpha=al*a;ctx.fillStyle=pat(c);trace(L.concat(R.reverse()),true);ctx.fill()};
  ctx.save();const A0=ctx.globalAlpha;run(s,w,j,A0);if(dbl&&w>1.6)run(s+400,w*.36,j*2.4,A0*.5);ctx.restore()}
function wash(p,c,o={}){const {raw=false,edge=.3,mott=.36,a=1,eo=null,off=1.6,sh=null}=o;const s=o.seed??SEED++;const d=raw?p:spl(p,true);
  ctx.save();ctx.globalAlpha*=a;ctx.translate(off*vn(s,3),off*vn(s,4));trace(d,true);ctx.clip();ctx.fillStyle=c;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of d){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1])}
  ctx.fillRect(x0-4,y0-4,x1-x0+8,y1-y0+8);
  if(sh)sh(x0,y0,x1,y1);
  if(mott){ctx.globalCompositeOperation='soft-light';const A=ctx.globalAlpha;ctx.globalAlpha=A*mott;const mp=MPAT.c??=ctx.createPattern(MOT,'repeat');mp.setTransform(new DOMMatrix().translate(hash(s*3)*1024,hash(s*5)*1024));ctx.fillStyle=mp;ctx.fillRect(x0-4,y0-4,x1-x0+8,y1-y0+8);ctx.globalAlpha=A}
  if(edge){ctx.globalCompositeOperation='multiply';ctx.strokeStyle=c;ctx.lineJoin='round';const A=ctx.globalAlpha;for(const [lw,al] of [[5,.8],[13,.5],[30,.3]]){ctx.globalAlpha=A*edge*al*1.4;ctx.lineWidth=lw;trace(eo||d,!eo);ctx.stroke()}}
  ctx.restore()}
function shape(p,c,o={}){const d=o.raw?p:spl(p,true);wash(d,c,{...o,raw:true});if(o.ink!==0)ink(d,{raw:true,closed:true,w:o.w??3.4,c:o.ic??INK,seed:o.seed})}
function blob(x,y,rx,ry,c,a,rot=0,op='source-over'){ctx.save();ctx.globalCompositeOperation=op;ctx.globalAlpha*=a;ctx.translate(x,y);ctx.rotate(rot);ctx.scale(1,ry/rx);const g=ctx.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,c);g.addColorStop(.55,c+'99');g.addColorStop(1,c+'00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rx,0,7);ctx.fill();ctx.restore()}
function tube(p,r,c,o={}){const n=p.length,q=p.map((v,i)=>[v[0],v[1],Array.isArray(r)?r[i]:r]);const d=n>2?spl(q,false,4):spl(q,false,4);const L=[],R=[];
  for(let i=0;i<d.length;i++){const A=d[Math.max(0,i-1)],B=d[Math.min(d.length-1,i+1)];let dx=B[0]-A[0],dy=B[1]-A[1];const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;L.push([d[i][0]-dy*d[i][2],d[i][1]+dx*d[i][2]]);R.push([d[i][0]+dy*d[i][2],d[i][1]-dx*d[i][2]])}
  const e=d[d.length-1],b=d[d.length-2],an=Math.atan2(e[1]-b[1],e[0]-b[0]),cap=[];if(o.cap!==0)for(let k=1;k<8;k++){const t=an+PI/2-PI*k/8;cap.push([e[0]+Math.cos(t)*e[2],e[1]+Math.sin(t)*e[2]])}
  R.reverse();const s0=d[0],s1=d[1],a0=Math.atan2(s0[1]-s1[1],s0[0]-s1[0]),c0=[];for(let k=1;k<8;k++){const t=a0+PI/2-PI*k/8;c0.push([s0[0]+Math.cos(t)*s0[2],s0[1]+Math.sin(t)*s0[2]])}
  const out=L.concat(cap,R,c0),m=Math.floor(L.length*(o.from??0)),open=L.slice(m).concat(cap,R.slice(0,R.length-m));if(o.round){open.push(...c0,L[0])}
  wash(out,c,{raw:true,edge:o.edge??.24,mott:o.mott??.3,sh:o.sh,eo:open});ink(open,{raw:true,w:o.w??3.2,taper:!o.round});return d}
function hatch(x,y,w,h,ang,n,o={}){ctx.save();ctx.translate(x,y);ctx.rotate(ang);for(let i=0;i<n;i++){const yy=-h/2+h*i/(n-1),k=hash(i*9+(o.k||0))*.3;ink([[-w/2+w*k,yy],[0,yy+3*vn(i,9)],[w/2-w*k*.8,yy]],{w:o.w??1.5,a:o.a??.3,c:o.c??INK,dbl:false})}ctx.restore()}

// ---------- knitting ----------
const MAR=['#7c1f2b','#8a2733','#70192a','#94303a'],CRM=['#eadcbb','#dccba6'];
function fair(c,r,o=0){r=(r+o)%26;const m=((c%8)+8)%8;if(r===3||r===13)return c%2===0;if(r>=5&&r<=11){const d=Math.abs(m-4)+Math.abs(r-8);return d===3||d===0}return false}
function knit(map,cols,rows,o={}){const {o:off=0,rib=0,plain=false,size=12}=o;const P={};
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=map(c+.06,r-.1),b=map(c+.5,r+.95),e=map(c+.94,r-.1);const ribbed=r>=rows-rib;const cr=!plain&&!ribbed&&fair(c,r,off);
    const h=hash(c*131+r*977+5),k=cr?CRM[h>.5?1:0]:ribbed&&c%2?'#5a1420':MAR[Math.floor(h*4)];(P[k]??=[]).push(a,b,e,b)}
  ctx.save();const GA=ctx.globalAlpha;ctx.lineCap='round';for(const k in P){const q=P[k];ctx.beginPath();for(let i=0;i<q.length;i+=2){ctx.moveTo(q[i][0],q[i][1]);ctx.lineTo(q[i+1][0],q[i+1][1])}
    ctx.strokeStyle='#33080f';ctx.globalAlpha=.4*GA;ctx.lineWidth=size*.52;ctx.stroke();ctx.globalAlpha=GA;ctx.strokeStyle=k;ctx.lineWidth=size*.38;ctx.stroke()}ctx.restore()}
const quad=(A,B,C,D,cols,rows,bow=0,soft=0)=>(u,v)=>{const x=u/cols,y=v/rows,l=mix(A,D,y),r=mix(B,C,y),q=mix(l,r,x),k=Math.pow(Math.min(1,Math.abs(2*x-1)),9);return[q[0]+soft*.5*Math.sin(PI*y)*(2*x-1),q[1]+bow*Math.sin(PI*x)+soft*k*(1-2*y)]};
function knitQuad(A,B,C,D,cols,rows,o={}){const m=quad(A,B,C,D,cols,rows,o.bow||0,o.soft||0),out=[];for(let i=0;i<=cols;i++)out.push(m(i,0));for(let i=1;i<=rows;i++)out.push(m(cols,i));for(let i=cols-1;i>=0;i--)out.push(m(i,rows));for(let i=rows-1;i>0;i--)out.push(m(0,i));
  ctx.save();trace(out,true);ctx.clip();ctx.fillStyle='#4d0f1a';ctx.fillRect(-4000,-4000,9000,9000);knit(m,cols,rows,o);ctx.restore();if(o.ink!==0)ink(out,{raw:true,closed:true,w:o.w??3.4});return m}
function needle(a,b,w=9){const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),nx=-dy/l*w/2,ny=dx/l*w/2;const p=[[a[0]+nx,a[1]+ny],[b[0]-dx/l*w*3+nx,b[1]-dy/l*w*3+ny],[b[0],b[1]],[b[0]-dx/l*w*3-nx,b[1]-dy/l*w*3-ny],[a[0]-nx,a[1]-ny]];
  const d=poly(p);wash(d,'#c9a467',{raw:true});ink(d,{raw:true,closed:true,w:Math.min(2.8,w*.3)});ctx.save();ctx.globalAlpha*=.7;ink([[a[0]+nx*.3,a[1]+ny*.3],[lerp(a[0],b[0],.85)+nx*.3,lerp(a[1],b[1],.85)+ny*.3]],{w:w*.18,c:'#fff0c4',dbl:false});ctx.restore();
  shape([[a[0]-w,a[1]],[a[0],a[1]-w],[a[0]+w,a[1]],[a[0],a[1]+w]],'#6d3a2a',{w:Math.min(2.8,w*.3)})}
function yarn(p,w=6){const d=spl(p,false,4);ctx.save();ctx.lineCap=ctx.lineJoin='round';trace(d);ctx.strokeStyle='#3a0b14';ctx.lineWidth=w+2.5;ctx.stroke();ctx.strokeStyle='#8f2c38';ctx.lineWidth=w;ctx.stroke();ctx.strokeStyle='#c0606a';ctx.lineWidth=w*.2;ctx.globalAlpha*=.8;ctx.setLineDash([w*.8,w*.9]);ctx.stroke();ctx.restore()}
function ball(x,y,r,rot=0){ctx.save();ctx.translate(x,y);ctx.rotate(rot);const c=[];for(let i=0;i<16;i++)c.push([Math.cos(i*PI/8)*r,Math.sin(i*PI/8)*r]);shape(c,'#7c1f2b',{w:3});trace(spl(c,true),true);ctx.save();ctx.clip();
  for(const [a,oy,n] of [[.5,-.1,9],[-.75,.28,5],[1.9,.42,4]]){ctx.save();ctx.rotate(a);for(let i=0;i<n;i++){const y=r*(oy+(i-n/2)*.19);ctx.beginPath();ctx.moveTo(-r,y+r*.1);ctx.quadraticCurveTo(0,y-r*.34,r,y+r*.1);ctx.strokeStyle='#4a0d18';ctx.lineWidth=r*.19;ctx.stroke();ctx.strokeStyle=i%2?'#93303c':'#822431';ctx.lineWidth=r*.145;ctx.stroke()}ctx.restore()}ctx.restore();ctx.restore()}

// ---------- hands ----------
// Wrist at origin pointing +x, thumb on the -y side. f = joint angles per finger, index first.
function hand(o){const {x,y,rot=0,s=1,flip=1,f,th=[-.7,-.2],len=[1,1.08,1,.8],thumbUnder=false,col=SKIN,order=[3,2,1,0]}=o;ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s*flip);
  const thumb=()=>{let q=[14,-20],p=[q],a=0;const L=[34,30,22],A=[th[0],th[1],th[2]??th[1]*.6];for(let i=0;i<3;i++){a+=A[i];q=[q[0]+Math.cos(a)*L[i],q[1]+Math.sin(a)*L[i]];p.push(q)}
    tube(p,[16,13.5,11.5,8.5],col,{w:2.8,from:.24});nail(p,a,8);joint(p[2],a,10)};
  const nail=(p,a,r)=>{const e=p[p.length-1];ctx.save();ctx.translate(e[0],e[1]);ctx.rotate(a);shape([[-5,-r*.55],[5,-r*.5],[8,0],[5,r*.5],[-5,r*.55]],'#e0b394',{w:1.3,edge:.1});ctx.restore()};
  const joint=(q,a,r)=>{ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(a);for(const k of [-3,1.5])ink([[k,-r*.55],[k+2.5,0],[k,r*.5]],{w:1.4,a:.6,dbl:false});ctx.restore()};
  if(thumbUnder)thumb();
  for(const i of order){let q=[56-Math.abs(i-1.2)*3,[-23,-8,8,22][i]],p=[[q[0]-16,q[1]],q],a=0;const L=[34,24,17].map(v=>v*len[i]);const js=[];for(let k=0;k<3;k++){a+=f[i][k];const m=f[i][3]??1;q=[q[0]+Math.cos(a)*L[k]*m,q[1]+Math.sin(a)*L[k]*m];p.push(q);js.push(a)}
    tube(p,[10,11,10.5,9,7],col,{w:2.8,from:.1});if(f[i][4]!==0)nail(p,a,7);joint(p[2],js[0],9);joint(p[3],js[1],8)}
  const palm=[[-34,-19],[4,-24],[34,-33],[58,-33],[67,-20],[66,4],[62,26],[44,33],[10,27],[-34,19]];wash(palm,col,{edge:.1,mott:.25});
  ink([[-34,-19],[4,-24],[34,-33],[58,-33],[67,-22]],{w:2.8});ink([[62,28],[44,33],[10,27],[-34,19]],{w:2.8});
  for(let i=0;i<4;i++){const ky=[-22,-7,9,21][i];ink([[60,ky-7],[66,ky-2],[62,ky+5]],{w:1.8,a:.65,dbl:false});ink([[14,ky*.35],[32,ky*.6+2],[52,ky*.9]],{w:1.7,a:.4,c:'#5b4a4a',dbl:false})}
  ink([[-2,-14],[2,0],[-1,13]],{w:1.4,a:.5,dbl:false});ink([[-9,-13],[-5,0],[-9,12]],{w:1.2,a:.4,dbl:false});
  if(!thumbUnder)thumb();ctx.restore()}
const RELAX=[[.05,.12,.12],[.02,.1,.1],[.02,.12,.1],[.06,.14,.12]];

// ---------- light ----------
const LM=()=>LM.c??=mk(W/4,H/4);
function light(l,amb,o={}){const c=LM(),g=c.getContext('2d');g.setTransform(.25,0,0,.25,0,0);g.globalCompositeOperation='source-over';g.fillStyle=amb;g.fillRect(0,0,W,H);g.setTransform(new DOMMatrix().scale(.25).multiply(ctx.getTransform()));
  for(const k of l){g.globalCompositeOperation='lighter';const G=g.createRadialGradient(k.x,k.y,0,k.x,k.y,k.r);const f=k.f??1;k.s.forEach(([p,r,gg,b])=>G.addColorStop(p,`rgb(${r*f},${gg*f},${b*f})`));g.fillStyle=G;g.fillRect(k.x-k.r,k.y-k.r,k.r*2,k.r*2)}
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='multiply';ctx.drawImage(c,0,0,W,H);ctx.restore()}
const WARM=[[0,255,206,132],[.2,238,178,104],[.42,160,108,60],[.68,64,38,22],[1,0,0,0]];
function glow(x,y,r,c,a){blob(x,y,r,r,c,a,0,'screen')}
const flick=t=>1+.025*vn(t*5,3)+.02*vn(t*11,8);
// Hurricane lantern; origin = base centre, ~300 tall
function lantern(x,y,s,t){ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  ink([[-58,-40],[-92,-130],[-74,-235],[-30,-285],[0,-292],[30,-285],[74,-235],[92,-130],[58,-40]],{w:7,c:'#3b2d26'});
  shape([[-66,-6],[-60,-44],[-30,-56],[30,-56],[60,-44],[66,-6],[0,4]],'#6f4d2c');shape([[30,-30],[44,-38],[50,-26],[36,-20]],'#c39a55',{w:2});
  const gl=[[-34,-58],[-52,-105],[-46,-165],[-28,-200],[28,-200],[46,-165],[52,-105],[34,-58]];wash(gl,'#f8d27c',{a:.75,edge:.12});
  const f=vn(t*7,2)*5;shape([[-13,-74],[-15,-98],[-4+f*.4,-124],[f,-146],[8+f*.4,-120],[15,-96],[12,-74]],'#fff3c0',{w:1.6,ic:'#c97a2a',edge:0,mott:0});blob(0,-88,14,20,'#ff9b3c',.7);
  ink(gl,{closed:true,w:2.6});ink([[-38,-150],[-41,-115],[-32,-80]],{w:3,c:'#fffbe8',a:.8});
  shape([[-34,-198],[-30,-228],[-14,-246],[14,-246],[30,-228],[34,-198]],'#7a5c34');shape([[-14,-246],[-12,-264],[12,-264],[14,-246]],'#5e4529',{w:2.6});
  for(const yy of [-100,-150])ink([[-56,yy],[0,yy+7],[56,yy]],{w:2,c:'#3b2d26'});ctx.restore()}
function lampOn(x,y,s,t,r=430,a=.5){glow(x,y-110*s,r*flick(t),'#ff9f3a',a);ctx.save();ctx.translate(x,y);ctx.scale(s,s);const gl=[[-34,-58],[-52,-105],[-46,-165],[-28,-200],[28,-200],[46,-165],[52,-105],[34,-58]];
  ctx.save();trace(spl(gl,true),true);ctx.clip();ctx.fillStyle='#ffd070';ctx.globalAlpha=.62;ctx.fillRect(-60,-210,120,160);ctx.globalAlpha=1;blob(0,-105,62,82,'#fff3bd',.95);ctx.restore();
  const f=vn(t*7,2)*5;shape([[-13,-70],[-16,-96],[-5+f*.4,-124],[f,-150],[9+f*.4,-120],[16,-94],[12,-70]],'#ffe07a',{w:2.2,ic:'#d9731c',edge:0,mott:0});blob(0,-92,9,24,'#fffbe6',.95);
  ink([[-39,-160],[-42,-118],[-33,-78]],{w:3.4,c:'#fffdf0',a:.9});ink(gl,{closed:true,w:2.8});for(const yy of [-104,-152])ink([[-56,yy],[0,yy+7],[56,yy]],{w:2.2,c:'#3b2d26'});ctx.restore()}
const rr=(x,y,w,h,r)=>{const o=[];for(const [cx,cy,a] of [[x+w-r,y+r,-PI/2],[x+w-r,y+h-r,0],[x+r,y+h-r,PI/2],[x+r,y+r,PI]])for(let i=0;i<=6;i++)o.push([cx+Math.cos(a+i*PI/12)*r,cy+Math.sin(a+i*PI/12)*r]);return poly(o)};
function finish(o={}){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='multiply';ctx.drawImage(PAPER,0,0);ctx.globalCompositeOperation='multiply';const g=ctx.createRadialGradient(W/2,H*.5,H*.33,W/2,H*.5,H*.62);g.addColorStop(0,'rgba(20,45,52,0)');g.addColorStop(1,'rgba(12,34,42,.6)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore()}
