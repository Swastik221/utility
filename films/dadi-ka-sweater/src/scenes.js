const BG={};
function wall(c='#b09468',key=1){wash([[-200,-200],[W+200,-200],[W+200,H+200],[-200,H+200]],c,{raw:true,edge:0,mott:.95,seed:900+key,off:0});
  ctx.save();ctx.globalAlpha*=.8;for(let i=0;i<9;i++)blob(hash(i+key*40)*W,hash(i*3+key*50)*H,190+hash(i)*180,80+hash(i+9)*110,i%2?'#7f8d7c':'#c7a878',.22,hash(i)*2);ctx.restore();
  for(let i=0;i<5;i++){const x=hash(i*7+key)*W,y=hash(i*11+key)*700;ink([[x,y],[x+22,y+34],[x+12,y+66],[x+38,y+110]],{w:1.8,a:.3,c:SOFT})}
  for(let i=0;i<7;i++)hatch(hash(i*17+key)*W,hash(i*23+key)*H*.8,170,70,-.6,7,{a:.13,w:1.6,k:i,c:SOFT})}
function pot(x,y,s,c='#a9773c'){ctx.save();ctx.translate(x,y);ctx.scale(s,s);shape([[-22,-84],[-46,-60],[-54,-30],[-34,-3],[34,-3],[54,-30],[46,-60],[22,-84]],c);shape([[-30,-94],[-32,-84],[0,-80],[32,-84],[30,-94],[0,-98]],c,{w:2.6});ink([[-40,-56],[-44,-32],[-34,-16]],{w:3,c:'#f0cd86',a:.7,dbl:false});ctx.restore()}
function shelf(x,y,w){shape(poly([[x,y],[x+w,y],[x+w,y+20],[x,y+20]]),'#6e4c34',{raw:true});for(const k of [.12,.88])shape(poly([[x+w*k-9,y+20],[x+w*k+9,y+20],[x+w*k,y+54]]),'#5b3d2a',{raw:true,w:2.6})}
function clock(x,y,s,t){ctx.save();ctx.translate(x,y);ctx.scale(s,s);shape(poly([[-62,-70],[0,-108],[62,-70],[62,150],[-62,150]]),'#6b452f',{raw:true});shape(poly([[-44,52],[44,52],[44,138],[-44,138]]),'#3a2a24',{raw:true,w:2.4});
  const a=Math.sin(t*PI*2)*.26;ink([[0,52],[Math.sin(a)*62,52+Math.cos(a)*62]],{w:3.4,c:'#c39a55'});const c=[];for(let i=0;i<10;i++)c.push([Math.sin(a)*64+Math.cos(i*PI/5)*12,52+Math.cos(a)*64+Math.sin(i*PI/5)*12]);shape(c,'#d0a450',{w:2});
  const f=[];for(let i=0;i<14;i++)f.push([Math.cos(i*PI/7)*46,-14+Math.sin(i*PI/7)*46]);shape(f,'#e6d6b2');for(let i=0;i<12;i++){const q=i*PI/6;ink([[Math.cos(q)*36,-14+Math.sin(q)*36],[Math.cos(q)*41,-14+Math.sin(q)*41]],{w:2.6,dbl:false})}ink([[0,-14],[-15,-32]],{w:4.4});ink([[0,-14],[24,-28]],{w:3});ctx.restore()}
function stool(x,y,w,h){shape(poly([[x-w/2,y],[x+w/2,y],[x+w/2+8,y+22],[x-w/2-8,y+22]]),'#7a5337',{raw:true});for(const k of [-.4,.4])shape(poly([[x+w*k-10,y+22],[x+w*k+10,y+22],[x+w*k*1.12+9,y+h],[x+w*k*1.12-9,y+h]]),'#624029',{raw:true,w:3})}
function cam(z,cx,cy,rot=0){ctx.translate(W/2,H/2);ctx.rotate(rot);ctx.scale(z,z);ctx.translate(-cx,-cy)}
const KP=.86; // knitting period, shared with the sound track

