#pragma once
// Five continuous parts. Animal voices use their own OSC envelopes in engine.h.
// The audio thread only reads this table after startup. No file IO during playback.
struct Section { char name[21]; int level[5]; };
struct Arrangement {
 static constexpr int limit=96, duration=16*Hz;
 Section rows[limit];
 int count;
 bool read(FILE *f){
  count=0;
  char line[192];
  if(!f || !fgets(line,sizeof line,f))return false;
  line[strcspn(line,"\r\n")]=0;
  if(strcmp(line,"Section,Pad,Ukulele,Drums,Mandolin,Flute"))return false;
  int num=0;
  while(fgets(line,sizeof line,f)){
   line[strcspn(line,"\r\n")]=0;
   if(!line[0])continue;
   char* sep=strchr(line,',');
   if(num==limit||!sep||sep==line||sep-line>20)return false;
   Section &row=rows[num++];
   *sep=0;
   for(char *c=line;*c;c++)if(*c<32||*c>126)return false;
   strcpy(row.name,line);
   for(int i=0;i<5;i++){
    char* start=sep+1;
    if(*start<'0'||*start>'9')return false;
    long v=strtol(start,&sep,10);
    if(v<0||v>100||*sep!=(i<4?',':0))return false;
    row.level[i]=(int)v;
   }
  }
  if(ferror(f)||!num)return false;
  count=num;
  return true;
 }
 void load(){
  FILE *f=fopen("arrangement.csv","rb");
  read(f);
  if(f)fclose(f);
 }
 // Independent 16-second periods stay on the chord grid across the 256 s wrap.
 int sample(int64_t frame,float blend,float *levels)const{
  for(int j=0;j<5;j++)levels[j]=1;
  if(!count)return -1;
  const int index=(int)((frame/duration)%count);
  const Section &to=rows[index],&from=frame<duration?to:rows[(index+count-1)%count];
  const float t=(frame%duration)/(float)Hz;
  constexpr float fade[]={7.5f,3.8f,2.0f,4.8f,5.6f};
  for(int j=0;j<5;j++){
   float s=shape(t/fade[j]);
   float weight=(from.level[j]+s*(to.level[j]-from.level[j]))*.01f;
   levels[j]=1+blend*(weight-1);
  }
  return index;
 }
} arrangement;
