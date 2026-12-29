// Native offline integration test, run from the directory with the audio folder.
#include <assert.h>
#include <initializer_list>
#include <stdio.h>
#include <stdint.h>
#include <math.h>
struct IUnknown { virtual int Release()=0; };
#include "driver.h"
struct Mock:Asio{
 int rate=48000,format=17,calls=0,disposed=0,running=0;
 Callbacks* cb;
 unsigned char storage[16][2][512*8];
 int Release()override{return 0;}
 I init(void*)override{return 1;}
 void getDriverName(char*)override{}
 I getDriverVersion()override{return 2;}
 void getErrorMessage(char*)override{}
 I start()override{running=1;return 0;}
 I stop()override{running=0;return 0;}
 I getChannels(I* a,I* b)override{*a=*b=16;return 0;}
 I getLatencies(I* a,I* b)override{*a=*b=1024;return 0;}
 I getBufferSize(I* a,I* b,I* c,I* d)override{*a=*b=*c=512;*d=0;return 0;}
 I canSampleRate(double)override{return 0;}
 I getSampleRate(double* a)override{*a=rate;return 0;}
 I setSampleRate(double)override{return -1;}
 I getClockSources(void*,I*)override{return -1;}
 I setClockSource(I)override{return -1;}
 I getSamplePosition(void*,void*)override{return -1;}
 I getChannelInfo(Info* a)override{a->type=format;return 0;}
 I createBuffers(Buffer* a,I count,I frames,Callbacks* c)override{
  assert(count==6&&frames==512);cb=c;
  for(int j=0;j<count;j++)for(int q=0;q<2;q++)a[j].data[q]=storage[a[j].channel][q];
  return 0;
 }
 I disposeBuffers()override{disposed++;return 0;}
 I controlPanel()override{return -1;}
 I future(I,void*)override{return -1;}
 I outputReady()override{calls++;return 0;}
} mock;
float block[64][6];
void play(int samples){
 while(samples){int k=samples>64?64:samples;engine.render(block,k);samples-=k;}
}
// Amplitude and phase of the cached bass at exact frequencies.
void verifyBassFilter(){
 constexpr int n=Hz;
 float *tone=new float[2*n];
 const int checks[]={5,22,50,80,100,200,440,1000};
 for(int f:checks){
  for(int i=0;i<n;i++)tone[2*i]=tone[2*i+1]=(float)sin(6.283185307179586*f*i/Hz);
  musicBass::Track t={};assert(t.prepare(tone,n,true));
  double sine=0,cosine=0;
  for(int i=0;i<n;i++){
   sine+=tone[2*i]*t.at(i);
   cosine+=cos(6.283185307179586*f*i/Hz)*t.at(i);
  }
  sine*=2./n;cosine*=2./n;
  printf("%d Hz: %.2f dB\n",f,20*log10(hypot(sine,cosine)));
  assert(fabs(cosine)<.0001);
  if(f==5||f>=440)assert(fabs(sine)<.004);
  if(f==22||f==100)assert(sine>.48&&sine<.51);
  if(f==50)assert(sine>.89&&sine<.93);
  if(f==80)assert(sine>.69&&sine<.73);
  if(f==200)assert(sine<.061);
  assert(t.values[n/musicBass::stride]==t.values[0]);
  free(t.values);
 }
 delete[] tone;
}
void verifyBassRouting(){
 // Every voice uses a single post-fader bass tap. No signal is derived
 // from the five output buses, whose original values must be unchanged.
 ctl.autoWhale.set(0);ctl.evolving.set(0);
 for(int j=0;j<9;j++){
  for(int k=0;k<10;k++)ctl.level[k].set(k==j?100:0);
  engine.reset();
  ctl.push(ShowCrab);ctl.push(Scare);ctl.push(Whale);ctl.push(Invite);
  float peak=0;
  for(int b=0;b<2*Hz/64;b++){
   engine.render(block,64);
   for(auto &frame:block)peak=higher(peak,fabsf(frame[3]));
  }
  printf("%s isolated sub peak %.8f\n",files[j],peak);
  assert(peak>1e-9f);
  ctl.level[j].set(0);play(Hz);
  for(auto &frame:block)assert(frame[3]==0);
 }
 // Exercise the recorded one-shots separately from their backing tracks.
 for(int k:chords){
  for(auto* clip:{&ride[k],&trill[k]}){
   Voice voice={};voice.play(clip);float peak=0;
   for(int i=0;i<clip->n;i++){
    float l=0,r=0,b=0;voice.sample(l,r,b,.6f);
    peak=higher(peak,fabsf(b));
    assert(fabsf(b-clip->bass.at(i)*.6f*shape(i/950.f))<1e-6f);
   }
   assert(peak>0);
  }
 }
 for(int i=0;i<LayerCount;i++)ctl.level[i].set(initial[i]);
 float reference[64][6];
 ctl.level[BassSend].set(0);engine.reset();play(Hz);engine.render(reference,64);
 ctl.level[BassSend].set(50);engine.reset();play(Hz);engine.render(block,64);
 bool sent=false;
 for(int i=0;i<64;i++){
  for(int j=0;j<6;j++)if(j!=3)assert(block[i][j]==reference[i][j]);
  assert(reference[i][3]==0);
  sent|=fabsf(block[i][3])>.00001f;
 }
 assert(sent);
 ctl.trim[3].set(0);play(Hz);
 for(auto& frame:block)assert(frame[3]==0);
 ctl.trim[3].set(100);ctl.level[BassSend].set(0);
 engine.reset();ctl.push(Dive);play(Hz*2);
 bool dropped=false;
 for(auto& frame:block)dropped|=fabsf(frame[3])>.001f;
 assert(dropped);
 ctl.level[BassSend].set(50);ctl.level[9].set(0);
 engine.reset();ctl.push(Dive);play(105600);play(64);
 bool steady=false;
 for(auto& frame:block)steady|=fabsf(frame[3])>.00001f;
 assert(steady);
 ctl.level[9].set(initial[9]);ctl.autoWhale.set(1);
 puts("Bass sends, original main channels, independent mute and LFE trim passed");
}
int main(int argc,char** argv){
 verifyBassFilter();
 if(argc>1){
  FILE *f=fopen(argv[1],"rb");assert(f);int size,counts[Count]={},off=0;
  unsigned char p[256];
  while((size=fgetc(f))>0){
   assert(fread(p,1,size,f)==(size_t)size);int i=parseOSC(p,size);
   if(i>=0)counts[i]++;else off++;
   for(int j=0;j<size;j++)assert(parseOSC(p,j)==-1);
  }
  for(int i=0;i<Count;i++)assert(counts[i]==1);
  assert(off==Count);puts("All VisVis pulses accepted once, releases and truncated packets rejected");
 }
 arrangement.load();
 assert(arrangement.count>0);
 Arrangement broken={};
 FILE *bad=tmpfile();assert(bad);
 fputs("Section,Pad,Ukulele,Drums,Mandolin,Flute\nGood,1,2,3,4,5\nBad,101,2,3,4,5\n",bad);
 rewind(bad);assert(!broken.read(bad)&&!broken.count);fclose(bad);
 float weights[5];assert(broken.sample(0,1,weights)==-1);
 for(float w:weights)assert(w==1);
 for(int row=0;row<arrangement.count;row++){
  int64_t start=int64_t(row)*Arrangement::duration;
  assert(arrangement.sample(start+8*Hz,1,weights)==row);
  for(int j=0;j<5;j++)assert(fabsf(100*weights[j]-arrangement.rows[row].level[j])<.001f);
  if(row){
   arrangement.sample(start,1,weights);
   for(int j=0;j<5;j++)assert(fabsf(100*weights[j]-arrangement.rows[row-1].level[j])<.001f);
  }
 }
 for(int j=0;j<3;j++){
  int positive=0;
  for(int i=j*Hz+1;i<=(j+1)*Hz;i++)positive+=speakerTone(3,i-1)<=0&&speakerTone(3,i)>0;
  assert(fabs(positive-(58-26*(j+.5)/3))<=1.1);
  printf("LFE second %d: %d cycles\n",j+1,positive);
 }
 assert(loadMusic());
 for(int i=0;i<LayerCount;i++)ctl.level[i].set(initial[i]);
 for(auto &t:ctl.trim)t.set(100);
 ctl.master.set(100);ctl.autoWhale.set(1);
 const int* map=roomOutputs;
 for(int i=0;i<6;i++)assert(map[speakerOrder[i]]==11+i);
 mock.rate=44100;device=&mock;assert(configure(nullptr,map));mock.rate=Hz;
 assert(!configure(nullptr,map));assert(started&&mock.running);
 for(int i=0;i<6;i++)assert(buf[i].channel==map[i]-1);
 ctl.testing.set(1);
 for(int j=0;j<6;j++){
  ctl.testSpeaker.set(1+j);
  for(int k=0;k<25;k++)mock.cb->swap(k%2,0);
  for(int b=0;b<16;b++){
   bool nonzero=false;for(int i=0;i<512*3;i++)nonzero|=mock.storage[b][0][i]!=0;
   assert(nonzero==(b==map[j]-1));
  }
 }
 assert(mock.calls==151);
 ctl.testing.set(0);
 for(int k=0;k<100;k++)mock.cb->swap(k%2,0);
 auto hasSub=[](){
  for(int i=0;i<512*3;i++)if(mock.storage[15][1][i])return true;
  return false;
 };
 assert(hasSub()); // Only ordinary music is running on the physical sub output.
 ctl.level[BassSend].set(0);
 for(int k=0;k<100;k++)mock.cb->swap(k%2,0);
 assert(!hasSub());ctl.level[BassSend].set(initial[BassSend]);
 assert(mock.cb->message(3,0,nullptr,nullptr)==1&&resetNeeded.get());disconnectAudio();
 assert(mock.disposed&&!mock.running);
 puts("Driver open, 48k guard, non-contiguous mapping, 6 isolated tones, reset and teardown passed");
 ctl.testing.set(0);
 verifyBassRouting();
 for(int t=16;t<=27;t++)if(width(t)){
  alignas(8) unsigned char p[10]={};pack(p,t,0,-.5f);assert(p[width(t)-1] & 128);
 }
 engine.reset();ctl.push(StartRay);play(crossing-105600);ctl.push(Dive);play(105600-64);
 assert(engine.subPos==crossing-64);play(64);assert(engine.subPos==crossing);
 play(64);for(auto &v:block)assert(v[3]==0);
 play(Hz/10);for(auto &v:block)assert(v[3]==0);
 play(Hz*2);
 bool back=false;
 for(auto &v:block)back|=fabsf(v[3])>.00001f;
 assert(back);
 engine.reset();ctl.lead.set(30);ctl.push(Dive);play(105600-1440-64);assert(engine.subPos==crossing-64);
 play(64);assert(engine.subPos==crossing);ctl.lead.set(0);
 engine.reset();ctl.push(Dive);play(Hz);ctl.push(Pass);play(64);for(auto &v:block)assert(v[3]==0);
 puts("Manta 5.775 s full cue, 2.2 s short cue, advance and pass cutoff passed");
 engine.reset();
 float peaks[6]={};double rms[6]={};
 for(int i=0;i<loop;i+=64){
  if(i%(16*Hz)==0)for(int c=1;c<Count;c++)if(c!=Dive&&c!=Pass&&c!=HideCrab)ctl.push(c);
  engine.render(block,64);
  for(auto &frame:block)for(int j=0;j<6;j++){
   assert(isfinite(frame[j])&&fabsf(frame[j])<=.971f);
   peaks[j]=higher(peaks[j],fabsf(frame[j]));rms[j]+=frame[j]*frame[j];
  }
 }
 assert(ctl.position.get()==0);
 for(int j=0;j<6;j++){assert(peaks[j]>.01f);printf("ch%d peak %.5f rms %.6f\n",j+1,peaks[j],sqrt(rms[j]/loop));}
 ctl.evolving.set(1);ctl.autoWhale.set(0);
 engine.reset();
 int padRest=0,drumRest=0,padMax=0,drumMax=0;
 float low=1,high=0,subPeak=0;double subPower=0;
 for(int sec=0;sec<arrangement.count*16+16;sec++){
  double power=0;
  for(int chunk=0;chunk<Hz/64;chunk++){
   engine.render(block,64);
   for(auto& frame:block){
    for(int j=0;j<6;j++){
     float x=frame[j];assert(isfinite(x)&&fabsf(x)<1);
     if(j==3){subPeak=higher(subPeak,fabsf(x));subPower+=x*x;}
     else power+=x*x;
    }
   }
  }
  assert(ctl.section.get()==(sec/16)%arrangement.count);
  float rms=sqrt(power/(5*Hz));
  if(rms<low)low=rms;
  if(rms>high)high=rms;
  padRest=engine.gain[0]==0?padRest+1:0;
  drumRest=engine.gain[6]==0?drumRest+1:0;
  if(padRest>padMax)padMax=padRest;
  if(drumRest>drumMax)drumMax=drumRest;
 }
 printf("Arrangement %d sections. Longest rests: pad %ds, drums %ds. RMS %.5f to %.5f\n",
        arrangement.count,padMax,drumMax,low,high);
 printf("Music alone on sub: peak %.5f rms %.5f\n",subPeak,sqrt(subPower/((arrangement.count+1)*16*Hz)));
 assert(subPeak>.01f&&subPeak<.78f);
 assert(low>.0001f&&padMax>=16&&drumMax>=16);
 int64_t prev=engine.frame;
 ctl.evolving.set(0);play(4*Hz);
 assert(engine.frame==prev+4*Hz&&engine.evolution==0);
 assert(fabsf(engine.gain[0]-.83f)<.001f&&fabsf(engine.gain[6]-.77f*.88f)<.001f);
 ctl.evolving.set(1);engine.reset();
 ctl.push(ShowCrab);play(Hz);assert(engine.crabGain>.27f);
 ctl.push(Wave);play(64);assert(engine.greeting.sound&&engine.greeting.pos==64);
 ctl.push(HideCrab);ctl.push(Whale);ctl.push(Scare);ctl.push(StartRay);play(4*Hz);
 assert(engine.gain[4]>.8f&&engine.flight.pos==4*Hz&&engine.subPos==4*Hz);
 ctl.mute.set(1);play(Hz);
 for(auto &frame:block)for(float x:frame)assert(x==0);
 puts("All tests passed");
}
