const BG={};
function wall(c='#b09468',key=1){wash([[-300,-900],[2200,-900],[2200,2200],[-300,2200]],c,{raw:true,edge:0,mott:.42,seed:900+key,off:0});
  ctx.save();ctx.globalAlpha*=.8;for(let i=0;i<16;i++)blob(200+hash(i+key*40)*1400,-600+hash(i*3+key*50)*2000,190+hash(i)*180,80+hash(i+9)*110,i%2?'#93977c':'#e6c795',.3,hash(i)*2);ctx.restore();
  for(let i=0;i<5;i++){const x=350+hash(i*7+key)*1000,y=-400+hash(i*11+key)*1000;ink([[x,y],[x+22,y+34],[x+12,y+66],[x+38,y+110]],{w:1.8,a:.3,c:SOFT})}
  for(let i=0;i<7;i++)hatch(350+hash(i*17+key)*1050,-450+hash(i*23+key)*1200,170,70,-.6,7,{a:.13,w:1.6,k:i,c:SOFT})}
function pot(x,y,s,c='#a9773c'){ctx.save();ctx.translate(x,y);ctx.scale(s,s);shape([[-22,-84],[-46,-60],[-54,-30],[-34,-3],[34,-3],[54,-30],[46,-60],[22,-84]],c);shape([[-30,-94],[-32,-84],[0,-80],[32,-84],[30,-94],[0,-98]],c,{w:2.6});ink([[-40,-56],[-44,-32],[-34,-16]],{w:3,c:'#f0cd86',a:.7,dbl:false});ctx.restore()}
function shelf(x,y,w){shape(poly([[x,y],[x+w,y],[x+w,y+20],[x,y+20]]),'#6e4c34',{raw:true});for(const k of [.12,.88])shape(poly([[x+w*k-9,y+20],[x+w*k+9,y+20],[x+w*k,y+54]]),'#5b3d2a',{raw:true,w:2.6})}
function rafters(y,x0=250,x1=1600){shape(poly([[x0,y-500],[x1,y-500],[x1,y],[x0,y]]),'#8a6a42',{raw:true,mott:.6});for(let i=0;i<34;i++)ink([[x0+i*42,y-420],[x0+i*42+16,y-190],[x0+i*42+4,y-4]],{w:3,a:.35,c:SOFT});
  for(let x=x0+110;x<x1;x+=250)shape(poly([[x,y-500],[x+48,y-500],[x+40,y+26],[x+6,y+26]]),'#5e3e2a',{raw:true});shape(poly([[x0,y-14],[x1,y-22],[x1,y+22],[x0,y+30]]),'#6b452f',{raw:true})}
function windowAt(x,y,w,h){shape(poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]),'#5d4636',{raw:true});const q=poly([[x+30,y+30],[x+w-30,y+30],[x+w-30,y+h-30],[x+30,y+h-30]]);wash(q,'#4c8290',{raw:true});blob(x+w*.62,y+h*.38,70,70,'#e6f3e2',.8);ink(q,{raw:true,closed:true});for(let i=1;i<5;i++)ink([[x+30+(w-60)*i/5,y+30],[x+30+(w-60)*i/5,y+h-30]],{w:9,c:'#3a2c25',taper:false})}
function clock(x,y,s,t){ctx.save();ctx.translate(x,y);ctx.scale(s,s);shape(poly([[-62,-70],[0,-108],[62,-70],[62,150],[-62,150]]),'#6b452f',{raw:true});shape(poly([[-44,52],[44,52],[44,138],[-44,138]]),'#3a2a24',{raw:true,w:2.4});
  const a=Math.sin(t*PI*2/1.5)*.26;ink([[0,52],[Math.sin(a)*62,52+Math.cos(a)*62]],{w:3.4,c:'#c39a55'});const c=[];for(let i=0;i<10;i++)c.push([Math.sin(a)*64+Math.cos(i*PI/5)*12,52+Math.cos(a)*64+Math.sin(i*PI/5)*12]);shape(c,'#d0a450',{w:2});
  const f=[];for(let i=0;i<14;i++)f.push([Math.cos(i*PI/7)*46,-14+Math.sin(i*PI/7)*46]);shape(f,'#e6d6b2');for(let i=0;i<12;i++){const q=i*PI/6;ink([[Math.cos(q)*36,-14+Math.sin(q)*36],[Math.cos(q)*41,-14+Math.sin(q)*41]],{w:2.6,dbl:false})}ink([[0,-14],[-15,-32]],{w:4.4});ink([[0,-14],[24,-28]],{w:3});ctx.restore()}
function stool(x,y,w,h){shape(poly([[x-w/2,y],[x+w/2,y],[x+w/2+8,y+22],[x-w/2-8,y+22]]),'#7a5337',{raw:true});for(const k of [-.4,.4])shape(poly([[x+w*k-10,y+22],[x+w*k+10,y+22],[x+w*k*1.12+9,y+h],[x+w*k*1.12-9,y+h]]),'#624029',{raw:true,w:3})}
function cam(z,cx,cy,rot=0){ctx.translate(W/2,H/2);ctx.rotate(rot);ctx.scale(z,z);ctx.translate(-cx,-cy)}
const KP=.75; // knitting period, shared with the sound track