// ---- 1: hands knitting by the lamp ----
function s1(t){const F=flick(t);ctx.save();cam(lerp(1.0,1.07,ss(0,3.2,t)),960,lerp(540,565,t/3));wall('#8d8468',1);
  shape([[-80,560],[300,535],[760,560],[1200,540],[1700,556],[2000,540],[2000,1200],[-80,1200]],'#6b5a55',{w:2.6});
  stool(250,640,430,520);lantern(250,645,1.42,t);
  // lap
  shape([[330,1200],[400,900],[620,800],[960,850],[1320,800],[1560,890],[1640,1200]],SAREE);folds([[[460,1180],[560,980],[700,860]],[[1480,1180],[1390,980],[1270,860]],[[1560,1120],[1500,980],[1400,880]],[[420,1080],[480,960],[580,880]]]);
  for(const k of [0,13])ink([[344+k,1200],[414+k,905+k],[622+k,806+k],[800,830+k]],{w:k?3:13,c:BORDER});
  const p=(t%KP)/KP,dip=Math.sin(p*2*PI),dip2=Math.sin(p*2*PI+1.2),lift=Math.max(0,Math.sin(p*2*PI-.5));
  const Rtip=[905+dip*20,418+dip2*14],Ltip=[1035-dip*5,432+dip*4];
  const sw=Math.sin(t*2.1)*7;
  // fabric hanging from needles
  const A=[690,668+dip*3],B=[1232,676-dip*4];const cols=34,rows=36;const M=(u,v)=>{const x=u/cols,y=v/rows;const top=-150*Math.pow(Math.sin(PI*x),1)*.72;const tx=lerp(A[0],B[0],x),ty=lerp(A[1],B[1],x)+top;const bx=lerp(610,1330,x)+sw*y,by=1190;return[lerp(tx,bx,y)+Math.sin(x*9+t*1.4)*5*y,lerp(ty,by,y)+Math.sin(x*PI*3)*10*y]};
  const out=[];for(let i=0;i<=cols;i++)out.push(M(i,0));for(let i=1;i<=rows;i++)out.push(M(cols,i));for(let i=cols-1;i>=0;i--)out.push(M(i,rows));for(let i=rows-1;i>0;i--)out.push(M(0,i));
  const strand=()=>{const f=[1130+dip*13,560+dip2*9-lift*16];yarn([[Rtip[0]+68,Rtip[1]+42],[1010,472-lift*20],[1080,520-lift*26],f,[1290,680],[1452,770+dip*7],[1560,905+dip2*9],[1652,948]],8)};
  needle([1470,800-dip*6],Rtip,15);
  ctx.save();trace(out,true);ctx.clip();ctx.fillStyle='#4d0f1a';ctx.fillRect(0,0,W,1300);knit(M,cols,rows,{size:20,o:-3});
  for(let i=0;i<4;i++){const x=720+i*165;blob(x+sw,960,46,300,'#2a0509',.38,.06)}ctx.restore();ink(out,{raw:true,closed:true,w:4});
  needle([420,830+dip*3],Ltip,15);
  // live stitches looped over the needle
  for(let i=0;i<=cols;i+=1){const q=M(i,0);yarn([[q[0]-5,q[1]+10],[q[0]-3,q[1]-11],[q[0]+6,q[1]-11],[q[0]+6,q[1]+10]],6)}
  strand();
  ball(1690,985,96,dip*.05+t*.12);
  // sleeves + hands
  const LH=[520,850+dip*3],RH=[1432,846-dip*7+dip2*3];
  tube([[210,1230],[330,1060],[LH[0]-26,LH[1]+34]],[92,66,42],SKIN);tube([[1740,1240],[1590,1050],[RH[0]+26,RH[1]+30]],[92,66,42],SKIN);
  for(const [a,b] of [[[140,1150],[330,1240]],[[1800,1150],[1610,1240]]])tube([a,b],[70,70],BLOUSE);
  for(const e of [-1,1]){const c=e<0?[LH[0]-46,LH[1]+58]:[RH[0]+48,RH[1]+56];ctx.save();ctx.translate(c[0],c[1]);ctx.rotate(e<0?-.86:-2.28);const r=[];for(let i=0;i<16;i++)r.push([Math.cos(i*PI/8)*15,Math.sin(i*PI/8)*53]);ink(r,{closed:true,w:8,c:'#c39a45'});ink(r,{closed:true,w:1.8});ctx.restore()}
  hand({x:LH[0],y:LH[1],rot:-.78,s:2.15,flip:1,f:[[.02,.28+dip*.05,.3,1],[.35,1.0,.9,.8],[.42,1.1,1,.76],[.5,1.1,1,.76]],th:[-.1,.28,.3]});
  hand({x:RH[0],y:RH[1],rot:PI+.8+dip*.035,s:2.15,flip:-1,f:[[-.18-lift*.16,.25+lift*.18,.28+lift*.2,1.02],[.3,1.0,.9,.8],[.42,1.1,1,.76],[.5,1.1,1,.76]],th:[-.05-dip*.08,.3,.35]});
  light([{x:250,y:470,r:1650*F,s:WARM,f:F}],'#2d484e');glow(250,500,560*F,'#ffb04a',.5);glow(250,515,190,'#ffe9a8',.5);ctx.restore()}

