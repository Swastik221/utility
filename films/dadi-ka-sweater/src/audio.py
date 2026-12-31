# python3 audio.py <dir with line0..2.wav> <out.wav> : mixes narration with synthesised piano, clock and needles
# 80 bpm, one 4/4 bar per 3 s scene; clock and knitting land on the same beat.
import numpy as np,subprocess,sys,wave
SR=48000;N=15*SR;rng=np.random.default_rng(11);B=.75;D,OUT=sys.argv[1:3];START=[.30,3.55,9.25]
def add(b,t,x,g=1.):
    i=int(t*SR);m=min(len(x),len(b)-i)
    if m>0:b[i:i+m]+=x[:m]*g
def filt(x,lo=0,hi=1e9,o=2):
    L=len(x)+SR//4;f=np.fft.rfftfreq(L,1/SR);h=1/np.sqrt(1+(f/hi)**(2*o))
    if lo:h=h*(f/lo)**o/np.sqrt(1+(f/lo)**(2*o))
    return np.fft.irfft(np.fft.rfft(x,L)*h,L)[:len(x)]
def smooth(x,s):
    n=int(s*SR);c=np.cumsum(np.concatenate([np.full(n//2+1,x[0]),x,np.full(n-n//2,x[-1])]));return((c[n:]-c[:-n])/n)[:len(x)]
# --- voice: rumble cut, gentle warmth and presence, de-ess, even level
voice=np.zeros(N)
for i,t in enumerate(START):
    raw=subprocess.run(['ffmpeg','-v','error','-i',f'{D}/line{i}.wav','-af','highpass=f=85,equalizer=f=210:t=q:w=1:g=1.5,equalizer=f=420:t=q:w=1.2:g=-1.5,equalizer=f=3200:t=q:w=1:g=2,highshelf=f=8500:g=1.5,deesser=i=0.35,acompressor=threshold=-20dB:ratio=2.6:attack=8:release=120:makeup=1.6','-ar',str(SR),'-ac','1','-f','f32le','-'],capture_output=True,check=True).stdout
    x=np.frombuffer(raw,np.float32).astype(float);x*=.13/np.sqrt((x[abs(x)>.02]**2).mean());add(voice,t,x);e=np.where(abs(x)>.02)[0][-1]/SR;print(f'line {i+1}: {t:.2f}-{t+e:.2f}s')
# --- felt piano: stretched partials, two-stage decay, soft hammer, stereo by pitch
P=np.zeros((2,N+3*SR))
def key(t,m,v,dur=4.5):
    t=max(0,t+rng.normal()*.007);f=440*2**((m-69)/12);n=int(dur*SR);x=np.arange(n)/SR;y=np.zeros(n);inh=.00025*2**((m-60)/18)
    for k in range(1,14):
        fk=f*k*np.sqrt(1+inh*k*k)
        if fk>7000:break
        a=np.exp(-k*(.62-.3*v))*(1 if k%7 else .3);d=(.75+.32*k)*(f/262)**.55
        env=.75*np.exp(-x*d*2.1)+.25*np.exp(-x*d*.55);y+=a*env*(np.sin(2*np.pi*fk*x+rng.random()*.6)+.5*np.sin(2*np.pi*fk*1.0006*x))
    h=filt(rng.normal(size=n)*np.exp(-x*110),60,650)*.10;y=(y+h*v)*np.minimum(1,x/.004)*np.minimum(1,(dur-x)/.5)*v
    pan=np.clip((m-60)/40,-.45,.45);add(P[0],t,y,np.sqrt(.5-pan/2));add(P[1],t,y,np.sqrt(.5+pan/2))
def bar(b,l,v=.30,step=.5):
    for i,m in enumerate(l):key((b+i*step)*B,m,v*(1.15 if i==0 else .82 if i%2 else .92))
bar(0,[45,52,57,60,64,60,57,52],.27)
bar(4,[41,48,53,57],.30);bar(6,[48,55,60,64],.30)           # hope: F, C
bar(8,[38,45,50,53],.25);bar(10,[40,47,52,56],.23)          # message: Dm, E
bar(12,[45,52,57,60],.22);bar(14,[40,47,52,55],.20)         # the call: Am, Em
bar(16,[41,48,53,57],.25);bar(18,[45,52,57,59],.24)         # folding: F, Am(add9)
for b,m,v in[(0,76,.40),(1.5,74,.32),(2,72,.36),(3,71,.30),(4,72,.38),(4.5,77,.40),(5,81,.46),(6,79,.44),(7,76,.38),(8,77,.36),(9.5,76,.27),(10,74,.31),(11,71,.27),(12,72,.33),(13.5,71,.25),(14,67,.29),(16,69,.36),(17,72,.36),(18,71,.31),(18.5,69,.36),(18.5,57,.2)]:key(b*B,m,v,5)
def verb(x,sec,dec,seed,hi=4200,pre=.018):
    n=int(sec*SR);r=np.random.default_rng(seed).normal(size=n)*np.exp(-np.arange(n)/SR*dec);r=filt(r,180,hi);r[:int(.004*SR)]=0;r=np.concatenate([np.zeros(int(pre*SR)),r/np.sqrt((r**2).sum())]);L=len(x)+len(r);return np.fft.irfft(np.fft.rfft(x,L)*np.fft.rfft(r,L),L)[:len(x)]
P=np.stack([p+.42*verb(p,2.4,2.9,s) for p,s in((P[0],1),(P[1],2))])[:,:N];P/=np.sqrt((P**2).mean())
# --- room sounds, kept low and soft
def tick(fs,dec):
    x=np.arange(int(.12*SR))/SR;return filt(sum(np.sin(2*np.pi*f*x)*np.exp(-x*dec*(1+.5*i))/(i+1) for i,f in enumerate(fs))*np.minimum(1,x/.0008),300,3800)
clk=np.zeros(N);knt=np.zeros((2,N))
for i in range(20):
    t=i*B;add(clk,t+.004,tick([1250,2350] if i%2 else [980,1900],70),.050 if 9<=t<12 else .026 if t>=12 else .018)
for c in range(4):
    for ph,g,pan in((.12,.050,.4),(.62,.036,.6)):add(knt[0],(c+ph)*B,tick([1700+60*c,2900],120),g*(1-pan));add(knt[1],(c+ph)*B,tick([1700+60*c,2900],120),g*pan)
    n=int(.34*SR);w=filt(rng.normal(size=n),900,4200)*np.hanning(n)**1.5;add(knt[0],(c+.3)*B,w,.010);add(knt[1],(c+.3)*B,w[::-1],.010)
# --- music dips smoothly under the voice and rises between lines
e=np.sqrt(smooth(voice**2,.12));on=smooth((e>.012).astype(float),.35);duck=10**(-7.5*on/20)
t=np.arange(N)/SR;fade=np.minimum(1,t/.06)*np.where(t>14.1,np.cos((np.clip(t,14.1,15)-14.1)/.9*np.pi/2)**1.2,1)
vl,vr=verb(voice,.6,9,5,5000,.012)*.09,verb(voice,.6,9,6,5000,.012)*.09
bed=np.stack([P[0]*.058*duck+clk+knt[0],P[1]*.058*duck+clk+knt[1]]);mix=(np.stack([voice+vl,voice+vr])+bed)*fade
a=abs(voice)>.02;db=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9);print('voice over bed: %.1f dB; bed under voice vs in gaps: %.1f / %.1f dB'%(db(voice[a])-db(bed[0][a]),db(bed[0][a]),db(bed[0][int(8.3*SR):int(9.1*SR)])))
raw=mix.T.astype('<f4').tobytes();F=['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar',str(SR),'-ac','2','-i','-']
import re
def lufs(af):
    s=subprocess.run(F+['-af',af+'ebur128=peak=true:framelog=quiet','-f','null','-'],input=raw,capture_output=True).stderr.decode();return float(re.findall(r'I:\s+(-?[\d.]+)',s)[-1]),float(re.findall(r'Peak:\s+(-?[\d.]+)',s)[-1])
g=0
for _ in range(4):g+=-14-lufs(f'volume={g}dB,alimiter=limit=0.80:attack=4:release=60:level=0,')[0]
af=f'volume={g}dB,alimiter=limit=0.80:attack=4:release=60:level=0';print('final: %.1f LUFS, true peak %.1f dB'%lufs(af+','))
subprocess.run(F+['-v','error','-y','-af',af,'-c:a','pcm_s24le',OUT],input=raw,check=True)
