# python3 audio.py <out.wav> : Hindi narration (macOS Lekha voice) + synthesised piano, clock and needles
import numpy as np,subprocess,sys,tempfile,os,wave
SR=44100;N=15*SR;rng=np.random.default_rng(7);RATE=190
LINES=[(.40,'दादी हर रात अपने पोते के लिए स्वेटर बुनती थीं।'),(3.40,'बस एक ही ख्वाहिश थी... इस बार वो आएगा, तो अपने हाथों से पहनाऊँगी।'),(9.30,'लेकिन हर बार उसका जवाब एक ही होता...')]
def add(b,t,x,g=1.):
    i=int(t*SR);m=min(len(x),len(b)-i)
    if m>0:b[i:i+m]+=x[:m]*g
def lp(x,fc,n=1025):
    k=np.arange(n)-n//2;h=np.sinc(2*fc/SR*k)*np.hanning(n);return np.convolve(x,h/h.sum(),'same')
voice=np.zeros(N);d=tempfile.mkdtemp()
for i,(t,tx) in enumerate(LINES):
    a=f'{d}/{i}.aiff';subprocess.run(['say','-v','Lekha','-r',str(RATE),'-o',a,tx],check=True)
    raw=subprocess.run(['ffmpeg','-v','error','-i',a,'-af','highpass=f=90,equalizer=f=230:t=q:w=1:g=2,equalizer=f=3000:t=q:w=1.2:g=1.5,lowpass=f=9500','-ar',str(SR),'-ac','1','-f','f32le','-'],capture_output=True,check=True).stdout
    x=np.frombuffer(raw,np.float32).astype(float);nz=np.where(abs(x)>.006)[0];x=x[max(0,nz[0]-400):nz[-1]+2500];print(f'line {i+1}: {t:.2f}-{t+len(x)/SR:.2f}s');add(voice,t,x/abs(x).max()*.8)
def note(m,v=.5,dur=5.):
    f=440*2**((m-69)/12);t=np.arange(int(dur*SR))/SR;y=np.zeros_like(t);B=.00035
    for k in range(1,11):
        fk=k*f*np.sqrt(1+B*k*k)
        if fk>9000:break
        for dt in(-.35,.35):y+=np.sin(2*np.pi*(fk+dt*.4)*t+rng.random()*6)*np.exp(-t*(.55+.28*k)*(f/260)**.45)/k**(1.75-.45*v)*.5
    h=lp(rng.normal(size=len(t)),900,257)*np.exp(-t*70)*.25;return(y+h)*np.minimum(1,t/.006)*v*np.minimum(1,(dur-t)/.3)
p=np.zeros(N+SR*2)
def arp(t,ns,step=.24,v=.32):
    for i,n in enumerate(ns):add(p,t+i*step+rng.normal()*.008,note(n,v*(1.1 if i==0 else .8)))
arp(.05,[45,52,57,60,64,60]);arp(1.6,[45,52,59,60,64],.26)
arp(3.0,[41,48,53,57,60]);arp(4.5,[48,55,60,64,67])
arp(6.0,[38,45,53,57]);arp(7.4,[40,47,52,56],.3,.27)
arp(9.0,[45,52,57,60],.34,.27);arp(10.6,[43,50,55,59],.36,.23)
arp(12.0,[41,48,53,57],.32,.28);arp(13.45,[45,52,57,64],.2,.28)
for t,n,v in[(.6,76,.42),(1.35,74,.36),(1.9,72,.38),(2.55,71,.32),(3.15,72,.44),(3.9,77,.42),(4.6,76,.48),(5.25,79,.42),(6.05,77,.36),(6.75,74,.32),(7.45,71,.34),(8.35,68,.28),(9.1,72,.36),(10.2,71,.3),(10.9,67,.28),(12.05,69,.36),(12.75,72,.34),(13.5,71,.32),(14.05,69,.34)]:add(p,t,note(n,v))
def room(x,sec=1.6,seed=1):
    n=int(sec*SR);ir=np.random.default_rng(seed).normal(size=n)*np.exp(-np.arange(n)/SR*4.2);ir=lp(ir,3200,257);ir/=np.sqrt((ir**2).sum());L=len(x)+n;return np.fft.irfft(np.fft.rfft(x,L)*np.fft.rfft(ir,L),L)[:len(x)]
p=lp(p,4800,257)[:N];p/=abs(p).max();pl,pr=p+.32*room(p,seed=1),p+.32*room(p,seed=2)
clock=np.zeros(N);knit=np.zeros(N)
def click(fs,dec,l=.09):
    t=np.arange(int(l*SR))/SR;return sum(np.sin(2*np.pi*f*t+rng.random()*6)*np.exp(-t*dec*(1+i*.4))/(i+1) for i,f in enumerate(fs))+rng.normal(size=len(t))*np.exp(-t*500)*.4
for i in range(30):   # pendulum in the picture crosses centre every half second
    t=i*.5;g=.030+(.030 if 9<=t<12 else 0)+(.012 if t>=12 else 0);add(clock,t,click([1850,3100,4700] if i%2 else [1450,2600,4100],95),g)
KP=.86                # same knitting period as scenes.js
for c in range(4):
    for ph,g in[(.10,.10),(.36,.06),(.62,.085)]:
        t=c*KP+ph*KP
        if t<3:add(knit,t,click([2300+rng.random()*300,3900,6100],130),g)
    t0=c*KP+.42*KP
    if t0<2.8:m=int(.3*SR);w=rng.normal(size=m);add(knit,t0,(w-lp(w,1500,257))*np.hanning(m)**2,.018)
env=np.convolve(abs(voice),np.ones(6615)/6615,'same');duck=1-.52*np.clip(env/.05,0,1);duck=np.convolve(duck,np.ones(8820)/8820,'same');duck[:6000]=duck[6000];duck[-6000:]=duck[-6001]
t=np.arange(N)/SR;fade=np.minimum(1,t/.15)*np.clip((15-t)/.7,0,1)**.8;vr=room(voice,.7,5)*.07
L=(voice+vr+pl*.34*duck+clock*.95+knit*.8)*fade;R=(voice+vr+pr*.34*duck+clock*1.05+knit*1.1)*fade
x=np.stack([L,R],1);x*=.89/abs(x).max()
with wave.open(sys.argv[1],'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype('<i2').tobytes())
v=abs(voice)>.02;rms=lambda a:20*np.log10(np.sqrt((a**2).mean())+1e-9);print('voice over bed: %.1f dB'%(rms(voice[v])-rms((pl*.34*duck+clock+knit)[v])))
