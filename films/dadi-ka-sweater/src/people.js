// Dadi's head as a turnable puppet. Origin between the eyes, ~320 units tall. turn>0 faces screen right.
const HAIR='#c9c9c4';
function dadiHead(o){const {x,y,s=1,turn=.4,tilt=0,smile=0,open=1,gx=0,gy=0,worry=0,lit=1,phone=0,blink=0,spark=0}=o;const sg=turn>=0?1:-1,sq=1-.1*Math.abs(turn);
  const X=(a,d)=>a*sq+turn*d;ctx.save();ctx.translate(x,y);ctx.rotate(tilt);ctx.scale(s,s);
  const bx=-sg*Math.min(112,Math.abs(turn)*215),by=-88;
  shape([[bx-40,by],[bx-28,by-32],[bx,by-42],[bx+29,by-31],[bx+40,by+2],[bx+27,by+33],[bx-2,by+40],[bx-30,by+30]],HAIR);
  for(let i=0;i<4;i++)ink([[bx-30+i*5,by+14-i*6],[bx-6,by-26+i*9],[bx+27-i*4,by-8+i*8]],{w:1.8,a:.6});
  shape([[X(-98,-4),18],[X(-108,-6),-50],[X(-90,-8),-118],[X(-48,-8),-160],[X(0,-8),-170],[X(48,-8),-160],[X(90,-8),-118],[X(108,-6),-50],[X(98,-4),18],[X(0,0),40]],'#b4b6b3');
  // ears
  for(const e of [-1,1]){if(e===sg&&Math.abs(turn)>.3)continue;const q=X(97*e,-10);shape([[q-e*6,-22],[q+e*10,-30],[q+e*19,-12],[q+e*14,14],[q+e*4,34],[q-e*6,26]],SKIN);ink([[q+e*2,-16],[q+e*11,-10],[q+e*6,10]],{w:1.8,a:.7});blob(q+e*5,35,7,7,'#f0c860',1);ink([[q+e*1,35],[q+e*5,31],[q+e*9,35],[q+e*5,39]],{closed:true,w:1.6})}
  const F=[[X(0,4),-132],[X(-56,3),-120],[X(-90,1),-70],[X(-95,1),-8],[X(-89,3),40],[X(-76,6),86],[X(-46,11),130],[X(-14,14),150],[X(14,14),150],[X(46,11),130],[X(76,6),86],[X(89,3),40],[X(95,1),-8],[X(90,1),-70],[X(56,3),-120]];
  wash(F,SKIN,{edge:.18,mott:.34,sh:()=>{
    blob(X(-95*lit,0),30,110,190,'#7a4a3c',.62);blob(X(52*lit,10),20,80,100,'#e2ab78',.55);
    blob(X(0,14),165,95,46,'#7a4a3c',.6);for(const e of [-1,1]){blob(X(38*e,14),-4,44,32,'#8a5440',.45);blob(X(62*e,8),74,26,42,'#7f4c3a',.42,e*.25);blob(X(52*e,12),46-smile*5,30,22,'#cf6f58',.24+.16*Math.max(0,smile))}
    blob(X(6*sg,24),40,20,34,'#dca070',.45)}});
  ink(F,{closed:true,w:3.8});
  // wrinkles
  for(let i=0;i<3;i++)ink([[X(-42+i*5,10),-74+i*10],[X(-18,12),-79+i*10-worry*4],[X(16,12),-77+i*10-worry*4],[X(42-i*5,10),-72+i*10]],{w:1.7,a:.42});
  for(const e of [-1,1]){const m=e*30;
    ink([[X(20*e,19),50],[X(35*e,16),68],[X((43+4*smile)*e,14),93-5*smile]],{w:2.4,a:.52+.3*Math.max(0,smile)});
    ink([[X(47*e,13),100],[X(45*e,13),116],[X(38*e,13),126]],{w:1.8,a:.5});
    if(!(e===sg&&Math.abs(turn)>.6))for(let i=0;i<3;i++)ink([[X(74*e,6),-4+i*7],[X(88*e,4),-12+i*12-smile*2]],{w:1.6,a:.55});
    ink([[X(24*e,15),22],[X(38*e,14),29],[X(56*e,12),22]],{w:1.8,a:.55});ink([[X(66*e,8),56],[X(70*e,7),76],[X(62*e,8),98]],{w:1.6,a:.38})}
  ink([[X(-16,15),127],[X(0,16),122],[X(16,15),127]],{w:1.8,a:.5});
  // eyes
  const op=open*(1-blink),low=9-6*Math.max(0,smile);
  for(const e of [-1,1]){const cx=X(38*e,14),k=e===sg?1-.12*Math.abs(turn):1;const up=[[cx-20*k,3],[cx-9*k,3-12*op],[cx+7*k,3-13*op],[cx+20*k,2+(e>0?2:0)]],lo=[[cx+20*k,3],[cx+7*k,3+(low)*Math.max(.25,op)],[cx-8*k,3+low*Math.max(.25,op)],[cx-20*k,3]];
    if(op>.12){const eye=spl(up,false).concat(spl(lo,false));wash(eye,'#f1e6d4',{raw:true,edge:.12,mott:.2,off:0});ctx.save();trace(eye,true);ctx.clip();const ix=cx+gx*8,iy=1+gy*7;ctx.fillStyle='#4a2c1d';ctx.beginPath();ctx.arc(ix,iy,11.2,0,7);ctx.fill();ctx.fillStyle='#160d0b';ctx.beginPath();ctx.arc(ix,iy,5.6,0,7);ctx.fill();
      ctx.fillStyle='#fffdf0';ctx.beginPath();ctx.arc(ix+3.2*lit,iy-3.6,2.7+spark*1.3,0,7);ctx.fill();if(spark>.05){ctx.globalAlpha*=spark;ctx.beginPath();ctx.arc(ix-3.5,iy+3.2,1.7,0,7);ctx.fill()}ctx.restore()}
    ink(up,{w:3.6});ink(lo,{w:1.8,a:.7});ink([[cx-21*k,-7+worry*(e>0?-3:3)],[cx,-17],[cx+21*k,-7+worry*(e>0?3:-3)]],{w:1.8,a:.6});
    const iy=-38-worry*9-smile*2,oy=-34+worry*3;for(let i=0;i<3;i++)ink([[X(18*e,16),iy+i*2.6],[X(38*e,14),-45+i*2.6-smile*3],[X(62*e,9),oy+i*2]],{w:2.6,c:i===1?'#8d8c88':'#cfcfca',a:.9,dbl:false})}
  // nose, mouth
  ink([[X(6*sg,15),-8],[X(8*sg,22),18],[X(14*sg,29),40],[X(13*sg,30),53],[X(3*sg,28),59],[X(-6*sg,26),57]],{w:3});
  ink([[X(-15*sg,22),41],[X(-22*sg,21),50],[X(-15*sg,22),58]],{w:2.4});ink([[X(-9*sg,24),58],[X(-13*sg,23),55]],{w:3});if(Math.abs(turn)<.7)ink([[X(20*sg,23),44],[X(24*sg,22),51],[X(18*sg,23),58]],{w:2.2,a:.8});
  const mw=27+8*Math.max(0,smile),my=94,cy=my-(smile>0?9:5)*smile,md=my+(smile>0?4:1.5)*smile;
  const lip=[[X(-mw,14),cy],[X(-10,18),md-7],[X(0,19),md-5],[X(10,18),md-7],[X(mw,14),cy],[X(12,18),md+10],[X(-12,18),md+10]];wash(lip,'#a65a4e',{a:.7,edge:.2});
  ink([[X(-mw-3,13),cy-1.5*smile],[X(-12,18),md+.5],[X(12,18),md+.5],[X(mw+3,13),cy-1.5*smile]],{w:3.2});ink([[X(-12,17),md+12],[X(0,18),md+14],[X(12,17),md+12]],{w:1.8,a:.55});
  for(let i=-2;i<=2;i++)ink([[X(i*9,18),md-15],[X(i*8,18),md-9]],{w:1.3,a:.35,dbl:false});
  // hair front with centre part
  const hp=X(0,10);for(const e of [-1,1]){const h=[[hp,-168],[X(50*e,-6),-160],[X(93*e,-8),-118],[X(110*e,-7),-52],[X(100*e,-5),8],[X(90*e,-1),-22],[X(82*e,2),-58],[X(54*e,5),-90],[hp,-112]];shape(h,HAIR,{w:3.2});
    for(let i=0;i<7;i++){const q=i/6;ink([[hp+e*2,-118-q*42],[X((38+q*14)*e,2),-102-q*50],[X((76+q*18)*e,-3),-74-q*34],[X((92+q*13)*e,-6),-26-q*16]],{w:1.7,a:.5,c:i%3===1?'#f3f1e8':'#56585a',dbl:false})}}
  ink([[X(-92,-4),-10],[X(-99,-4),16],[X(-93,-4),36]],{w:1.4,a:.6});ink([[X(30,6),-120],[X(40,8),-104],[X(36,9),-92]],{w:1.3,a:.5,c:'#8d8c88'});
  // spectacles
  for(const e of [-1,1]){const cx=X(39*e,17),rx=33*(e===sg?1-.12*Math.abs(turn):1),c=[];for(let i=0;i<14;i++)c.push([cx+Math.cos(i*PI/7)*rx,1+Math.sin(i*PI/7)*33]);ctx.save();trace(spl(c,true),true);ctx.clip();ctx.fillStyle='rgba(235,245,235,.10)';ctx.fillRect(-200,-100,400,200);if(phone>0){ctx.globalAlpha*=phone*.3;ctx.fillStyle='#bfe9f2';ctx.beginPath();ctx.moveTo(cx-15,16);ctx.lineTo(cx+7,18);ctx.lineTo(cx+5,30);ctx.lineTo(cx-13,28);ctx.fill()}ctx.restore();
    ink(c,{closed:true,w:4.2,c:'#3a2a20'});ink([[cx+lit*24,-11],[cx+lit*20,-19],[cx+lit*12,-25]],{w:3,c:'#fff6da',a:.85});}
  ink([[X(-7,20),-4],[X(0,22),-10],[X(7,20),-4]],{w:4,c:'#3a2a20'});ink([[X(-72*sg,14),-5],[X(-96*sg,-8),-13]],{w:3.8,c:'#3a2a20'});
  ctx.restore()}