// ---- 1: hands knitting by the lamp ----
function s1(t){const F=flick(t);ctx.save();cam(lerp(.93,1.0,ss(0,3.2,t)),960,lerp(545,560,t/3));wall('#c9ab80',1);
  shape([[-80,560],[300,535],[760,560],[1200,540],[1700,556],[2000,540],[2000,1800],[-80,1800]],'#8a6a5a',{w:2.6});for(let i=0;i<10;i++)ink([[i*210-20,556],[i*215-30,800],[i*220-60,1700]],{w:7,c:i%2?'#c9a86d':'#4f6f6e',a:.4});
  shelf(430,290,1060);lantern(640,292,1.45,t);pot(1130,290,1.35);pot(1320,290,1.0,'#8b7d5c');
  // lap
  shape([[260,1800],[330,1200],[400,900],[620,800],[960,850],[1320,800],[1560,890],[1640,1200],[1700,1800]],SAREE);folds([[[430,1600],[480,1180],[560,980],[700,860]],[[1500,1600],[1450,1180],[1390,980],[1270,860]],[[1560,1120],[1500,980],[1400,880]],[[420,1080],[480,960],[580,880]]]);
  for(const k of [0,13])ink([[344+k,1200],[414+k,905+k],[622+k,806+k],[800,830+k]],{w:k?3:13,c:BORDER});
  const p=(t%KP)/KP,dip=Math.sin(p*2*PI),dip2=Math.sin(p*2*PI+1.2),lift=Math.max(0,Math.sin(p*2*PI-.5));
  const Rtip=[905+dip*20,418+dip2*14],Ltip=[1035-dip*5,432+dip*4];
  const sw=Math.sin(t*2.1)*7;
  // fabric hanging from needles
  const A=[690,668+dip*3],B=[1232,676-dip*4];const cols=34,rows=62;const M=(u,v)=>{const x=u/cols,y=v/rows;const tx=lerp(A[0],B[0],x),ty=478+dip*3+(Math.sqrt((x-.5)*(x-.5)+.0025)-.05)*(x<.5?395:372);const bx=lerp(560,1380,x)+sw*y*1.6,by=1760;return[lerp(tx,bx,y)+Math.sin(x*9+t*1.4)*5*y,lerp(ty,by,y)+Math.sin(x*PI*3)*10*y]};
  const out=[];for(let i=0;i<=cols;i++)out.push(M(i,0));for(let i=1;i<=rows;i++)out.push(M(cols,i));for(let i=cols-1;i>=0;i--)out.push(M(i,rows));for(let i=rows-1;i>0;i--)out.push(M(0,i));
  const strand=()=>{yarn([[Rtip[0]+66,Rtip[1]+50],[1020,455-lift*24],[1130,500-lift*34],[1262,596-lift*34],[1330,650-lift*10],[1420,770+dip*7],[1452,960+dip2*9],[1400,1130],[1378,1215]],8)};
  needle([1470,800-dip*6],Rtip,15);
  ctx.save();trace(out,true);ctx.clip();ctx.fillStyle='#4d0f1a';ctx.fillRect(0,0,2000,1900);knit(M,cols,rows,{size:20,o:-3});
  for(let i=0;i<4;i++){const x=720+i*165;blob(x+sw,1080,50,480,'#2a0509',.38,.06)}ctx.restore();ink(out,{raw:true,closed:true,w:4});
  needle([420,830+dip*3],Ltip,15);
  // live stitches looped over the needle
  for(let i=0;i<=cols;i+=1){const q=M(i,0);yarn([[q[0]-5,q[1]+10],[q[0]-3,q[1]-11],[q[0]+6,q[1]-11],[q[0]+6,q[1]+10]],6)}
  strand();
  ball(1370,1290,92,dip*.05+t*.12);
  // sleeves + hands
  const LH=[520,850+dip*3],RH=[1432,846-dip*7+dip2*3];
  tube([[210,1230],[330,1060],[LH[0]-26,LH[1]+34]],[92,66,42],SKIN);tube([[1740,1240],[1590,1050],[RH[0]+26,RH[1]+30]],[92,66,42],SKIN);
  for(const [a,b] of [[[140,1150],[330,1240]],[[1800,1150],[1610,1240]]])tube([a,b],[70,70],BLOUSE);
  for(const e of [-1,1]){const c=e<0?[LH[0]-46,LH[1]+58]:[RH[0]+48,RH[1]+56];ctx.save();ctx.translate(c[0],c[1]);ctx.rotate(e<0?-.86:-2.28);const r=[];for(let i=0;i<16;i++)r.push([Math.cos(i*PI/8)*15,Math.sin(i*PI/8)*53]);ink(r,{closed:true,w:8,c:'#c39a45'});ink(r,{closed:true,w:1.8});ctx.restore()}
  hand({x:LH[0],y:LH[1],rot:-.78,s:2.15,flip:1,f:[[.02,.28+dip*.05,.3,1],[.35,1.0,.9,.8],[.42,1.1,1,.76],[.5,1.1,1,.76]],th:[-.1,.28,.3]});
  hand({x:RH[0],y:RH[1],rot:PI+.8+dip*.035,s:2.15,flip:-1,f:[[.0-lift*.1,.12+lift*.1,.16+lift*.12,1.04],[.3,1.0,.9,.8],[.42,1.1,1,.76],[.5,1.1,1,.76]],th:[-.05-dip*.08,.3,.35]});
  light([{x:680,y:260,r:1800*F,s:WARM,f:F}],'#34545f');lampOn(640,292,1.45,t,620,.5);ctx.restore()}

