# <tts venv>/bin/python voice.py <kokoro dir> <out dir> [voice]: directs each phrase separately, writes line WAVs at 48 kHz
import sys,subprocess,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
K,O=sys.argv[1:3];V=sys.argv[3] if len(sys.argv)>3 else 'hf_alpha';SR=48000
k=Kokoro(K+'/model.onnx',K+'/voices.bin')
# text, speed, pitch (semitones), gain, pause after (s)
LINES=[[('दादी हर रात,',1.02,.6,1.,.04),('अपने पोते के लिए स्वेटर बुनती थीं।',1.12,.2,1.,0)],
 [('बस एक ही ख्वाहिश थी!',1.08,.5,1.,.10),('इस बार वो आएगा,',1.16,1.5,1.05,.03),('तो अपने हाथों से पहनाऊँगी!',1.16,1.1,1.08,0)],
 [('लेकिन हर बार,',1.0,-.5,.95,.12),('उसका जवाब एक ही होता...',.98,-1.1,.88,0)]]
def f0(x):
    n=1920;h=480;o=[]
    for i in range(0,len(x)-n,h):
        w=x[i:i+n]*np.hanning(n)
        if np.sqrt((w**2).mean())<.02:continue
        a=np.fft.irfft(abs(np.fft.rfft(w,2*n))**2)[:n];q=114+a[114:400].argmax()
        if a[q]>.45*a[0]:o.append(SR/q)
    return np.array(o)
al=[]
for i,L in enumerate(LINES):
    out=[]
    for tx,sp,st,g,pause in L:
        r=2**(st/12);x,sr=k.create(tx,voice=V,speed=sp*1.12/r,lang='hi')  # shift pitch by resampling; speed is pre-compensated
        y=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af',f'asetrate={round(sr*r)},aresample={SR}:filter_size=64','-f','f32le','-'],input=x.astype(np.float32).tobytes(),capture_output=True,check=True).stdout,np.float32).copy()
        nz=np.where(abs(y)>.008)[0];y=y[max(0,nz[0]-600):nz[-1]+2400];f=240;y[:f]*=np.linspace(0,1,f);y[-1800:]*=np.linspace(1,0,1800)**1.5
        y*=g*.11/np.sqrt((y[abs(y)>.02]**2).mean());out+=[y,np.zeros(int(pause*SR))];p=f0(y);al.append(p);print(f'  {len(y)/SR:.2f}s  pitch {np.median(p):.0f} Hz  {tx}')
    z=np.concatenate(out);sf.write(f'{O}/line{i}.wav',z,SR,subtype='FLOAT');print(f'line {i+1}: {len(z)/SR:.2f}s')
p=np.concatenate(al);st=12*np.log2(p/np.median(p));print('overall pitch sd %.1f st, 5-95%% range %.1f st'%(st.std(),np.percentile(st,95)-np.percentile(st,5)))