// ---- body for the portrait shots ----
function torso(o={}){const {arms=true}=o;
  shape([[-36,96],[-42,170],[-62,214],[0,262],[62,214],[42,170],[36,96]],SKIN_D);ink([[-14,150],[-10,190],[-4,222]],{w:2,a:.5});ink([[16,150],[12,190],[6,222]],{w:2,a:.5});ink([[-34,176],[0,190],[34,176]],{w:1.8,a:.45});
  shape([[-52,196],[-128,222],[-184,284],[-204,420],[-214,760],[214,760],[206,420],[186,284],[130,222],[52,196],[30,244],[0,262],[-30,244]],BLOUSE);
  const pal=[[44,192],[126,218],[188,284],[212,430],[230,780],[-226,780],[-206,560],[-120,430],[-20,320]];shape(pal,SAREE);
  folds([[[92,212],[40,330],[-70,470],[-170,620]],[[126,226],[90,360],[-10,520],[-110,700]],[[160,262],[140,420],[60,590],[0,740]],[[190,330],[184,480],[140,640],[120,760]]]);
  ink([[48,196],[-16,322],[-118,434],[-206,566]],{w:15,c:BORDER});ink([[62,202],[2,326],[-104,446],[-200,582]],{w:2.6,c:BORDER})}
function boyDream(x,y,s,a){ctx.save();ctx.globalAlpha=a;blob(x,y+60,430*s,400*s,'#ffcf74',.55,0,'screen');boy({x,y,s,mode:'line'});
  for(let i=0;i<16;i++){const q=hash(i*5),r=330+q*150,an=i*.39+T*.12;const px=x+Math.cos(an)*r*s,py=y+50+Math.sin(an)*r*.82*s;blob(px,py,9+q*9,9+q*9,'#ffe9a8',.8*(.5+.5*Math.sin(T*3+i)),0,'screen')}ctx.restore()}

// ---- 2: holding the sweater, imagining him ----
function s2(t){const F=flick(t+3),l=ss(0,.9,t),hug=ss(.9,1.9,t);ctx.save();cam(lerp(1,1.08,ss(0,3.2,t)),lerp(960,930,t/3),lerp(560,530,t/3));wall('#a68f68',2);
  shelf(1240,250,520);pot(1330,250,1.1);pot(1465,250,.8,'#8b7d5c');pot(1660,250,.95);
  shape(poly([[-60,900],[1980,900],[1980,1200],[-60,1200]]),'#5e4b40',{raw:true});stool(300,760,330,400);lantern(300,765,1.15,t);
  const br=Math.sin(t*2.2)*3;ctx.save();ctx.translate(800,375+br);ctx.scale(1.22,1.22);ctx.rotate(-.02+.025*Math.sin(t*1.3));
  torso();
  // far arms behind the sweater
  const sy=lerp(330,258,l);const ex=lerp(250,270,l);
  tube([[-172,290],[-ex,440],[-222,540]],[50,46,36],BLOUSE);tube([[-ex+6,462],[-224,545],[-150,sy+80]],[38,33,24],SKIN);
  tube([[178,290],[ex,440],[224,540]],[52,48,38],SAREE);tube([[ex-4,470],[224,545],[150,sy+80]],[38,33,24],SKIN);
  ctx.save();ctx.translate(0,sy);ctx.rotate(.02*Math.sin(t*1.7));sweater({sl:[.05,.1],sway:Math.sin(t*2)*5,yarnTo:[[236,240],[262,360],[300,480]]});ctx.restore();
  hand({x:-158,y:sy+86,rot:-1.05+hug*.12,s:1,flip:-1,f:[[.1,.2,.2],[.08,.22,.2],[.1,.24,.2],[.16,.24,.2]],th:[-.75,.2,.1]});
  hand({x:158,y:sy+86,rot:PI+1.05-hug*.12,s:1,flip:1,f:[[.1,.2,.2],[.08,.22,.2],[.1,.24,.2],[.16,.24,.2]],th:[-.75,.2,.1]});
  const look=ss(.7,1.3,t),sm=ss(.25,1.2,t);
  dadiHead({x:0,y:lerp(4,0,look),s:1,turn:lerp(.36,.46,look),tilt:lerp(.09,.05,look)+.02*Math.sin(t*1.4),smile:.35+.65*sm,open:lerp(.62,.95,look),gx:lerp(.1,.62,look),gy:lerp(.9,-.25,look),spark:ss(.9,1.6,t),blink:Math.max(0,1-Math.abs(t-.72)/.1),lit:-1});ctx.restore();
  light([{x:320,y:560,r:1750*F,s:WARM,f:F},{x:820,y:420,r:700,s:[[0,240,208,164],[.6,150,130,112],[1,40,70,76]]}],'#304c52');glow(300,625,520*F,'#ffb04a',.5);
  boyDream(1420,470,1.02,.92*ss(.9,1.7,t)*(1-ss(2.85,3.2,t)*.4));ctx.restore()}