// ---- body for the portrait shots ----
function torso(o={}){const {arms=true}=o;
  shape([[-36,96],[-42,170],[-62,214],[0,262],[62,214],[42,170],[36,96]],SKIN_D);ink([[-14,150],[-10,190],[-4,222]],{w:2,a:.5});ink([[16,150],[12,190],[6,222]],{w:2,a:.5});ink([[-34,176],[0,190],[34,176]],{w:1.8,a:.45});
  shape([[-52,196],[-128,222],[-184,284],[-204,420],[-224,1150],[224,1150],[206,420],[186,284],[130,222],[52,196],[30,244],[0,262],[-30,244]],BLOUSE);
  const pal=[[44,192],[126,218],[188,284],[212,430],[240,1160],[-236,1160],[-206,560],[-120,430],[-20,320]];shape(pal,SAREE);
  folds([[[92,212],[40,330],[-70,470],[-170,620]],[[126,226],[90,360],[-10,520],[-110,700]],[[160,262],[140,420],[60,590],[0,740]],[[190,330],[184,480],[140,640],[120,760]]]);
  ink([[48,196],[-16,322],[-112,428],[-192,548]],{w:17,c:BORDER,taper:false});ink([[66,204],[8,330],[-94,446],[-186,574]],{w:3,c:BORDER,taper:false})}
function boyDream(x,y,s,a){ctx.save();ctx.globalAlpha=a;blob(x,y+60,460*s,420*s,'#ffbe5c',.6,0,'screen');boy({x,y,s,mode:'line'});
  for(let i=0;i<16;i++){const q=hash(i*5),r=330+q*150,an=i*.39+T*.12;const px=x+Math.cos(an)*r*s,py=y+50+Math.sin(an)*r*.82*s;blob(px,py,9+q*9,9+q*9,'#ffe9a8',.8*(.5+.5*Math.sin(T*3+i)),0,'screen')}ctx.restore()}

// ---- 2: holding the sweater, imagining him ----
function s2(t){const F=flick(t+3),l=ss(0,.9,t),hug=ss(.9,1.9,t);ctx.save();cam(lerp(.98,1.05,ss(0,3.2,t)),lerp(850,870,t/3),lerp(430,390,t/3));wall('#d3b285',2);
  shelf(350,-120,330);pot(430,-120,.95);pot(570,-120,.8,'#8b7d5c');
  shape(poly([[-60,900],[1980,900],[1980,2000],[-60,2000]]),'#5e4b40',{raw:true});stool(420,790,300,700);lantern(420,795,1.1,t);
  const br=Math.sin(t*2.2)*3;ctx.save();ctx.translate(800,375+br);ctx.scale(1.22,1.22);ctx.rotate(-.02+.025*Math.sin(t*1.3));
  ctx.translate(0,-30);torso();ctx.translate(0,30);
  // far arms behind the sweater
  const sy=lerp(330,258,l);const ex=lerp(250,270,l);
  const hyy=sy+150,E=[238,545];for(const e of [-1,1]){const c=e<0?BLOUSE:SAREE;tube([[158*e,262],[214*e,390],[E[0]*e,E[1]-14]],[40,46,40],c,{from:.3});}
  ctx.save();ctx.translate(0,sy);ctx.rotate(.02*Math.sin(t*1.7));sweater({sl:[.05,.1],sway:Math.sin(t*2)*5,yarnTo:[[236,240],[262,360],[300,480]]});ctx.restore();
  for(const e of [-1,1]){tube([[E[0]*e,E[1]],[210*e,(E[1]+hyy)/2+16],[172*e,hyy+6]],[31,29,21],SKIN,{round:1});tube([[222*e,440],[E[0]*e,E[1]-18]],[45,42],e<0?BLOUSE:SAREE,{from:.4});
    hand({x:158*e,y:hyy-hug*8,rot:e<0?-.62:PI+.62,s:1.02,flip:e<0?1:-1,f:[[.0,.16,.16],[.04,.16,.16],[.08,.18,.18],[.16,.2,.2]],th:[-.62,.16,.1]})}
  const look=ss(.7,1.3,t),sm=ss(.25,1.2,t);
  dadiHead({x:0,y:lerp(4,0,look),s:1,turn:lerp(.36,.46,look),tilt:lerp(.09,-.05,look)+.02*Math.sin(t*1.4),smile:.35+.65*sm,open:lerp(.62,.95,look),gx:lerp(.1,.6,look),gy:lerp(.9,-.7,look),spark:ss(.9,1.6,t),blink:Math.max(0,1-Math.abs(t-.72)/.1),lit:-1});ctx.restore();
  light([{x:450,y:560,r:1750*F,s:WARM,f:F},{x:900,y:420,r:700,s:[[0,80,62,44],[1,0,0,0]]}],'#34545f');lampOn(420,795,1.1,t,560,.5);
  boyDream(1085,-150,1.12,.92*ss(.9,1.7,t)*(1-ss(2.85,3.2,t)*.4));ctx.restore()}