// The grandson: used in the photograph (sepia) and as faint golden lines in her imagination.
function boy(o){const {x,y,s=1,mode='photo'}=o;ctx.save();ctx.translate(x,y);ctx.scale(s,s);const L=mode==='line',c=L?'#ffdf97':'#4a382c';const S=(p,f,q={})=>L?ink(p,{closed:true,w:3,c}):shape(p,f,{ic:c,w:3,...q});const I=(p,q={})=>ink(p,{c,...q});
  const sw=[[-40,92],[-92,112],[-122,150],[-138,260],[138,260],[122,150],[92,112],[40,92],[0,108]];if(L){const d=spl(sw,true);ctx.save();ctx.globalAlpha*=.8;trace(d,true);ctx.clip();ctx.fillStyle='#6a1a26';ctx.fillRect(-150,80,300,200);knit(quad([-140,92],[140,92],[140,262],[-140,262],26,16),26,16,{size:11,o:0});ctx.restore()}S(sw,'#b8a582');
  if(L){I([[-92,150],[-98,205],[-94,258]],{w:2.6});I([[92,150],[98,205],[94,258]],{w:2.6});I([[-46,96],[-20,122],[20,122],[46,96]],{w:4})}else{I([[-36,94],[-14,128],[0,112],[14,128],[36,94]],{w:2.6});I([[0,114],[0,258]],{w:2});for(const k of [150,190,230])I([[4,k],[8,k+3]],{w:4})}
  if(!L)S([[-24,62],[-26,98],[0,110],[26,98],[24,62]],'#a98d69');
  S([[-72,0],[-80,-14],[-84,6],[-74,26]],'#b0926c');S([[72,0],[80,-14],[84,6],[74,26]],'#b0926c');
  S([[0,-80],[-50,-66],[-72,-18],[-68,30],[-42,70],[0,86],[42,70],[68,30],[72,-18],[50,-66]],'#c4a67d');
  S([[-74,-6],[-84,-52],[-54,-96],[-6,-108],[48,-98],[82,-56],[74,-6],[62,-42],[34,-58],[18,-44],[-6,-62],[-30,-44],[-52,-46],[-64,-26]],'#4b3a2e');
  for(const e of [-1,1]){if(L)I([[28*e-11,2],[28*e,-6],[28*e+11,2]],{w:3});else{ctx.fillStyle='#30231c';ctx.beginPath();ctx.ellipse(28*e,0,7,9,0,0,7);ctx.fill();ctx.fillStyle='#fff5dc';ctx.beginPath();ctx.arc(28*e+2.4,-3,2.4,0,7);ctx.fill();I([[28*e-12,-3],[28*e,-12],[28*e+12,-3]],{w:2.6})}I([[28*e-13,-22],[28*e,-27],[28*e+13,-22]],{w:3.4})}
  I([[-4,18],[5,24],[-2,28]],{w:2.2});if(!L)wash([[-26,42],[0,48],[26,42],[14,60],[-14,60]],'#f0e3c4',{edge:.1});I([[-28,40],[-14,48],[14,48],[28,40]],{w:3});I([[-20,52],[0,63],[20,52]],{w:2.4});ctx.restore()}