// ---- phone ----
function phone(x,y,s,rot,on,pop,t){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);
  shape([[-92,-196],[-84,-212],[84,-212],[92,-196],[94,0],[90,196],[78,214],[-78,214],[-90,196],[-94,0]],'#4b5358',{w:4});ink([[-80,-196],[-84,0],[-78,196]],{w:2,c:'#9fb0b2',a:.6});
  ink([[-22,-196],[22,-196]],{w:5});const sc=poly([[-72,-178],[72,-178],[72,-12],[-72,-12]]);shape(sc,on>.05?'#a9cfca':'#39484b',{raw:true,w:3.4,mott:.3,edge:.2});
  if(on>.05){ctx.save();ctx.globalAlpha*=on;blob(0,-95,95,95,'#e8fbf0',.7);const k=pop<1?1.18*Math.sin(pop*PI*.62)/Math.sin(PI*.62*.9):1;ctx.translate(0,-96+Math.sin(t*2)*2);ctx.scale(clamp(k,.01,1.15),clamp(k,.01,1.15));
    shape([[-50,-34],[50,-34],[56,-26],[56,30],[48,38],[-16,38],[-34,56],[-32,38],[-50,38],[-56,30],[-56,-26]],'#f6eed8',{w:3});shape(poly([[-28,-14],[28,-14],[28,22],[-28,22]]),'#e6c98f',{raw:true,w:2.6});ink([[-28,-14],[0,8],[28,-14]],{w:2.8});shape([[56,-44],[66,-34],[56,-24],[46,-34]],'#c0453c',{w:2.4});ctx.restore()}
  shape([[-26,8],[26,8],[32,22],[26,36],[-26,36],[-32,22]],'#66757a',{w:2.6});for(const e of [-1,1])shape([[46*e-15,8],[46*e+15,8],[46*e+16,28],[46*e-14,28]],'#66757a',{w:2.2});
  for(let r=0;r<4;r++)for(let c=-1;c<=1;c++)shape([[c*48-17,56+r*36],[c*48+17,56+r*36],[c*48+18,78+r*36],[c*48-18,78+r*36]],'#c3c5b4',{w:2.2});
  ctx.restore()}

// ---- 3: the message ----
function s3a(t){const F=flick(t+6),on=ss(.28,.42,t),pop=clamp((t-.34)/.32);ctx.save();cam(lerp(1.02,1.1,t/1.5),960,530);
  wash([[-100,-100],[2100,-100],[2100,1200],[-100,1200]],SAREE,{raw:true,mott:.9,edge:0,seed:77});folds([[[120,-50],[260,400],[200,1150]],[[420,-50],[520,300],[470,700]],[[1500,-60],[1420,360],[1500,900]],[[1780,-60],[1700,500],[1820,1150]]],{w:4});
  ctx.save();ctx.translate(1390,560);ctx.rotate(.32);ctx.scale(2.1,2.1);sweater({needleOn:false,sl:[0,0]});ctx.restore();
  const jig=t>.3&&t<.75?Math.sin(t*95)*3.5:0;const px=890+jig,py=520+Math.sin(t*2)*4;
  tube([[330,1260],[560,1020],[720,850]],[125,96,74],SKIN);
  ctx.save();ctx.translate(px,py);
  // fingers wrap from behind on the right edge, thumb over the front on the left
  for(let i=0;i<4;i++)tube([[120,-20+i*82],[196,-34+i*80],[176,-44+i*78],[146,-46+i*76]],[34,33,29,24],SKIN,{w:3.6});
  phone(0,0,1.95,-.05,on,pop,t);ctx.restore();
  shape([[640,900],[640,770],[668,640],[705,560],[735,600],[742,730],[790,860],[830,1000],[720,1050]],SKIN,{ink:0,edge:.14});ink([[636,905],[640,770],[668,640],[700,566]],{w:4});ink([[742,734],[786,856],[826,990]],{w:4});
  const th=Math.sin(ss(.9,1.4,t)*PI)*14;tube([[690,690],[716,600],[752,540+th*.4],[812,512+th]],[46,41,36,27],SKIN,{w:3.8});ctx.save();ctx.translate(816,511+th);ctx.rotate(-.3);shape([[-16,-17],[14,-16],[24,0],[14,15],[-16,16]],'#e0b394',{w:2,edge:.1});ctx.restore();
  for(const k of [0,9])ink([[728+k,584],[738+k,604],[756+k,612]],{w:2.2,a:.6});
  light([{x:-100,y:300,r:2000*F,s:WARM,f:F},{x:890,y:350,r:560,s:[[0,60+170*on,90+165*on,95+150*on],[1,50,76,84]]}],'#33505a');glow(880,330,430,'#aef0ea',.42*on);glow(-60,250,800,'#ffb04a',.35);ctx.restore()}