// ---- phone ----
function phone(x,y,s,rot,on,pop,t){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);
  shape(rr(-92,-212,184,426,30),'#5a666c',{raw:true,w:4});ink([[-80,-196],[-84,0],[-78,196]],{w:2,c:'#9fb0b2',a:.6});
  ink([[-22,-196],[22,-196]],{w:5});const sc=rr(-72,-178,144,166,10);shape(sc,on>.05?'#a9cfca':'#39484b',{raw:true,w:3.4,mott:.3,edge:.2});
  if(on>.05){ctx.save();ctx.globalAlpha*=on;blob(0,-95,95,95,'#e8fbf0',.7);const k=pop<1?1.18*Math.sin(pop*PI*.62)/Math.sin(PI*.62*.9):1;ctx.translate(0,-96+Math.sin(t*2)*2);ctx.scale(clamp(k,.01,1.15),clamp(k,.01,1.15));
    shape(poly([[-46,-36],[46,-36],[54,-28],[54,30],[46,38],[-14,38],[-34,58],[-32,38],[-46,38],[-54,30],[-54,-28]]),'#f6eed8',{raw:true,w:3});shape(poly([[-28,-14],[28,-14],[28,22],[-28,22]]),'#e6c98f',{raw:true,w:2.6});ink([[-28,-14],[0,8],[28,-14]],{w:2.8});shape([[56,-44],[66,-34],[56,-24],[46,-34]],'#c0453c',{w:2.4});ctx.restore()}
  shape([[-26,8],[26,8],[32,22],[26,36],[-26,36],[-32,22]],'#66757a',{w:2.6});for(const e of [-1,1])shape([[46*e-15,8],[46*e+15,8],[46*e+16,28],[46*e-14,28]],'#66757a',{w:2.2});
  for(let r=0;r<4;r++)for(let c=-1;c<=1;c++)shape([[c*48-17,56+r*36],[c*48+17,56+r*36],[c*48+18,78+r*36],[c*48-18,78+r*36]],'#c3c5b4',{w:2.2});
  ctx.restore()}

// ---- 3: the message ----
function s3a(t){const F=flick(t+6),on=ss(.28,.42,t),pop=clamp((t-.34)/.32);ctx.save();cam(lerp(1.12,1.2,t/1.5),900,590);
  wash([[-100,-500],[2100,-500],[2100,1700],[-100,1700]],SAREE,{raw:true,mott:.42,edge:0,seed:77});folds([[[460,-400],[540,100],[500,700]],[[640,-400],[600,-160],[640,60]],[[1230,-400],[1180,100],[1260,800]],[[1090,-400],[1110,-200],[1070,40]]],{w:4});
  ctx.save();ctx.translate(1010,960);ctx.rotate(.16);ctx.scale(2.3,2.3);sweater({needleOn:false,sl:[0,0]});ctx.restore();
  const jig=t>.3&&t<.75?Math.sin(t*95)*3.5:0;const px=890+jig,py=520+Math.sin(t*2)*4;
  tube([[330,1290],[540,1060],[700,880]],[125,100,84],SKIN,{edge:.14});
  ctx.save();ctx.translate(px,py);
  // fingers wrap from behind on the right edge, thumb over the front on the left
  for(let i=0;i<4;i++)tube([[120,-20+i*82],[196,-34+i*80],[176,-44+i*78],[146,-46+i*76]],[34,33,29,24],SKIN,{w:3.6});
  phone(0,0,1.95,-.05,on,pop,t);ctx.restore();
  wash([[628,900],[640,770],[664,660],[700,600],[735,640],[742,740],[768,850],[748,925],[690,950]],SKIN,{edge:0,mott:.3});ink([[622,896],[638,780],[660,672]],{w:4});ink([[741,716],[760,790],[770,860],[752,925]],{w:4});
  const th=Math.sin(ss(.9,1.4,t)*PI)*14;tube([[694,740],[712,630],[752,548+th*.4],[812,512+th]],[44,42,36,27],SKIN,{w:3.8,from:.3,edge:.14});ctx.save();ctx.translate(816,511+th);ctx.rotate(-.3);shape([[-16,-17],[14,-16],[24,0],[14,15],[-16,16]],'#e0b394',{w:2,edge:.1});ctx.restore();
  for(const k of [0,9])ink([[728+k,584],[738+k,604],[756+k,612]],{w:2.2,a:.6});
  light([{x:380,y:0,r:1700*F,s:WARM,f:F},{x:890,y:350,r:620,s:[[0,150*on,200*on,190*on],[.4,60*on,90*on,88*on],[1,0,0,0]]}],'#34545f');glow(880,340,430,'#8fe0dc',.3*on);glow(330,-150,800,'#ff9f3a',.35);ctx.restore()}