// The unfinished child's sweater laid flat. Origin = neck centre, ~300 wide, 350 tall.
function sweater(o={}){const {sl=[-.0,0],needleOn=true,yarnTo=null,sway=0}=o;
  const sleeve=(e,frac)=>{const A=[118*e,18],B=[116*e,120],k=(sl[e<0?0:1]),C=[(196+k*20)*e+sway,300],D=[(140+k*20)*e+sway,318];const c2=mix(A,C,frac),d2=mix(B,D,frac);
    const P=e<0?[c2,d2]:[d2,c2];const m=e<0?quad(A,B,D,C,8,26):0;knitQuad(A,B,d2,c2,8,Math.round(26*frac),{size:11,rib:frac===1?4:0,o:9,w:3});return[c2,d2]};
  sleeve(-1,1);const [c,d]=sleeve(1,.56);
  if(needleOn){ctx.save();const dx=c[0]-d[0],dy=c[1]-d[1];for(let i=0;i<=6;i++){const q=mix(d,c,i/6);yarn([[q[0]-4,q[1]-6],[q[0]+1,q[1]+9],[q[0]+6,q[1]-6]],3.2)}needle([d[0]-dx*1.25,d[1]-dy*1.25+4],[c[0]+dx*1.15,c[1]+dy*1.15+4],7);ctx.restore();if(yarnTo)yarn([[c[0],c[1]+4],...yarnTo],4)}
  const out=[[-50,-4],[-120,16],[-126,60],[-119,120],[-122,240],[-124,350],[0,356],[124,350],[122,240],[119,120],[126,60],[120,16],[50,-4],[32,24],[0,34],[-32,24]];const dns=spl(out,true);
  ctx.save();trace(dns,true);ctx.clip();ctx.fillStyle='#4d0f1a';ctx.fillRect(-200,-40,400,440);knit(quad([-128,-6],[128,-6],[126,354],[-126,354],24,34),24,34,{size:11,rib:4,o:0});ctx.restore();ink(dns,{raw:true,closed:true,w:3.4});
  for(let k=0;k<2;k++)ink([[-51+k*5,-4+k*9],[-32,25+k*9],[0,36+k*9],[32,25+k*9],[51-k*5,-4+k*9]],{w:k?2.4:8,c:k?INK:'#5a1420'});
  ink([[-84,130],[-92,200],[-80,290]],{w:2.2,a:.4});ink([[86,150],[78,230],[90,310]],{w:2.2,a:.4})}
const SAREE='#a596b8',BORDER='#3a2f4a',BLOUSE='#5f4c63';
function folds(l,o={}){for(const p of l)ink(p,{w:2.4,a:.55,c:'#463b55',...o})}
