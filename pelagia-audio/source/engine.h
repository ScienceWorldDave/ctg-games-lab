#pragma once
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include "dr_mp3.h"
constexpr int Hz=48000, loop=256*Hz, crossing=277204;
const char* files[]={"pad","fish","crab","ray","shark","uke","drums","mando","flute"};
// Logical channel order is L, R, C, LFE, Ls, Rs. The installed sub is the last output.
constexpr int roomOutputs[]={11,12,13,16,14,15};
constexpr int speakerOrder[]={0,1,2,4,5,3};
// Append controls to keep the previous room.ini indices stable.
enum {BassSend=10,LayerCount};
const int initial[LayerCount]={83,93,69,85,87,74,77,66,64,70,50};
#include "bass.h"
const int chords[]={2,7,7,2,2,9,7,7,2,7,10,2,5,0,7,7,2,7,2,4,2,9,0,7,10,5,7,7,2,7,7,2};
enum Cue {Ping,Visitor,Scare,Curious,Jump,Invite,Dive,Pass,Pearl,Flush,Chest,Reach,CloseChest,Return,Bury,StartRay,ShowCrab,HideCrab,Wave,Whale,Count};
const char* paths[]={"test","visitor/enter","school/scare","school/curious","jump/cavitation","manta/approach","manta/dive","manta/pass","pearl","flounder/scurry","chest/open","octopus/reach","chest/close","flounder/return","flounder/bury","manta/start","crab/show","crab/hide","crab/wave","whale/approach"};
// Pulses are single OSC int32s from network.mjs. Ignore trailing zero releases.
int parseOSC(const unsigned char* p,int n){
 if(n<16||n>128||n%4||p[0]!='/') return -1;
 int len=0; while(len<n&&p[len])len++;
 int a=(len+4)&~3;
 if(a+8!=n||memcmp(p+a,",i\0\0",4))return -1;
 for(int k=len;k<a;k++)if(p[k])return -1;
 if(memcmp(p+a+4,"\0\0\0\1",4))return -1;
 const char* s=(const char*)p;
 if(!strcmp(s,"/ctg/test"))return Ping;
 if(strncmp(s,"/ctg/pelagia/",13))return -1;
 for(int k=1;k<Count;k++)if(!strcmp(s+13,paths[k]))return k;
 return -1;
}
struct Atomic{
 int v;
 int get()const{return __atomic_load_n(&v,__ATOMIC_ACQUIRE);}
 void set(int x){__atomic_store_n(&v,x,__ATOMIC_RELEASE);}
 int take(){return __atomic_exchange_n(&v,0,__ATOMIC_ACQ_REL);}
};
struct Control {
 Atomic evolving,section;
 Atomic level[LayerCount],trim[6],master,mute,autoWhale,position,meters[6],lead,testing,testSpeaker;
 int queue[256]; Atomic tail,head;
 bool push(int cue){
  int end=tail.get(),next=(end+1)&255;
  if(next==head.get())return false;
  queue[end]=cue;tail.set(next);return true;
 }
 int pop(){
  int at=head.get();if(at==tail.get())return -1;
  int cue=queue[at];head.set((at+1)&255);return cue;
 }
} ctl={};
struct Sound{
 float *pcm; int n; musicBass::Track bass;
 bool load(const char* name,int expect=0){
  char path[90];snprintf(path,sizeof path,"audio/%s.mp3",name);
  drmp3 mp;
  if(!drmp3_init_file(&mp,path,NULL))return false;
  int cap=expect?expect:14*Hz;
  pcm=(float*)malloc((size_t)cap*2*sizeof(float));
  if(pcm&&mp.sampleRate==Hz&&mp.channels==2)n=(int)drmp3_read_pcm_frames_f32(&mp,cap,pcm);
  drmp3_uninit(&mp);
  return (expect?n==expect:n>=2*Hz)&&bass.prepare(pcm,n,expect!=0);
 }
} beds[9],ride[11],trill[11];
int16_t drop[crossing];
bool loadMusic(){
 for(int i=0;i<9;i++)if(!beds[i].load(files[i],i==6?16*Hz:loop))return false;
 for(int k:chords)if(!ride[k].pcm){
  char name[30];sprintf(name,"ride%d",k);if(!ride[k].load(name)||ride[k].n<12*Hz)return false;
  sprintf(name,"trill%d",k);if(!trill[k].load(name))return false;
 }
 FILE *f=fopen("audio/drop.wav","rb");if(!f)return false;
 unsigned char header[44];
 bool ok=fread(header,1,44,f)==44&&!memcmp(header,"RIFF",4)&&!memcmp(header+36,"data",4)&&
  fread(drop,2,crossing,f)==crossing;
 fclose(f);return ok;
}
inline float shape(float x){return x<=0?0:x>=1?1:x*x*(3-2*x);}
#include "arrangement.h"
inline float swell(float t,float len,float attack,float release){return shape(t/attack)*shape((len-t)/release);}
inline float higher(float a,float b){return a>b?a:b;}
inline float limit(float x){
 float a=fabsf(x); if(a<=.78f)return x;
 float y=a-.78f;return copysignf(.78f+.19f*y/(.19f+y),x);
}
// A three-second sweep through the useful sub range, phase continuous.
// Other speakers keep the short 440 Hz identification tone.
inline float speakerTone(int channel,int sample){
 const bool sub=channel==3;
 const float t=sample/(float)Hz,d=sub?3.f:1.f;
 const float cycles=sub?t*(58.f-26.f*t/(2*d)):440.f*t;
 return .085f*swell(t,d,.07f,.12f)*sinf(6.2831853f*cycles);
}
struct Voice{
 Sound* sound; int pos,fade;
 void play(Sound* s,int off=0){sound=s;pos=off;fade=0;}
 void sample(float &l,float &r,float &bass,float gain){
  if(sound&&pos<sound->n){
   gain*=shape(fade++/950.f);
   bass+=gain*sound->bass.at(pos);
   l=sound->pcm[2*pos]*gain;r=sound->pcm[2*pos+1]*gain;pos++;
  }
 }
};
struct Engine{
 int64_t frame,when[Count]; Voice flight,greeting;
 int subPos,subFade,releaseAge,test,elapsed; bool visible,externalWhale;
 float evolution,crabGain,rayGain,gain[LayerCount],out[6],program,master,tailLevel[6];
 void reset(){
  memset(this,0,sizeof *this);
  for(auto &v:when)v=-100000000;
  subPos=crossing;releaseAge=2*Hz;test=-1;
  evolution=ctl.evolving.get()?1.f:0.f;ctl.section.set(0);
  ctl.head.set(ctl.tail.get());ctl.testSpeaker.set(0);ctl.position.set(0);
  for(auto &m:ctl.meters)m.set(0);
 }
 float age(int c){return (frame-when[c])/(float)Hz;}
 int key(int offset){return chords[((frame+offset)%loop)/(8*Hz)];}
 void event(int c){
  if(c<=0||c>=Count)return;
  int lead=ctl.lead.get()*48;
  if(age(c)<.105f&&c!=ShowCrab&&c!=HideCrab)return;
  if(c==StartRay||c==Dive){
   if(age(Pass)<1)return;
   int off=(c==Dive?crossing-105600:0)+lead;
   if(c==Dive&&age(StartRay)<5&&flight.sound){
    // Keep the bell phrase intact. Lock the bass cutoff to the actual dive.
    if(abs(subPos-off)>960){subPos=off;subFade=0;}
   }else{
    flight.play(&ride[key(crossing-off)],off);subPos=off;subFade=0;
   }
  }
  if(c==Pass){
   if(subPos<crossing){subPos=crossing;releaseAge=0;}
   when[Invite]=-100000000;
  }
  if(c==ShowCrab)visible=true;
  if(c==HideCrab)visible=false;
  if(c==Wave&&age(Wave)>.65f)greeting.play(&trill[key(28800)]);
  if(c==Whale)externalWhale=true;
  when[c]=frame;
 }
 // Keep the original drop direct. Make space for the descent, hold the
 // cutoff briefly, then ease the music back. Muting the drop disables ducking.
 float subMix(float bass){
  const float amount=gain[3]*gain[9];
  float envelope=1,dropSample=0;
  if(subPos<crossing){
   const float t=subPos/(float)Hz;
   envelope=1-.7f*shape((t-3.535f)/1.35f)-.3f*shape((t-5.365f)/.36f);
   dropSample=drop[subPos++]*(1.04f/32768)*gain[3]*gain[9]*shape(subFade++/600.f);
   if(subPos==crossing)releaseAge=0;
  }else if(releaseAge<2*Hz){
   envelope=shape((releaseAge++/(float)Hz-.15f)/1.10f);
  }
  const float duck=shape(amount*8.f);
  return dropSample+bass*gain[BassSend]*(1-(1-envelope)*duck);
 }
 // Render at most 64 frames per slice. No I/O or allocation on the ASIO thread.
 void render(float (*dst)[6],int n){
  int c; while((c=ctl.pop())>=0)event(c);
  int button=ctl.testSpeaker.take();
  if(button){test=button-1;elapsed=0;}
  bool testing=ctl.testing.get()!=0;
  if(!testing)test=-1;
  float target[LayerCount];for(int j=0;j<LayerCount;j++)target[j]=ctl.level[j].get()*.01f;
  float fish=higher(swell(age(Scare),4.36f,.105f,3.51f),swell(age(Jump),4.36f,.105f,3.51f));
  fish=higher(fish,.67f*swell(age(Flush),3,.16f,2));
  fish=higher(fish,.29f*swell(age(Pearl),6,.64f,4));
  target[1]*=.018f+.982f*fish;
  float whale=swell(age(Whale),14.5f,4.16f,9.5f);
  if(externalWhale&&age(Whale)>170)externalWhale=false;
  if(!externalWhale&&ctl.autoWhale.get()){
   float a=((frame+79*Hz-681600)%(158*Hz)/(float)Hz-79)/11.8f;
   whale=higher(whale,expf(-a*a));
  }
  target[4]*=.027f+.973f*whale;
  float motion=.045f+.23f*swell(age(Invite),70,3,28)+.09f*swell(age(Reach),7,1,5);
  float crab=visible?.285f:.285f*swell(age(Wave),5,.18f,2);
  // Keep the existing faders and mutes authoritative. Blend changes to the
  // arrangement switch over three seconds without moving the backing clock.
  const float step=n/(3.f*Hz);
  evolution+=ctl.evolving.get()?step:-step;
  if(evolution>1)evolution=1;
  if(evolution<0)evolution=0;
  float scene[5];
  ctl.section.set(arrangement.sample(frame,shape(evolution),scene));
  target[0]*=scene[0];
  float extra=higher(swell(age(Visitor),8,.7f,5),swell(age(Chest),5,.34f,4));
  // The brief interaction accents can still answer in sparse passages.
  target[5]*=.88f*scene[1]+.30f*extra;
  target[6]*=.88f*scene[2]+.32f*higher(swell(age(CloseChest),3,.1f,2),swell(age(Bury),3,.1f,2));
  target[7]*=.93f*scene[3]+.26f*swell(age(Return),6,.5f,4);
  target[8]*=.90f*scene[4]+.30f*swell(age(Curious),7,1,5);
  float m=ctl.mute.get()?0:.01f*ctl.master.get();
  float trims[6];for(int j=0;j<6;j++)trims[j]=ctl.trim[j].get()*.01f;
  float peaks[6]={};
  for(int i=0;i<n;i++,frame++){
   master+=.002f*(m-master);program+=.001f*((testing?0.f:1.f)-program);
   if(master<1e-9f)master=0;
   if(program<1e-9f)program=0;
   float y[6]={},bass=0;
   for(int j=0;j<LayerCount;j++){
    gain[j]+=(target[j]-gain[j])*.00085f;
    if(gain[j]<1e-9f)gain[j]=0;
   }
   crabGain+=.00019f*(crab-crabGain); rayGain+=.00019f*(motion-rayGain);
   if(crabGain<1e-9f)crabGain=0;
   int at=frame%loop;
   // Front, phantom-to-center send and independent surround send per instrument.
   static const float mix[9][3]={{.77f,.06f,.58f},{.54f,.07f,.78f},{.68f,.48f,.19f},{.57f,.07f,.71f},
    {.70f,.42f,.46f},{.86f,.20f,.12f},{.76f,.30f,.27f},{.53f,.09f,.68f},{.63f,.50f,.21f}};
   for(int j=0;j<9;j++){
    int ix=(j==6?at%(16*Hz):at)*2;
    float g=gain[j]*(j==2?crabGain:j==3?rayGain:1.f);
    bass+=g*beds[j].bass.at(ix/2);
    float l=beds[j].pcm[ix]*g,r=beds[j].pcm[ix+1]*g;
    y[0]+=l*mix[j][0];y[1]+=r*mix[j][0];y[2]+=(l+r)*.5f*mix[j][1];
    y[4]+=l*mix[j][2];y[5]+=r*mix[j][2];
   }
   float l=0,r=0;
   greeting.sample(l,r,bass,gain[2]*.91f);
   y[0]+=.75f*l;y[1]+=.75f*r;y[2]+=.20f*(l+r);
   l=r=0;float pan=shape((flight.pos/(float)Hz-3.5f)/4.5f);
   flight.sample(l,r,bass,gain[3]*1.12f);
   y[0]+=l*(.24f+.67f*pan);y[1]+=r*(.24f+.67f*pan);
   y[4]+=l*(.91f-.67f*pan);y[5]+=r*(.91f-.67f*pan);
   y[2]+=.15f*(l+r)*4*pan*(1-pan);
   y[3]=subMix(bass);
   for(int j=0;j<6;j++){
    out[j]+=.001f*(trims[j]-out[j]);
    if(out[j]<1e-9f)out[j]=0;
    float input=y[j]*program;
    if(test==j&&elapsed<(test==3?3*Hz:Hz))input+=speakerTone(test,elapsed++);
    dst[i][j]=limit(input*master*out[j]);
    peaks[j]=higher(peaks[j],fabsf(dst[i][j]));
   }
  }
  for(int j=0;j<6;j++){
   tailLevel[j]=higher(peaks[j],tailLevel[j]*(1-n/13000.f));if(tailLevel[j]<1e-9f)tailLevel[j]=0;ctl.meters[j].set((int)(tailLevel[j]*100000));
  }
  ctl.position.set((frame%loop)/Hz);
 }
} engine;