function s3b(t){const F=flick(t+8),f=ss(.25,1.5,t);ctx.save();cam(lerp(1.0,1.12,ss(0,1.9,t)),lerp(870,880,t/1.8),lerp(600,570,t/1.8));wall('#cbab80',3);rafters(-240);
  windowAt(1030,-130,330,400);
  stool(440,1010,320,900);lantern(440,1015,1.2,t);
  ctx.save();ctx.translate(860,430);ctx.scale(1.62,1.62);ctx.rotate(.02);ctx.translate(0,Math.sin(t*2)*1.6+f*5);ctx.translate(0,-32);torso();ctx.translate(0,32);
  dadiHead({x:0,y:0,turn:.38,tilt:.09+f*.045,smile:lerp(.85,-.5,f),open:lerp(.72,.55,f),gx:.32,gy:.9,worry:f*.9,spark:.5*(1-f),phone:1,lit:-1,blink:Math.max(0,1-Math.abs(t-1.05)/.12)});
  // sleeve, forearm and the back of the phone
  tube([[-150,250],[-190,350],[-160,450]],[40,48,44],BLOUSE,{from:.3});tube([[-150,470],[-40,430],[60,350]],[36,32,24],SKIN);
  ctx.save();ctx.translate(116,262);ctx.rotate(.16);shape(rr(-50,-96,100,200,16),'#5a666c',{raw:true});shape(rr(-13,-80,26,26,8),'#2b3336',{raw:true,w:2.4});for(const k of [-8,0,8])ink([[-16,70+k],[16,70+k]],{w:2,a:.5});ink([[-40,-80],[-42,0],[-38,84]],{w:2.4,c:'#a9c4c4',a:.7});ctx.restore();
  hand({x:58,y:350,rot:-.62,s:1.02,flip:1,f:[[.25,.5,.55,.86],[.35,.5,.6,.86],[.4,.6,.6,.84],[.45,.6,.6,.8]],th:[-.85,-.1,.1],order:[3,2,1,0]});ctx.restore();
  light([{x:460,y:760,r:1750*F,s:WARM,f:F*lerp(1,.84,f)},{x:980,y:560,r:620,s:[[0,64,84,82],[1,0,0,0]]}],'#34545f');lampOn(440,1015,1.2,t,560,.46);glow(1030,850,420,'#8fe0dc',.18);ctx.restore()}