function s3b(t){const F=flick(t+8),f=ss(.25,1.5,t);ctx.save();cam(lerp(1.02,1.14,ss(0,1.9,t)),930,lerp(560,520,t/1.8));wall('#a08a66',3);
  shape(poly([[1330,110],[1700,110],[1700,560],[1330,560]]),'#5d4636',{raw:true});shape(poly([[1362,142],[1668,142],[1668,528],[1362,528]]),'#3c6470',{raw:true});for(let i=0;i<4;i++)ink([[1362+61*(i+1),142],[1362+61*(i+1),528]],{w:8,c:'#3a2c25'});
  lantern(290,960,1.25,t);
  ctx.save();ctx.translate(860,430);ctx.scale(1.62,1.62);ctx.rotate(.02);ctx.translate(0,Math.sin(t*2)*1.6+f*5);torso();
  dadiHead({x:0,y:0,turn:.38,tilt:.09+f*.045,smile:lerp(.85,-.55,f),open:lerp(.72,.55,f),gx:.32,gy:.9,worry:f*.9,spark:.5*(1-f),phone:1,lit:-1,blink:Math.max(0,1-Math.abs(t-1.05)/.12)});
  // sleeve, forearm and the back of the phone
  tube([[-176,300],[-196,420],[-120,470]],[52,48,38],BLOUSE);tube([[-150,455],[-40,440],[60,372]],[38,33,24],SKIN);
  ctx.save();ctx.translate(112,300);ctx.rotate(.16);shape([[-44,-92],[40,-92],[48,-84],[48,92],[38,100],[-42,100],[-50,90],[-50,-84]],'#4b5358');shape([[-10,-74],[10,-74],[13,-62],[10,-50],[-10,-50],[-13,-62]],'#2b3336',{w:2.4});ink([[-40,-80],[-42,0],[-38,84]],{w:2.4,c:'#a9c4c4',a:.7});ctx.restore();
  hand({x:62,y:374,rot:-.62,s:1.02,flip:1,f:[[.25,.5,.55,.86],[.35,.5,.6,.86],[.4,.6,.6,.84],[.45,.6,.6,.8]],th:[-.85,-.1,.1],order:[3,2,1,0]});ctx.restore();
  light([{x:300,y:700,r:1700*F,s:WARM,f:F*lerp(1,.86,f)},{x:960,y:640,r:620,s:[[0,190,216,212],[.5,120,150,152],[1,40,66,74]]}],'#2b464d');glow(290,800,520*F,'#ffb04a',.42);glow(1010,850,420,'#aef0ea',.24);ctx.restore()}

