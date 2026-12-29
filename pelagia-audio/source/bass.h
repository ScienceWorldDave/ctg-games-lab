#pragma once
// Derive one bass track per stereo recording at load time. The mono tap is
// taken BEFORE the stereo pair is distributed to front, centre and surrounds.
// This keeps its level independent of the number of speaker sends and panning.
namespace musicBass {
constexpr int stride=8; // 6 kHz cache. Filter first, then sample every eighth frame.
constexpr int pad=Hz/4;
constexpr double lowHz=22,highHz=100;

struct Biquad {
 double b0,b1,b2,a1,a2,s1,s2;
 Biquad(double hz,bool highpass):s1(0),s2(0){
  const double k=tan(3.141592653589793*hz/Hz);
  const double d=1/(1+sqrt(2.)*k+k*k);
  b0=(highpass?1:k*k)*d;b1=highpass?-2*b0:2*b0;b2=b0;
  a1=2*(k*k-1)*d;a2=(1-sqrt(2.)*k+k*k)*d;
 }
 double tick(double x){
  const double y=b0*x+s1;
  s1=b1*x-a1*y+s2;s2=b2*x-a2*y;
  return y;
 }
};

// Forward and reverse Butterworth passes leave musical bass in phase with
// the full-range signal. Loops get wrapped padding. One-shots get silence.
inline void filter(float* x,int n,int direction){
 Biquad hp(lowHz,true),lp(highHz,false);
 int i=direction>0?0:n-1;
 for(int k=0;k<n;k++,i+=direction)
  x[i]=(float)lp.tick(hp.tick(x[i]));
}
struct Track {
 float* values;
 bool prepare(const float* pcm,int n,bool looping){
  if(n<pad)return false;
  const int total=n+2*pad,points=(n+stride-1)/stride;
  float* x=(float*)calloc(total,sizeof(float));
  if(!x)return false;
  for(int i=0;i<n;i++)x[pad+i]=.5f*(pcm[2*i]+pcm[2*i+1]);
  if(looping){
   memcpy(x,x+n,pad*sizeof(float));
   memcpy(x+pad+n,x+pad,pad*sizeof(float));
  }
  filter(x,total,1);filter(x,total,-1);
  values=(float*)malloc((points+1)*sizeof(float));
  if(values){
   for(int i=0;i<points;i++)values[i]=x[pad+i*stride];
   values[points]=looping?values[0]:0;
  }
  free(x);
  return values!=nullptr;
 }
 float at(int frame)const{
  const int i=frame/stride;
  const float fraction=(frame%stride)/(float)stride;
  return values[i]+(values[i+1]-values[i])*fraction;
 }
};
}