// ---- 4: the call, and the empty doorway ----
function s4(t){const F=flick(t+9),low=ss(1.35,2.05,t),lk=ss(1.9,2.5,t);ctx.save();cam(lerp(1.03,1.12,ss(0,3.2,t)),lerp(925,945,t/3),lerp(520,500,t/3));wall('#d3b285',4);rafters(-250);
  shape(poly([[-60,880],[1980,880],[1980,2000],[-60,2000]]),'#6d5645',{raw:true,mott:.42});for(let i=0;i<9;i++)ink([[i*240-90,900+(i%3)*60],[i*240+40,908+(i%3)*62],[i*240+130,902+(i%3)*60]],{w:2,a:.3});
  // doorway: moonlit and empty
  const DR=()=>{ctx.translate(925,882);ctx.scale(1.2,1.2);ctx.translate(-1290,-882)};ctx.save();DR();
  shape(poly([[1290,190],[1690,190],[1690,882],[1290,882]]),'#5c3f2c',{raw:true});const D=poly([[1330,232],[1650,232],[1650,882],[1330,882]]);
  ctx.save();trace(D,true);ctx.clip();wash(D,'#48808e',{raw:true,mott:.42});blob(1560,330,190,190,'#d9f0e4',.75);{const m=[];for(let i=0;i<12;i++)m.push([1560+Math.cos(i*PI/6)*33,330+Math.sin(i*PI/6)*33]);shape(m,'#f3efd6',{w:2,ic:'#5d7f84'})}
  shape([[1280,700],[1400,672],[1520,688],[1700,660],[1700,900],[1280,900]],'#2f5a5c',{w:2.6});shape([[1440,900],[1478,780],[1496,690],[1512,690],[1546,780],[1620,900]],'#8fb0a2',{w:2.2});tube([[1384,740],[1378,600],[1392,480]],[13,10,7],'#2c4a48');
  for(let i=0;i<7;i++){const a=-2.9+i*.45,sw=Math.sin(t*1.5+i)*5;ink([[1392,480],[1392+Math.cos(a)*50,480+Math.sin(a)*46],[1392+Math.cos(a)*96+sw,480+Math.sin(a)*52+44]],{w:9,c:'#264644'})}ctx.restore();ink(D,{raw:true,closed:true,w:4});
  shape(poly([[1650,232],[1770,180],[1770,960],[1650,882]]),'#74492f',{raw:true});for(const k of [1690,1730])ink([[k,232-(k-1650)*.42],[k,890+(k-1650)*.6]],{w:2.6,a:.6});ink([[1672,560],[1684,575],[1672,590]],{w:5,c:'#c39a45'});
  ctx.restore();clock(790,10,1.12,t);shelf(425,70,250);pot(500,70,.8);pot(608,70,.66,'#8b7d5c');
  // bed
  for(const x of [205,930])shape(poly([[x-17,620],[x+17,620],[x+14,985],[x-14,985]]),'#6b452f',{raw:true});
  shape(poly([[190,738],[950,738],[950,778],[190,778]]),'#7d5539',{raw:true});for(let i=0;i<19;i++)ink([[210+i*39,778],[230+i*39,800],[250+i*39,778]],{w:2.6,c:'#c8b283'});
  shape([[196,742],[210,692],[400,682],[700,688],[935,694],[948,744],[930,800],[780,776],[620,806],[420,780],[230,802]],'#8b6a58');for(let i=0;i<8;i++)ink([[260+i*88,700],[250+i*88,770]],{w:4,c:i%2?'#c9a86d':'#4f6f6e',a:.6});
  shape([[210,690],[222,626],[300,606],[372,628],[382,684],[300,702]],'#cfc4a4');ink([[240,640],[262,662],[250,684]],{w:2,a:.45});
  // Dadi seated side-on, back bent
  const br=Math.sin(t*2)*2,HX=632+lk*8,HY=378+low*12+br;
  shape([[545,975],[590,948],[660,948],[694,966],[690,986],[560,988]],SKIN_D,{w:2.8});shape([[690,980],[720,944],[778,944],[826,964],[828,984],[700,990]],SKIN,{w:2.8});
  shape([[470,720],[482,646],[560,622],[690,634],[790,664],[826,712],[818,820],[838,948],[760,966],[640,960],[590,940],[600,820],[560,768]],SAREE);folds([[[800,700],[770,800],[790,950]],[[760,690],[716,810],[730,958]],[[700,690],[660,810],[670,956]],[[620,700],[618,800],[626,930]]]);ink([[592,932],[650,950],[760,956],[838,938]],{w:12,c:BORDER});
  shape([[566,478],[512,498],[476,560],[462,650],[472,730],[640,734],[676,650],[668,560],[640,494]],BLOUSE);
  shape([[584,476],[520,494],[480,556],[462,650],[468,744],[560,760],[606,690],[650,600],[648,520]],SAREE);folds([[[570,490],[520,580],[500,730]],[[600,496],[560,600],[530,740]]]);ink([[618,486],[652,530],[650,604],[606,694],[560,762]],{w:11,c:BORDER});
  shape([[590,430],[582,486],[618,512],[652,494],[650,440]],SKIN_D,{w:2.8});
  // sweater in her lap
  ctx.save();ctx.translate(704,628);ctx.rotate(.12);knitQuad([-70,-16],[78,-8],[104,96],[-46,88],16,11,{size:9,o:0,w:3,bow:-8});needle([-58,-34],[96,-18],6);ctx.restore();
  yarn([[790,640],[846,700],[860,800],[880,930],[960,966]],4);ball(985,952,36,.4);
  lantern(575,1200,.95,t);
  dadiHead({x:HX,y:HY,s:.62,turn:lerp(.58,.78,lk),tilt:lerp(.06,.0,lk)+low*.1*(1-lk),smile:lerp(-.05,-.7,ss(.5,2,t)),open:lerp(.7,.92,lk),gx:lerp(.1,.75,lk),gy:lerp(.4,0,lk)+low*(1-lk)*.5,worry:.55+.45*low,lit:-1,blink:Math.max(0,1-Math.abs(t-.95)/.12,1-Math.abs(t-1.75)/.12)});
  const el=mix([540,650],[566,672],low),wr=mix([560,466+br],[694,640],low);
  tube([el,mix([556,560],[630,668],low),wr],[24,21,15],SKIN,{round:1});tube([[552,524],mix([524,590],[534,604],low),mix(el,[540,640],.3)],[30,33,30],BLOUSE,{round:1});
  ctx.save();const pp=mix([571,392+br],[742,618],low);ctx.translate(pp[0],pp[1]);ctx.rotate(lerp(.2,1.25,low));shape([[-17,-46],[15,-46],[18,44],[-18,46]],'#4b5358',{w:2.8});if(low>.2)blob(0,-14,14,18,'#a9cfca',.6*(1-ss(2.1,2.5,t)));ctx.restore();
  hand({x:wr[0],y:wr[1],rot:lerp(-1.5,-.22,low),s:.62,flip:lerp(1,1,low),f:[[.3,.7,.7,.62],[.35,.7,.7,.62],[.4,.7,.7,.6],[.45,.7,.7,.6]],th:[-.4,.1,.1]});
  light([{x:540,y:800,r:1350*F,s:WARM,f:F},{x:600,y:500,r:560,s:[[0,70,52,34],[1,0,0,0]]},{x:1170,y:460,r:760,s:[[0,120,170,172],[.4,84,124,130],[1,0,0,0]]}],'#31505b');
  ctx.save();DR();ctx.globalCompositeOperation='screen';ctx.globalAlpha=.24;const g=ctx.createLinearGradient(1400,880,1150,1080);g.addColorStop(0,'#bfeaf0');g.addColorStop(1,'#bfeaf000');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(1335,884);ctx.lineTo(1650,884);ctx.lineTo(1430,1150);ctx.lineTo(960,1150);ctx.fill();ctx.restore();
  lampOn(575,1200,.95,t,480,.5);glow(1250,240,380,'#bfe6e2',.26);ctx.restore()}