// ---- 4: the call, and the empty doorway ----
function s4(t){const F=flick(t+9),low=ss(1.35,2.05,t),lk=ss(1.9,2.5,t);ctx.save();cam(lerp(1.02,1.09,ss(0,3.2,t)),lerp(930,975,t/3),lerp(545,550,t/3));wall('#a38c66',4);
  shape(poly([[-60,880],[1980,880],[1980,1200],[-60,1200]]),'#6d5645',{raw:true,mott:.9});for(let i=0;i<9;i++)ink([[i*240-90,900+(i%3)*60],[i*240+40,908+(i%3)*62],[i*240+130,902+(i%3)*60]],{w:2,a:.3});
  // doorway: moonlit and empty
  shape(poly([[1290,190],[1690,190],[1690,882],[1290,882]]),'#5c3f2c',{raw:true});const D=poly([[1330,232],[1650,232],[1650,882],[1330,882]]);
  ctx.save();trace(D,true);ctx.clip();wash(D,'#48808e',{raw:true,mott:.9});blob(1560,330,190,190,'#d9f0e4',.75);{const m=[];for(let i=0;i<12;i++)m.push([1560+Math.cos(i*PI/6)*33,330+Math.sin(i*PI/6)*33]);shape(m,'#f3efd6',{w:2,ic:'#5d7f84'})}
  shape([[1280,700],[1400,672],[1520,688],[1700,660],[1700,900],[1280,900]],'#2f5a5c',{w:2.6});shape([[1440,900],[1478,780],[1496,690],[1512,690],[1546,780],[1620,900]],'#8fb0a2',{w:2.2});tube([[1384,740],[1378,600],[1392,480]],[13,10,7],'#2c4a48');
  for(let i=0;i<7;i++){const a=-2.9+i*.45,sw=Math.sin(t*1.5+i)*5;ink([[1392,480],[1392+Math.cos(a)*50,480+Math.sin(a)*46],[1392+Math.cos(a)*96+sw,480+Math.sin(a)*52+44]],{w:9,c:'#264644'})}ctx.restore();ink(D,{raw:true,closed:true,w:4});
  shape(poly([[1650,232],[1770,180],[1770,960],[1650,882]]),'#74492f',{raw:true});for(const k of [1690,1730])ink([[k,232-(k-1650)*.42],[k,890+(k-1650)*.6]],{w:2.6,a:.6});ink([[1672,560],[1684,575],[1672,590]],{w:5,c:'#c39a45'});
  clock(1070,300,1.0,t);shelf(150,330,330);pot(225,330,.72);pot(330,330,.6,'#8b7d5c');pot(420,330,.7);
  // bed
  for(const x of [205,930])shape(poly([[x-17,620],[x+17,620],[x+14,985],[x-14,985]]),'#6b452f',{raw:true});
  shape(poly([[190,738],[950,738],[950,778],[190,778]]),'#7d5539',{raw:true});for(let i=0;i<19;i++)ink([[210+i*39,778],[230+i*39,800],[250+i*39,778]],{w:2.6,c:'#c8b283'});
  shape([[196,742],[210,692],[400,682],[700,688],[935,694],[948,744],[930,800],[780,776],[620,806],[420,780],[230,802]],'#8b6a58');for(let i=0;i<8;i++)ink([[260+i*88,700],[250+i*88,770]],{w:4,c:i%2?'#c9a86d':'#4f6f6e',a:.6});
  shape([[210,690],[222,626],[300,606],[372,628],[382,684],[300,702]],'#cfc4a4');ink([[240,640],[262,662],[250,684]],{w:2,a:.45});
  stool(120,740,170,240);lantern(120,745,.72,t);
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
  dadiHead({x:HX,y:HY,s:.62,turn:lerp(.58,.78,lk),tilt:lerp(.06,.0,lk)+low*.1*(1-lk),smile:lerp(-.05,-.7,ss(.5,2,t)),open:lerp(.7,.92,lk),gx:lerp(.1,.75,lk),gy:lerp(.4,0,lk)+low*(1-lk)*.5,worry:.55+.45*low,lit:-1,blink:Math.max(0,1-Math.abs(t-.95)/.12,1-Math.abs(t-1.75)/.12)});
  const el=mix([540,650],[566,672],low),wr=mix([574,470+br],[694,640],low);
  tube([[540,528],mix([512,600],[528,610],low),el],[37,34,28],BLOUSE);tube([el,mix([556,560],[630,668],low),wr],[26,22,15],SKIN);
  ctx.save();const pp=mix([574,392+br],[742,618],low);ctx.translate(pp[0],pp[1]);ctx.rotate(lerp(.2,1.25,low));shape([[-17,-46],[15,-46],[18,44],[-18,46]],'#4b5358',{w:2.8});if(low>.2)blob(0,-14,14,18,'#a9cfca',.6*(1-ss(2.1,2.5,t)));ctx.restore();
  hand({x:wr[0],y:wr[1],rot:lerp(-1.5,-.22,low),s:.62,flip:lerp(1,1,low),f:[[.2,.6,.6,.8],[.25,.6,.6,.8],[.3,.6,.6,.8],[.35,.6,.6,.8]],th:[-.5,.1,.1]});
  light([{x:120,y:640,r:1500*F,s:WARM,f:F},{x:560,y:500,r:560,s:[[0,226,192,150],[.6,130,120,108],[1,36,64,72]]},{x:1490,y:560,r:620,s:[[0,205,235,232],[.5,150,190,194],[1,44,74,84]]}],'#294349');
  ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=.2;const g=ctx.createLinearGradient(1400,880,1150,1080);g.addColorStop(0,'#bfeaf0');g.addColorStop(1,'#bfeaf000');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(1335,884);ctx.lineTo(1650,884);ctx.lineTo(1430,1150);ctx.lineTo(960,1150);ctx.fill();ctx.restore();
  glow(120,655,430*F,'#ffb04a',.5);glow(1550,350,330,'#bfe6e2',.26);ctx.restore()}

