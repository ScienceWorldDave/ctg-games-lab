#pragma once
// ASIO binary interface for 64-bit Windows. Only the six selected outputs are opened.
#include "engine.h"
struct Info {int32_t channel,input,active,group,type; char name[32];};
struct Buffer {int32_t input,channel; void *data[2];};
struct Callbacks {
 void (*swap)(int32_t,int32_t);void (*rate)(double);
 int32_t (*message)(int32_t,int32_t,void*,double*);
 void* (*timed)(void*,int32_t,int32_t);
};
static_assert(sizeof(Buffer)==24 && sizeof(Info)==52 && sizeof(Callbacks)==32,"x64 ABI");
using I=int32_t;
struct Asio: IUnknown {
 virtual I init(void*)=0;
 virtual void getDriverName(char*)=0;
 virtual I getDriverVersion()=0;
 virtual void getErrorMessage(char*)=0;
 virtual I start()=0;
 virtual I stop()=0;
 virtual I getChannels(I*,I*)=0;
 virtual I getLatencies(I*,I*)=0;
 virtual I getBufferSize(I*,I*,I*,I*)=0;
 virtual I canSampleRate(double)=0;
 virtual I getSampleRate(double*)=0;
 virtual I setSampleRate(double)=0;
 virtual I getClockSources(void*,I*)=0;
 virtual I setClockSource(I)=0;
 virtual I getSamplePosition(void*,void*)=0;
 virtual I getChannelInfo(Info*)=0;
 virtual I createBuffers(Buffer*,I,I,Callbacks*)=0;
 virtual I disposeBuffers()=0;
 virtual I controlPanel()=0;
 virtual I future(I,void*)=0;
 virtual I outputReady()=0;
};
static Asio *device;
static bool opened,started,ready;
static Atomic resetNeeded,heartbeat;
static Buffer buf[6];
static I types[6],sizeFrames,outDelay;
static int width(int t){
 switch(t){case 16:return 2;case 17:return 3;case 18:case 19:case 24:case 25:case 26:case 27:return 4;case 20:return 8;default:return 0;}
}
static void pack(void *v,int t,int i,float x){
 unsigned char* p=(unsigned char*)v;
 switch(t){
 case 16:((int16_t*)p)[i]=(int16_t)(x*32767);break;
 case 17:{int a=(int)(x*8388607);p+=3*i;p[0]=a;p[1]=a>>8;p[2]=a>>16;break;}
 case 18:((int32_t*)p)[i]=(int32_t)(x*2147483520.f);break;
 case 19:((float*)p)[i]=x;break;
 case 20:((double*)p)[i]=x;break;
 default:{const int scales[]={32767,131071,524287,8388607};((int32_t*)p)[i]=(int32_t)(x*scales[t-24]);}
 }
}
static void swapBuffer(I index,I){
 if((unsigned)index>1)return;
 heartbeat.set(heartbeat.get()+1);
 float block[64][6];
 for(int off=0;off<sizeFrames;off+=64){
  int n=sizeFrames-off;if(n>64)n=64;
  engine.render(block,n);
  for(int j=0;j<6;j++)for(int i=0;i<n;i++)pack(buf[j].data[index],types[j],off+i,block[i][j]);
 }
 if(ready)device->outputReady();
}
static void *timedBuffer(void*,I index,I now){swapBuffer(index,now);return nullptr;}
static void rateChange(double hz){if(hz!=Hz)resetNeeded.set(1);}
static I message(I sel,I value,void*,double*){
 if(sel==1)return value>=2&&value<=6;
 if(sel==2)return 2;
 if(sel>=3&&sel<=6){resetNeeded.set(1);return 1;}
 return 0;
}
static Callbacks callbacks={swapBuffer,rateChange,message,timedBuffer};
static void disconnectAudio(){
 if(device){
  if(started)device->stop();
  if(opened)device->disposeBuffers();
  device->Release();
 }
 device=nullptr;started=opened=ready=false;resetNeeded.set(0);
 engine.reset();
}
static const wchar_t* configure(void* window,const int *routing){
 if(!device->init(window))return L"Driver offline or busy. Check DVS and close other ASIO clients.";
 double rate=0;
 if(device->getSampleRate(&rate)||rate!=Hz)return L"Set DVS to 48 kHz, then restart DVS.";
 I in=0,out=0,lo,hi,step;
 if(device->getChannels(&in,&out)||out<6)return L"Enable at least 8 x 8 channels in DVS.";
 if(device->getBufferSize(&lo,&hi,&sizeFrames,&step)||sizeFrames<1||sizeFrames>65536)return L"Invalid ASIO buffer size.";
 memset(buf,0,sizeof buf);
 for(int i=0;i<6;i++){
  if(routing[i]<1||routing[i]>out)return L"An assigned output is unavailable. Check routing.";
  for(int j=0;j<i;j++)if(routing[i]==routing[j])return L"Choose six distinct outputs.";
  buf[i].channel=routing[i]-1;
 }
 if(device->createBuffers(buf,6,sizeFrames,&callbacks))return L"Cannot open the six outputs. Check DVS format and routing.";
 opened=true;
 for(int j=0;j<6;j++){
  Info info={};info.channel=buf[j].channel;
  if(device->getChannelInfo(&info)||!width(info.type))return L"Unsupported format. Try DVS 24-bit PCM.";
  types[j]=info.type;
  for(auto p:buf[j].data){if(!p)return L"Missing audio buffer.";memset(p,0,width(info.type)*sizeFrames);}
 }
 outDelay=0;device->getLatencies(&in,&outDelay);
 ready=device->outputReady()==0;
 engine.reset();
 if(device->start())return L"ASIO start failed. Verify DVS is running.";
 started=true;return nullptr;
}