function frame(x,y,s,rot){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);shape(poly([[-150,-190],[150,-190],[150,190],[-150,190]]),'#6b452f',{raw:true,w:4});shape(poly([[-126,-166],[126,-166],[126,166],[-126,166]]),'#d9c79c',{raw:true,w:3});
  const q=poly([[-108,-148],[108,-148],[108,148],[-108,148]]);ctx.save();trace(q,true);ctx.clip();wash(q,'#a9946c',{raw:true,mott:.42});blob(0,-20,130,150,'#dcc99c',.7);boy({x:0,y:-22,s:.86});ctx.restore();ink(q,{raw:true,closed:true,w:2.4});
  for(const e of [[-138,-178],[138,-178],[-138,178],[138,178]])ink([[e[0]-7,e[1]],[e[0]+7,e[1]]],{w:3,c:'#c39a55'});ctx.save();ctx.globalAlpha*=.16;ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-126,-60);ctx.lineTo(-20,-166);ctx.lineTo(40,-166);ctx.lineTo(-126,20);ctx.fill();ctx.restore();ctx.restore()}
function folded(w,h,o={}){const {sk=36}=o;const e=h*.17;// soft folded stack: two rolled edges under the top face
  for(const k of [1,0]){const y=-6+k*e*.86,p=rr(-4+k*-5,y,w+8+k*10,e,e*.48);shape(p,k?'#5c1521':'#6d1a27',{raw:true,w:o.w??3.6});ctx.save();trace(p,true);ctx.clip();for(let i=1;i<w/13;i++)ink([[i*13-3,y+3],[i*13+1,y+e*.5],[i*13-3,y+e-3]],{w:3,c:i%2?'#8f2c38':'#3a0b14',a:.55,dbl:false});ctx.restore()}
  knitQuad([sk,-h],[w-sk,-h],[w,4],[0,4],26,20,{size:w/26*.95,o:0,bow:6,soft:h*.07})}
function quilt(y,c='#8b6a58'){shape([[-100,y],[500,y-22],[1100,y-8],[1700,y-24],[2050,y],[2050,2100],[-100,2100]],c,{mott:.42});for(let i=0;i<12;i++)ink([[i*190-60,y],[i*190-130-(960-i*190)*.12,y+230],[i*190-190-(960-i*190)*.42,1900]],{w:9,c:i%2?'#c9a86d':'#4f6f6e',a:.5});for(let k=0;k<9;k++)ink([[-50,y+70+k*105],[900,y+82+k*108],[1980,y+66+k*105]],{w:3,c:'#d8c79c',a:.4})}
// ---- 5a: folding it away ----
function s5a(t){const F=flick(t+12),fo=ss(.05,.6,t),mv=ss(.62,1.08,t),up=ss(1.0,1.4,t);ctx.save();cam(lerp(1.03,1.1,t/1.6),lerp(800,812,t/1.6),540);wall('#cbab80',5);rafters(-250);windowAt(930,-150,340,330);
  ctx.save();ctx.translate(560,350+up*4);ctx.scale(1.22,1.22);ctx.rotate(.05);ctx.translate(0,-30);torso();ctx.translate(0,30);
  dadiHead({x:6,y:0,turn:.55,tilt:lerp(.17,.09,up),smile:lerp(-.35,.1,up),open:lerp(.5,.72,up),gx:lerp(.45,.8,up),gy:lerp(1,.2,up),worry:.9,spark:up,lit:1});ctx.restore();
  stool(1130,660,340,300);frame(1130,485,.93,.03);quilt(800);
  shape([[1000,866],[986,770],[1050,700],[1220,676],[1400,694],[1466,756],[1460,862],[1230,890]],'#e2d6b4');ink([[1040,760],[1092,784],[1076,828]],{w:2.6,a:.5});ink([[1420,752],[1374,788],[1390,830]],{w:2.6,a:.5});
  const sx=lerp(540,640,mv),sy=lerp(985,985,mv)-Math.sin(mv*PI)*30;ctx.save();ctx.translate(sx,sy);folded(330,150);
  if(fo<1){const m=lerp(-330,-24,fo),lf=Math.sin(fo*PI)*70;knitQuad([30,m-lf],[300,m-lf],[296,-146],[34,-146],22,Math.max(3,Math.round(Math.abs(m-lf+146)/11)),{size:12,o:4,soft:6})}
  needle([40,-128],[330,-62],8);ctx.restore();yarn([[sx+320,sy-20],[sx+420,sy+30],[sx+390,sy+70],[sx+520,sy+90]],5);
  const lf=Math.sin(fo*PI)*70,yy=lerp(-300,-60,fo)-lf,bk=up*20;const L=[sx+18-bk,sy+yy],R=[sx+312,sy+yy-14];
  const EL=[392+mv*40,900],ER=[Math.max(790,R[0]+34),735+fo*75];
  tube([EL,mix(EL,L,.5),L],[33,30,23],SKIN,{round:1});tube([[402,690],[372+mv*40,800],[EL[0]-2,EL[1]-14]],[46,50,42],BLOUSE,{from:.12});
  tube([ER,mix(ER,R,.5),R],[31,28,23],SKIN,{round:1});tube([[728,640],[lerp(728,ER[0],.66),lerp(640,ER[1],.42)],[ER[0],ER[1]-10]],[44,46,38],SAREE,{from:.3});
  hand({x:L[0],y:L[1],rot:-.02,s:1.12,flip:1,f:RELAX,th:[-.62,.16,.1]});hand({x:R[0],y:R[1],rot:PI-.35,s:1.12,flip:-1,f:RELAX,th:[-.62,.16,.1]});
  light([{x:1000,y:620,r:1700*F,s:WARM,f:F}],'#34545f');glow(1330,700,620*F,'#ff9f3a',.42);ctx.restore()}