function frame(x,y,s,rot){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);shape(poly([[-150,-190],[150,-190],[150,190],[-150,190]]),'#6b452f',{raw:true,w:4});shape(poly([[-126,-166],[126,-166],[126,166],[-126,166]]),'#d9c79c',{raw:true,w:3});
  const q=poly([[-108,-148],[108,-148],[108,148],[-108,148]]);ctx.save();trace(q,true);ctx.clip();wash(q,'#a9946c',{raw:true,mott:.9});blob(0,-20,130,150,'#dcc99c',.7);boy({x:0,y:-22,s:.86});ctx.restore();ink(q,{raw:true,closed:true,w:2.4});
  for(const e of [[-138,-178],[138,-178],[-138,178],[138,178]])ink([[e[0]-7,e[1]],[e[0]+7,e[1]]],{w:3,c:'#c39a55'});ctx.save();ctx.globalAlpha*=.16;ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-126,-60);ctx.lineTo(-20,-166);ctx.lineTo(40,-166);ctx.lineTo(-126,20);ctx.fill();ctx.restore();ctx.restore()}
function folded(w,h,o={}){const {fold=1,sk=36}=o;// folded sweater seen from above-front; origin bottom-left of front edge
  shape([[2,-6],[w*.5,4],[w-2,-6],[w+3,h*.16],[w-4,h*.3],[w*.5,h*.34],[4,h*.3],[-3,h*.16]],'#5a1420');ink([[6,h*.13],[w*.5,h*.19],[w-6,h*.13]],{w:2.6});
  knitQuad([sk,-h],[w-sk,-h],[w,0],[0,0],26,20,{size:w/26*.95,o:0,bow:6})}
function quilt(y,c='#8b6a58'){shape([[-100,y],[500,y-22],[1100,y-8],[1700,y-24],[2050,y],[2050,1250],[-100,1250]],c,{mott:.9});for(let i=0;i<12;i++)ink([[i*190-60,y],[i*190-130-(960-i*190)*.12,y+230],[i*190-190-(960-i*190)*.3,1200]],{w:9,c:i%2?'#c9a86d':'#4f6f6e',a:.5});for(let k=0;k<4;k++)ink([[-50,y+70+k*105],[900,y+82+k*108],[1980,y+66+k*105]],{w:3,c:'#d8c79c',a:.4})}
// ---- 5a: folding it away ----
function s5a(t){const F=flick(t+12),fo=ss(.05,.6,t),mv=ss(.62,1.08,t),up=ss(1.0,1.4,t);ctx.save();cam(lerp(1.0,1.05,t/1.6),960,545);wall('#a08a66',5);
  shape(poly([[1240,470],[1980,470],[1980,520],[1240,520]]),'#6b452f',{raw:true});for(let i=0;i<5;i++)shape(poly([[1290+i*150,520],[1318+i*150,520],[1318+i*150,800],[1290+i*150,800]]),'#5e3c29',{raw:true});
  ctx.save();ctx.translate(560,350+up*4);ctx.scale(1.22,1.22);ctx.rotate(.05);torso();
  dadiHead({x:6,y:0,turn:.55,tilt:lerp(.17,.09,up),smile:lerp(-.35,-.12,up),open:lerp(.5,.72,up),gx:lerp(.45,.8,up),gy:lerp(1,.45,up),worry:.9,spark:up,lit:1});ctx.restore();
  quilt(800);
  shape([[1130,812],[1120,700],[1210,640],[1480,622],[1760,640],[1850,706],[1846,820],[1500,850]],'#d6caa8');ink([[1180,700],[1240,730],[1220,780]],{w:2.6,a:.5});ink([[1800,700],[1750,740],[1770,790]],{w:2.6,a:.5});
  stool(1760,560,300,60);frame(1700,470,.72,.05);lantern(1880,640,.0001,t);
  const sx=lerp(700,850,mv),sy=lerp(1000,985,mv)-Math.sin(mv*PI)*34;ctx.save();ctx.translate(sx,sy);folded(330,150);
  if(fo<1){const h=lerp(250,0,fo),y=-150-Math.sin(fo*PI)*60;const m=lerp(-150-190,-20,fo);knitQuad([30,m-Math.sin(fo*PI)*70],[300,m-Math.sin(fo*PI)*70],[296,-148],[34,-148],22,Math.max(4,Math.round(Math.abs(m+148)/10)),{size:12,o:4})}
  needle([40,-128],[330,-62],8);ctx.restore();yarn([[sx+320,sy-20],[sx+420,sy+30],[sx+390,sy+80],[sx+520,sy+110]],5);
  const hy=fo<1?-160-Math.sin(fo*PI)*90-lerp(170,0,fo):-150;const L=[lerp(sx-20,sx-10,fo),sy+hy+96],R=[sx+lerp(330,316,fo),sy+hy+70];const back=up*36;L[0]-=back;L[1]+=back*.2;
  tube([[392,760],[430,890],[L[0]-20,L[1]+12]],[62,48,30],BLOUSE);tube([[430,892],[540,930],[L[0]-4,L[1]+2]],[40,34,27],SKIN);
  tube([[770,650],[900,760],[R[0]+8,R[1]-22]],[60,46,30],SAREE);tube([[880,740],[930,790],[R[0],R[1]-4]].map((p,i)=>i==1?mix([870,745],R,.5):p),[36,32,27],SKIN);
  hand({x:L[0],y:L[1],rot:-.25,s:1.16,flip:1,f:RELAX,th:[-.6,.1,.1]});hand({x:R[0],y:R[1],rot:PI-.55,s:1.16,flip:1,f:RELAX,th:[-.6,.1,.1]});
  light([{x:1500,y:120,r:1750*F,s:WARM,f:F}],'#2b464d');glow(1500,60,760*F,'#ffb04a',.42);ctx.restore()}
