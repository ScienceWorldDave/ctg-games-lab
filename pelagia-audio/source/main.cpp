#include "win.h"
static const int W=946,H=649;
HWND win,widgets[250],audioLine,netLine,clockLine,sceneLine,logBox,masterValue,values[LayerCount],meters[6],labels[6];
int pages[250],total,page,building;
HFONT normal,bold,title;
HBRUSH base,deep;
COLORREF navy=RGB(9,40,54),paper=RGB(241,247,246),teal=RGB(0,117,115);
const wchar_t* layers[]={L"Open water   /   Pad",L"Fish   /   Glockenspiel",L"Crabs   /   Accordion",L"Manta   /   Metallophone",L"Whale shark   /   Brass",L"Ukulele",L"Slit drums",L"Mandolin",L"Flute",L"Manta   /   Sub drop",L"Music to sub"};
const wchar_t* speakers[]={L"Left",L"Right",L"Centre",L"Sub / LFE",L"Left surround",L"Right surround"};
const wchar_t* abbr[]={L"L",L"R",L"C",L"LFE",L"Ls",L"Rs"};
enum {Live=1,Setup,Go,Stop,Master,Mute,Check,Save,Enable,DriverList,Bind,Peer,Port,Lead,Logon,Fallback,Rescan,Evolve,RoomMap,Volume=30,On=50,Route=70,Trim=80,Tone=90,Trigger=100};
struct Settings{
 wchar_t id[64],ip[32],peer[32];int port,lead,connect,logon,map[6],trim[6];
} cfg;
wchar_t ini[MAX_PATH+64],exe[MAX_PATH+1],status[256];
bool active=false,music=false;
DWORD retry,watch,dueNet,refresh;
int count,lastBeat,received,filtered,lost;
HANDLE loader;
HWND get(int id){return GetDlgItem(win,id);}
int send(HWND h,UINT msg,WPARAM w=0,LPARAM l=0){return (int)SendMessage(h,msg,w,l);}
int control(int id,UINT msg,WPARAM w=0,LPARAM l=0){return send(get(id),msg,w,l);}
void check(int id,int yes){control(id,BM_SETCHECK,yes?BST_CHECKED:0);}
int checked(int id){return control(id,BM_GETCHECK)==BST_CHECKED;}
void say(HWND h,const wchar_t* s){
 wchar_t prev[300];GetWindowText(h,prev,300);if(wcscmp(prev,s))SetWindowText(h,s);
}
void notify(const wchar_t* s){MessageBox(win,s,L"Pelagia Audio",MB_ICONINFORMATION);}
HWND widget(const wchar_t* cls,const wchar_t* text,int x,int y,int w,int h,int id,DWORD flags,HFONT font=nullptr){
 HWND a=CreateWindowEx(0,cls,text,WS_CHILD|flags,x,y,w,h,win,(HMENU)(INT_PTR)id,GetModuleHandle(NULL),NULL);
 send(a,WM_SETFONT,(WPARAM)(font?font:normal));
 widgets[total]=a;pages[total++]=building;return a;
}
HWND label(const wchar_t* s,int x,int y,int w,bool heavy=false,int height=24){
 return widget(L"STATIC",s,x,y,w,height,0,SS_LEFT|SS_NOPREFIX|SS_CENTERIMAGE,heavy?bold:normal);
}
void button(int id,const wchar_t* s,int x,int y,int w,bool toggle=false){
 widget(L"BUTTON",s,x,y,w,30,id,WS_TABSTOP|(toggle?BS_AUTOCHECKBOX:BS_PUSHBUTTON));
}
void edit(int id,int x,int y,int w,bool numeric=true){
 widget(L"EDIT",L"",x,y,w,25,id,ES_CENTER|WS_BORDER|WS_TABSTOP|(numeric?ES_NUMBER:0));
 control(id,EM_SETLIMITTEXT,numeric?5:15);
}
void slider(int id,int x,int y,int w){
 widget(TRACKBAR_CLASS,L"",x,y,w,28,id,TBS_HORZ|TBS_NOTICKS|WS_TABSTOP);
 control(id,TBM_SETRANGE,TRUE,MAKELPARAM(0,100));
}
int pos(int id){return control(id,TBM_GETPOS);}
void slide(int id,int v){control(id,TBM_SETPOS,TRUE,v);}
void percent(HWND h,int v){wchar_t s[20];swprintf(s,20,L"%d%%",v);say(h,s);}
void sync(){
 ctl.master.set(pos(Master));percent(masterValue,pos(Master));ctl.mute.set(checked(Mute));ctl.autoWhale.set(checked(Fallback));
 ctl.testing.set(checked(Check));ctl.evolving.set(checked(Evolve));
 for(int i=0;i<LayerCount;i++){ctl.level[i].set(checked(On+i)?pos(Volume+i):0);percent(values[i],pos(Volume+i));}
 for(int i=0;i<6;i++)EnableWindow(get(Tone+i),started&&checked(Check));
 EnableWindow(get(Go),!active);EnableWindow(get(Stop),active);
}
void show(int p){
 page=p;
 for(int i=0;i<total;i++)ShowWindow(widgets[i],!pages[i]||pages[i]==page?SW_SHOW:SW_HIDE);
 EnableWindow(get(Live),p!=Live);EnableWindow(get(Setup),p!=Setup);
 InvalidateRect(win,NULL,TRUE);
}
bool isDante(const wchar_t* name){
 for(;*name;name++)if(!_wcsnicmp(name,L"dante",5))return true;
 return false;
}
void scan(){
 count=enumerateDrivers();control(DriverList,CB_RESETCONTENT);
 int sel=-1;
 for(int i=0;i<count;i++){
  control(DriverList,CB_ADDSTRING,0,(LPARAM)drivers[i].label);
  if(*cfg.id?!_wcsicmp(cfg.id,drivers[i].clsid):isDante(drivers[i].label))sel=i;
 }
 if(!count)control(DriverList,CB_ADDSTRING,0,(LPARAM)L"No x64 ASIO drivers found");
 control(DriverList,CB_SETCURSEL,count?sel:0);
}
int readInt(const wchar_t* key,int def,int lo,int hi){
 int v=(int)GetPrivateProfileInt(L"Pelagia",key,def,ini);return (v<lo||v>hi)?def:v;
}
void readSettings(){
 *ini=0;SHGetFolderPath(NULL,CSIDL_LOCAL_APPDATA|CSIDL_FLAG_CREATE,NULL,0,ini);
 wcscat(ini,L"\\PelagiaAudio");CreateDirectory(ini,NULL);wcscat(ini,L"\\room.ini");
 GetPrivateProfileString(L"Pelagia",L"driver",L"",cfg.id,64,ini);
 GetPrivateProfileString(L"Pelagia",L"bind",L"0.0.0.0",cfg.ip,32,ini);
 GetPrivateProfileString(L"Pelagia",L"visvis",L"",cfg.peer,32,ini);
 cfg.port=readInt(L"port",9000,1,65535);cfg.lead=readInt(L"lead",0,0,250);
 cfg.connect=readInt(L"connect",0,0,1);cfg.logon=readInt(L"logon",0,0,1);
 SetWindowText(get(Bind),cfg.ip);SetWindowText(get(Peer),cfg.peer);
 SetDlgItemInt(win,Port,cfg.port,FALSE);SetDlgItemInt(win,Lead,cfg.lead,FALSE);
 check(Evolve,arrangement.count&&readInt(L"evolving",1,0,1));
 EnableWindow(get(Evolve),arrangement.count>0);
 check(Enable,cfg.connect);check(Logon,cfg.logon);check(Fallback,readInt(L"whale",1,0,1));
 slide(Master,readInt(L"master",45,0,100));check(Mute,readInt(L"mute",0,0,1));
 for(int i=0;i<LayerCount;i++){
  wchar_t k[30];swprintf(k,30,L"level%d",i);
  slide(Volume+i,readInt(k,initial[i],0,100));
  swprintf(k,30,L"enabled%d",i);check(On+i,readInt(k,1,0,1));
  if(i<6){
   swprintf(k,30,L"output%d",i);cfg.map[i]=readInt(k,roomOutputs[i],1,128);
   swprintf(k,30,L"trim%d",i);cfg.trim[i]=readInt(k,100,0,100);
   SetDlgItemInt(win,Route+i,cfg.map[i],FALSE);SetDlgItemInt(win,Trim+i,cfg.trim[i],FALSE);
  }
 }
 scan();
}
bool writeInt(const wchar_t* key,int v){
 wchar_t s[24];swprintf(s,24,L"%d",v);return WritePrivateProfileString(L"Pelagia",key,s,ini)!=0;
}
bool persist(){
 bool ok=WritePrivateProfileString(L"Pelagia",L"driver",cfg.id,ini)!=0;
 ok&=WritePrivateProfileString(L"Pelagia",L"bind",cfg.ip,ini)!=0;
 ok&=WritePrivateProfileString(L"Pelagia",L"visvis",cfg.peer,ini)!=0;
 ok&=writeInt(L"port",cfg.port);ok&=writeInt(L"lead",cfg.lead);
 if(arrangement.count)ok&=writeInt(L"evolving",checked(Evolve));
 ok&=writeInt(L"connect",cfg.connect);ok&=writeInt(L"logon",cfg.logon);
 ok&=writeInt(L"master",pos(Master));ok&=writeInt(L"mute",checked(Mute));ok&=writeInt(L"whale",checked(Fallback));
 for(int i=0;i<LayerCount;i++){
  wchar_t k[32];swprintf(k,32,L"level%d",i);ok&=writeInt(k,pos(Volume+i));
  swprintf(k,32,L"enabled%d",i);ok&=writeInt(k,checked(On+i));
  if(i<6){
   swprintf(k,32,L"output%d",i);ok&=writeInt(k,cfg.map[i]);
   swprintf(k,32,L"trim%d",i);ok&=writeInt(k,cfg.trim[i]);
  }
 }
 return ok;
}
bool login(){
 HKEY key; if(RegCreateKeyEx(HKEY_CURRENT_USER,L"Software\\Microsoft\\Windows\\CurrentVersion\\Run",0,NULL,0,KEY_SET_VALUE,NULL,&key,NULL))return false;
 wchar_t cmd[MAX_PATH+16];swprintf(cmd,MAX_PATH+16,L"\"%ls\"",exe);
 LONG r=cfg.logon?RegSetValueEx(key,L"PelagiaAudio",0,REG_SZ,(BYTE*)cmd,(DWORD)(2*wcslen(cmd)+2)):RegDeleteValue(key,L"PelagiaAudio");
 RegCloseKey(key);return r==0||(!cfg.logon&&r==ERROR_FILE_NOT_FOUND);
}
bool collect(){
 Settings s={};int sel=control(DriverList,CB_GETCURSEL);
 if(sel>=0&&sel<count)wcscpy(s.id,drivers[sel].clsid);
 if(!*s.id&&*cfg.id)wcscpy(s.id,cfg.id);
 GetWindowText(get(Bind),s.ip,32);GetWindowText(get(Peer),s.peer,32);
 IN_ADDR a;BOOL valid=FALSE;
 s.port=GetDlgItemInt(win,Port,NULL,FALSE);s.lead=GetDlgItemInt(win,Lead,&valid,FALSE);
 if(!valid||s.lead>250||s.lead<0||s.port<1||s.port>65535||InetPtonW(AF_INET,s.ip,&a)!=1||
   (*s.peer&&(InetPtonW(AF_INET,s.peer,&a)!=1||!a.s_addr))){
  notify(L"Check both IPv4 addresses, the port (1-65535) and advance (0-250 ms).");return false;
 }
 for(int i=0;i<6;i++){
  s.map[i]=GetDlgItemInt(win,Route+i,NULL,FALSE);s.trim[i]=GetDlgItemInt(win,Trim+i,&valid,FALSE);
  if(s.map[i]<1||s.map[i]>128||!valid||s.trim[i]<0||s.trim[i]>100){notify(L"Use outputs 1-128 and trim values 0-100.");return false;}
  for(int j=0;j<i;j++)if(s.map[i]==s.map[j]){notify(L"Each speaker needs its own output.");return false;}
 }
 s.connect=checked(Enable);s.logon=checked(Logon);
 bool change=cfg.logon!=s.logon||s.logon;cfg=s;
 if(!persist()){notify(L"Could not save room.ini in Local AppData.");return false;}
 if(change&&!login())notify(L"Windows could not update the sign-in setting. Check Startup Apps.");
 return true;
}
void networkStart(){
 int err=listenTo(cfg.ip,cfg.port,cfg.peer);
 dueNet=GetTickCount()+5000;
 if(err){wchar_t s[170];swprintf(s,170,L"OSC bind failed (%d)   /   retrying",err);say(netLine,s);}
}
void startAudio(){
 disconnectAudio();retry=GetTickCount()+5000;
 if(!music){say(audioLine,loader?L"Loading the recordings ...":L"Missing or invalid recordings. Check the audio folder.");return;}
 if(!*cfg.id){say(audioLine,L"Select an ASIO driver in Setup. OSC monitor only.");return;}
 CLSID id;
 const wchar_t* error=L"ASIO driver unavailable. Check DVS. Retrying ...";
 if(SUCCEEDED(CLSIDFromString(cfg.id,&id))&&SUCCEEDED(CoCreateInstance(id,NULL,CLSCTX_INPROC_SERVER,id,(void**)&device)))error=configure(win,cfg.map);
 if(error){disconnectAudio();say(audioLine,error);}
 else{
  swprintf(status,256,L"ASIO   /   48 kHz     %d frames     %d ms driver latency",sizeFrames,(outDelay+24)/48);
  say(audioLine,status);watch=GetTickCount();lastBeat=heartbeat.get();
 }
 sync();
}
void apply(){
 for(int i=0;i<6;i++){
  ctl.trim[i].set(cfg.trim[i]);wchar_t s[80];swprintf(s,80,L"%ls    /    %02d",abbr[i],cfg.map[i]);say(labels[i],s);
 }
 ctl.lead.set(cfg.lead);sync();
}
void launch(){
 active=true;apply();networkStart();startAudio();sync();
}
void halt(){
 active=false;
 if(rx!=INVALID_SOCKET){closesocket(rx);rx=INVALID_SOCKET;}
 disconnectAudio();say(audioLine,L"Audio stopped");say(netLine,L"OSC offline");sync();
}
void receive(){
 for(int k=0;k<64;k++){
  unsigned char b[160];sockaddr_in from;int len=sizeof from;
  int n=recvfrom(rx,(char*)b,sizeof b,0,(sockaddr*)&from,&len);
  if(n<0){int err=WSAGetLastError();if(err==WSAEMSGSIZE)continue;if(err!=WSAEWOULDBLOCK)networkStart();break;}
  if(allowed.s_addr&&allowed.s_addr!=from.sin_addr.s_addr){filtered++;continue;}
  int c=parseOSC(b,n);if(c<0)continue;
  if(started&&c&&!ctl.push(c))lost++;
  received++;
  SYSTEMTIME t;GetLocalTime(&t);
  wchar_t ip[32],s[156],path[60];InetNtopW(AF_INET,&from.sin_addr,ip,32);
  MultiByteToWideChar(CP_UTF8,0,(char*)b,-1,path,60);
  swprintf(s,156,L"%02d:%02d:%02d     %ls     %ls",t.wHour,t.wMinute,t.wSecond,ip,path);
  send(logBox,LB_INSERTSTRING,0,(LPARAM)s);
  if(send(logBox,LB_GETCOUNT)>50)send(logBox,LB_DELETESTRING,50);
  send(logBox,LB_SETTOPINDEX,0);
 }
}
DWORD WINAPI loadThread(void*){return loadMusic()?1:0;}
void tick(){
 DWORD now=GetTickCount();
 if(loader&&WaitForSingleObject(loader,0)==WAIT_OBJECT_0){
  DWORD result=0;GetExitCodeThread(loader,&result);CloseHandle(loader);loader=NULL;
  music=result==1;
  if(active)startAudio();else say(audioLine,music?L"Ready   /   Apply settings to connect":L"Could not load recordings. Check audio folder and restart.");
 }
 if(active){
  if(rx!=INVALID_SOCKET)receive();else if((LONG)(now-dueNet)>=0)networkStart();
  if(started){
   if(heartbeat.get()!=lastBeat){watch=now;lastBeat=heartbeat.get();}
   if(resetNeeded.take()||now-watch>3500){
    disconnectAudio();say(audioLine,L"Driver reset or stream stalled. Reconnecting ...");retry=now+2500;sync();
   }
  }else if(music&&*cfg.id&&(LONG)(now-retry)>=0)startAudio();
 }
 if(now-refresh<80)return;refresh=now;
 wchar_t s[160];int t=ctl.position.get();
 swprintf(s,160,L"%02d:%02d   /   04:16",t/60,t%60);say(clockLine,s);
 int section=ctl.section.get();
 if(!arrangement.count)say(sceneLine,L"Check arrangement.csv");
 else if(!ctl.evolving.get())say(sceneLine,L"Fixed mix");
 else if(section>=0&&section<arrangement.count){
  wchar_t name[24];MultiByteToWideChar(CP_UTF8,0,arrangement.rows[section].name,-1,name,24);
  swprintf(s,160,L"%02d   %ls",section+1,name);say(sceneLine,s);
 }
 if(rx!=INVALID_SOCKET){
  swprintf(s,160,L"UDP %d     %d pulses     %d filtered     %d dropped",cfg.port,received,filtered,lost);say(netLine,s);
 }
 if(page==Live)for(int i=0;i<6;i++){
  int v=ctl.meters[i].get();int value=v?int(100+40*log10f(v*.00001f)):0;
  send(meters[i],PBM_SETPOS,value>0?value:0);
 }
}
HFONT face(int size,int weight){return CreateFont(-size,0,0,0,weight,0,0,0,DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,CLEARTYPE_QUALITY,DEFAULT_PITCH,L"Segoe UI");}
void layout(){
 normal=face(15,400);bold=face(15,650);title=face(29,600);
 base=CreateSolidBrush(paper);deep=CreateSolidBrush(navy);
 button(Live,L"Live mix",666,16,115);button(Setup,L"Setup",795,16,125);
 audioLine=label(L"Loading recordings ...",25,72,489,true);netLine=label(L"OSC offline",524,72,400,true);
 button(Go,L"Connect",24,594,114);button(Stop,L"Stop",146,594,92);
 button(Mute,L"Mute all",263,594,98,true);
 label(L"Master",362,597,58,true);slider(Master,422,596,211);masterValue=label(L"",640,597,56);
 button(Save,L"Save && connect",728,592,192);
 building=Live;
 button(Evolve,L"Evolving mix",25,115,122,true);sceneLine=label(L"",150,118,186,true);clockLine=label(L"",340,118,132,true);
 for(int i=0;i<LayerCount;i++){
  int y=153+37*i;button(On+i,layers[i],26,y,209,true);slider(Volume+i,240,y+3,170);values[i]=label(L"",419,y+2,56);
 }
 label(L"OUTPUTS    /    5.1",500,118,365,true);
 for(int row=0;row<6;row++){
  int i=speakerOrder[row],y=153+29*row;labels[i]=label(L"",500,y,91);
  meters[i]=widget(PROGRESS_CLASS,L"",593,y+5,326,14,0,PBS_SMOOTH);
  send(meters[i],PBM_SETBARCOLOR,0,teal);send(meters[i],PBM_SETBKCOLOR,0,RGB(213,228,226));
 }
 label(L"AUDITION CUES",500,336,391,true);
 button(Trigger+Scare,L"Fish scatter",500,368,130);button(Trigger+Wave,L"Crab wave",641,368,130);button(Trigger+ShowCrab,L"Show crabs",782,368,138);
 button(Trigger+StartRay,L"Manta pass",500,404,130);button(Trigger+Whale,L"Whale shark",641,404,130);button(Trigger+HideCrab,L"Hide crabs",782,404,138);
 label(L"VISVIS    /    LATEST PULSES",500,446,396,true);
 logBox=widget(L"LISTBOX",L"",500,476,420,78,0,WS_VSCROLL|WS_BORDER|LBS_NOINTEGRALHEIGHT);
 building=Setup;
 label(L"AUDIO    /    48 kHz ASIO DRIVER",25,118,393,true);
 widget(L"COMBOBOX",L"",25,151,335,220,DriverList,CBS_DROPDOWNLIST|WS_VSCROLL|WS_TABSTOP);
 button(Rescan,L"Rescan",368,148,90);
 label(L"Speaker",25,189,120,true);label(L"Output",182,189,74,true);label(L"Trim %",263,189,70,true);
 for(int row=0;row<6;row++){
  int i=speakerOrder[row],y=222+39*row;
  label(speakers[i],26,y,141);edit(Route+i,182,y,62);edit(Trim+i,263,y,62);button(Tone+i,i==3?L"58 - 32 Hz":L"Test",355,y-3,103);
 }
 button(Check,L"Speaker check   /   silence music and enable tones",26,463,432,true);
 button(RoomMap,L"Set 11-16 / Sub last",25,505,167);
 label(L"Save routing before testing.",209,494,252);
 label(L"Start with the master low.",209,519,252);
 label(L"VISVIS    /    OSC INPUT",502,118,411,true);
 label(L"Listen on local IPv4",502,155,199);edit(Bind,732,155,188,false);
 label(L"UDP port",502,194,182);edit(Port,732,194,188);
 label(L"Only accept this VisVis IP",502,233,223);edit(Peer,732,233,188,false);
 label(L"Blank accepts any sender. Limit access on gallery networks.",502,265,428);
 label(L"Manta advance   /   ms",502,307,217);edit(Lead,732,307,188);
 label(L"Increase if the sub cuts late. Range 0 to 250 ms.",502,339,415);
 label(L"PLAYBACK",502,388,415,true);
 button(Fallback,L"Use 158 s whale cycle until a live whale cue arrives",502,422,425,true);
 button(Enable,L"Connect automatically when the app opens",502,462,417,true);
 button(Logon,L"Open Pelagia Audio at Windows sign-in",502,502,417,true);
 building=0;
}
void paint(){
 PAINTSTRUCT p;HDC dc=BeginPaint(win,&p);
 RECT all={0,0,W,H},top={0,0,W,63};
 FillRect(dc,&all,base);FillRect(dc,&top,deep);
 SelectObject(dc,title);SetTextColor(dc,RGB(239,255,251));SetBkMode(dc,TRANSPARENT);
 TextOut(dc,84,12,L"Pelagia",7);SelectObject(dc,bold);SetTextColor(dc,RGB(117,224,209));
 const wchar_t* s=checked(Check)?L"SPEAKER CHECK   /   MUSIC SILENT":L"GALLERY AUDIO     /     5.1";
 TextOut(dc,205,25,s,(int)wcslen(s));
 HPEN pen=CreatePen(PS_SOLID,2,RGB(99,226,205));HGDIOBJ prev=SelectObject(dc,pen);
 for(int r=0;r<3;r++)for(int i=0;i<42;i++){
  int y=23+r*8+(int)(5*sin(.155*i+.57*r));
  if(i)LineTo(dc,25+i,y);else MoveToEx(dc,25+i,y,NULL);
 }
 SelectObject(dc,prev);DeleteObject(pen);
 HBRUSH b=CreateSolidBrush(RGB(192,214,212));RECT a={24,106,920,107},v={480,122,481,553},f={24,571,920,572};
 FillRect(dc,&a,b);FillRect(dc,&v,b);FillRect(dc,&f,b);DeleteObject(b);
 EndPaint(win,&p);
}
LRESULT CALLBACK proc(HWND h,UINT msg,WPARAM w,LPARAM l){
 switch(msg){
 case WM_PAINT:if(base){paint();return 0;}break;
 case WM_ERASEBKGND:return 1;
 case WM_CTLCOLORBTN:case WM_CTLCOLORSTATIC:
  SetTextColor((HDC)w,GetCurrentObject((HDC)w,OBJ_FONT)==bold?teal:navy);SetBkColor((HDC)w,paper);return (LRESULT)base;
 case WM_TIMER:
  if(w==2){KillTimer(win,2);SetWindowText(get(Save),L"Save && connect");}
  else tick();
  return 0;
 case WM_HSCROLL:sync();return 0;
 case WM_COMMAND:{
  int id=LOWORD(w);if(HIWORD(w)!=BN_CLICKED||!id)return 0;
  if(id==Setup||id==Live)show(id);
  else if(id==Go||id==Save){
   Settings old=cfg;
   if(collect()){
    bool reopen=!active||wcscmp(old.id,cfg.id)||memcmp(old.map,cfg.map,sizeof cfg.map);
    if(reopen){if(active)halt();launch();}
    else{
     apply();if(old.port!=cfg.port||wcscmp(old.ip,cfg.ip)||wcscmp(old.peer,cfg.peer))networkStart();
     if(!started)startAudio();
    }
    if(id==Go&&started)show(Live);
    SetWindowText(get(Save),L"Settings saved");
    SetTimer(win,2,1700,NULL);
   }
  }else if(id==Stop)halt();
  else if(id==Rescan)scan();
  else if(id==RoomMap){
   for(int i=0;i<6;i++)SetDlgItemInt(win,Route+i,roomOutputs[i],FALSE);
  }
  else if(id==Check){ctl.testSpeaker.set(0);InvalidateRect(win,NULL,FALSE);}
  else if(id>=Tone&&id<Tone+6&&checked(Check)&&started){
   int i=id-Tone;
   if((int)GetDlgItemInt(win,Route+i,NULL,FALSE)!=cfg.map[i]||
      (int)GetDlgItemInt(win,Trim+i,NULL,FALSE)!=cfg.trim[i])
    notify(L"Save & connect to apply this output before testing.");
   else if(checked(Mute)||!pos(Master)||!cfg.trim[i])
    notify(L"Check Mute all, master volume and the output trim.");
   else ctl.testSpeaker.set(i+1);
  }
  else if(id>=Trigger&&id<Trigger+Count){
   if(!started||checked(Check))notify(L"Connect ASIO and turn off Speaker check to audition cues.");
   else ctl.push(id-Trigger);
  }
  sync();return 0;
 }
 case WM_DESTROY:KillTimer(h,1);disconnectAudio();if(rx!=INVALID_SOCKET)closesocket(rx);PostQuitMessage(0);return 0;
 }
 return DefWindowProc(h,msg,w,l);
}
int WINAPI WinMain(HINSTANCE instance,HINSTANCE,char*,int){
 HANDLE mutex=CreateMutex(NULL,FALSE,L"Local\\PelagiaGalleryAudio_v1");
 if(!mutex||GetLastError()==ERROR_ALREADY_EXISTS){MessageBox(NULL,L"Pelagia Audio is already open.",L"Pelagia",MB_OK);return 0;}
 if(GetModuleFileName(NULL,exe,MAX_PATH)>=MAX_PATH||!wcsrchr(exe,L'\\')){
  MessageBox(NULL,L"Move the folder to a shorter path and try again.",L"Pelagia",MB_OK);return 1;
 }
 wchar_t folder[MAX_PATH];wcscpy(folder,exe);*wcsrchr(folder,L'\\')=0;SetCurrentDirectory(folder);
 WSADATA wsa;if(WSAStartup(MAKEWORD(2,2),&wsa)||FAILED(CoInitializeEx(NULL,COINIT_APARTMENTTHREADED)))return 1;
 INITCOMMONCONTROLSEX controls={sizeof controls,ICC_BAR_CLASSES|ICC_PROGRESS_CLASS};InitCommonControlsEx(&controls);
 WNDCLASS cls={};cls.lpfnWndProc=proc;cls.hInstance=instance;cls.lpszClassName=L"PelagiaGalleryAudio";cls.hCursor=LoadCursor(NULL,IDC_ARROW);cls.hIcon=LoadIcon(NULL,IDI_APPLICATION);
 RegisterClass(&cls);
 RECT rect={0,0,W,H};DWORD style=WS_OVERLAPPED|WS_CAPTION|WS_SYSMENU|WS_MINIMIZEBOX|WS_CLIPCHILDREN;
 AdjustWindowRect(&rect,style,FALSE);
 win=CreateWindow(cls.lpszClassName,L"Pelagia Audio 1.2    /    Gallery 5.1",style,CW_USEDEFAULT,CW_USEDEFAULT,rect.right-rect.left,rect.bottom-rect.top,NULL,NULL,instance,NULL);
 if(!win)return 1;
 arrangement.load();layout();readSettings();apply();show(cfg.connect?Live:Setup);
 ShowWindow(win,SW_SHOW);UpdateWindow(win);
 loader=CreateThread(NULL,0,loadThread,NULL,0,NULL);
 if(!loader){notify(L"Could not start the audio loader.");return 1;}
 if(cfg.connect)launch();
 SetTimer(win,1,10,NULL);
 MSG m;while(GetMessage(&m,NULL,0,0)>0){
  if(!IsDialogMessage(win,&m)){TranslateMessage(&m);DispatchMessage(&m);}
 }
 WSACleanup();CoUninitialize();CloseHandle(mutex);return 0;
}
