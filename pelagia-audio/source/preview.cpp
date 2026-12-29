// Desktop review rendering. Use the same source recordings, envelopes and
// six channels as the player, then fold them down after the output stage.
#include "engine.h"
struct Event { double second; int cue; };
const Event audition[]={
 {5.55,ShowCrab},{10.04,Whale},{23,Wave},{32,Visitor},{39,Scare},
 {65,Invite},{71.225,StartRay},{74.8,Dive},{77,Pass},{90,Flush},
 {98,Curious},{115,HideCrab},{143,Scare},{155,ShowCrab},{159,Wave},
 {168.04,Whale},{182,Visitor},{198,Scare},{217,Reach},{228,Wave},
 {235,HideCrab},{252,Invite},{264.225,StartRay},{267.8,Dive},{270,Pass},
 {293,ShowCrab},{295,Wave},{307,Scare},{326.04,Whale},{339,HideCrab}
};
int main(int argc,char** argv){
 if(argc!=2)return 1;
 arrangement.load();
 if(!arrangement.count||!loadMusic())return 2;
 FILE *f=fopen(argv[1],"wb");if(!f)return 3;
 for(int i=0;i<LayerCount;i++)ctl.level[i].set(initial[i]);
 for(auto& t:ctl.trim)t.set(100);
 ctl.evolving.set(1);ctl.master.set(100);engine.reset();
 const int64_t length=(int64_t)arrangement.count*Arrangement::duration;
 float b[64][6],stereo[64][2],peak=0;
 size_t k=0;
 for(int64_t at=0;at<length;at+=64){
  while(k<sizeof(audition)/sizeof(Event)&&audition[k].second*Hz<=at)ctl.push(audition[k++].cue);
  engine.render(b,64);
  for(int i=0;i<64;i++){
   const float fade=shape((length-at-i)/(4.f*Hz))*shape((at+i)/(.45f*Hz));
   for(int j=0;j<2;j++){
    float x=fade*(b[i][j]+.65f*b[i][j+4]+.65f*b[i][2]+.7f*b[i][3]);
    stereo[i][j]=x;peak=higher(peak,fabsf(x));
   }
  }
  if(fwrite(stereo,sizeof stereo,1,f)!=1)return 4;
 }
 fprintf(stderr,"Stereo peak %.5f\n",peak);
 return fclose(f)?5:0;
}