// ---- 5b: the sweater beside his photograph ----
function s5b(t){const F=flick(t+15);ctx.save();cam(lerp(1.0,1.075,ss(0,1.15,t)),lerp(960,980,ss(0,1.15,t)),lerp(540,560,ss(0,1.15,t)));wall('#94835f',6);
  quilt(640);shape([[-120,760],[-90,520],[120,430],[560,400],[900,440],[985,540],[960,730],[600,800],[100,810]],'#d6caa8');ink([[40,560],[130,620],[110,700]],{w:3.4,a:.45});ink([[900,520],[830,590],[850,680]],{w:3.4,a:.45});ink([[300,430],[380,470],[480,450]],{w:3,a:.35});
  blob(1390,810,330,70,'#1d1518',.55);frame(1390,480,1.62,.045);
  blob(800,985,470,60,'#1d1518',.5);ctx.save();ctx.translate(420,900);folded(760,330,{sk:70});
  // the sleeve that is still on the needles
  const sl=knitQuad([90,-300],[330,-318],[430,-88],[220,-66],12,17,{size:20,o:2,w:4});for(let i=0;i<=12;i++){const q=sl(i,17);yarn([[q[0]-7,q[1]-8],[q[0],q[1]+15],[q[0]+8,q[1]-8]],7)}needle([130,-54],[560,-100],15);needle([560,-300],[690,-20],15);ctx.restore();
  yarn([[848,824],[930,900],[1060,1010],[1240,1000],[1330,930],[1470,960],[1560,985]],9);ball(1660,930,92,.5);
  light([{x:560,y:60,r:1850*F,s:WARM,f:F}],'#2d484e');glow(420,-20,860*F,'#ffb04a',.45);glow(1390,470,330,'#ffd98f',.16);ctx.restore()}

const CUTS=[[0,s1],[3,s2],[6,s3a],[7.35,s3b],[9,s4],[12,s5a],[13.45,s5b]],XF=.25;
let CV;function boot(){CV=mk(W,H);document.body.appendChild(CV);ctx=CV.getContext('2d');ctx.lineJoin='round';initTex()}
function draw(T0){T=T0;BOIL=Math.floor(T*8)%4*57;let i=CUTS.length-1;while(CUTS[i][0]>T)i--;
  const one=k=>{SEED=1000*(k+1);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#223b40';ctx.fillRect(0,0,W,H);CUTS[k][1](T-CUTS[k][0]);finish()};
  const nx=CUTS[i][0]+0,a=i>0&&T-nx<XF?ss(0,XF,T-nx+.04):1;
  if(a<1){one(i-1);const keep=mk(W,H);keep.getContext('2d').drawImage(CV,0,0);one(i);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1-a;ctx.drawImage(keep,0,0);ctx.globalAlpha=1}else one(i);
  const fi=1-ss(0,.35,T);if(fi>0){ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=fi;ctx.fillStyle='#0c1a1e';ctx.fillRect(0,0,W,H);ctx.globalAlpha=1}}