// ---- 5b: the sweater beside his photograph ----
function s5b(t){const F=flick(t+15);ctx.save();cam(lerp(1.0,1.08,ss(0,1.15,t)),880,lerp(665,640,ss(0,1.15,t)));wall('#c4a67b',6);
  quilt(640);shape([[-120,760],[-90,520],[120,430],[560,400],[900,440],[985,540],[960,730],[600,800],[100,810]],'#e2d6b4');ink([[40,560],[130,620],[110,700]],{w:3.4,a:.45});ink([[900,520],[830,590],[850,680]],{w:3.4,a:.45});ink([[300,430],[380,470],[480,450]],{w:3,a:.35});
  blob(960,800,400,60,'#1d1518',.5);frame(915,425,1.9,.035);
  blob(870,1195,500,60,'#1d1518',.5);ctx.save();ctx.translate(490,1105);folded(760,330,{sk:70});
  // the sleeve that is still on the needles
  {const p=poly([[104,-292],[346,-306],[448,-74],[234,-52]]);ctx.save();ctx.globalAlpha=.42;ctx.fillStyle='#1c0408';trace(p,true);ctx.fill();ctx.restore()}
  const sl=knitQuad([90,-300],[330,-318],[430,-88],[220,-66],12,17,{size:20,o:2,w:4});for(let i=0;i<=12;i++){const q=sl(i,17);yarn([[q[0]-7,q[1]-8],[q[0],q[1]+15],[q[0]+8,q[1]-8]],7)}needle([130,-54],[560,-100],15);needle([545,-290],[640,-40],15);ctx.restore();
  yarn([[918,1029],[985,1110],[1010,1230],[930,1320],[960,1400],[1080,1390],[1150,1350]],9);ball(1215,1330,88,.5);
  light([{x:760,y:420,r:1900*F,s:WARM,f:F}],'#34545f');glow(380,-60,860*F,'#ff9f3a',.42);glow(915,425,400,'#ffc878',.16);ctx.restore()}

const CUTS=[[0,s1],[3,s2],[6,s3a],[7.35,s3b],[9,s4],[12,s5a],[13.45,s5b]],XF=.25;
let CV;function boot(){CV=mk(W,H);document.body.appendChild(CV);ctx=CV.getContext('2d');ctx.lineJoin='round';initTex()}
function draw(T0){T=T0;BOIL=Math.floor(T*8)%4*57;let i=CUTS.length-1;while(CUTS[i][0]>T)i--;
  const one=k=>{SEED=1000*(k+1);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#223b40';ctx.fillRect(0,0,W,H);CUTS[k][1](T-CUTS[k][0]);finish()};
  const nx=CUTS[i][0]+0,a=i>0&&T-nx<XF?ss(0,XF,T-nx+.04):1;
  if(a<1){one(i-1);const keep=mk(W,H);keep.getContext('2d').drawImage(CV,0,0);one(i);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1-a;ctx.drawImage(keep,0,0);ctx.globalAlpha=1}else one(i);
  const fi=.45*(1-ss(0,.35,T));if(fi>0){ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=fi;ctx.fillStyle='#0c1a1e';ctx.fillRect(0,0,W,H);ctx.globalAlpha=1}}
