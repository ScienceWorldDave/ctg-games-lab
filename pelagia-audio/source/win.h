#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#define NOMINMAX
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <objbase.h>
#include <commctrl.h>
#include <shlobj.h>
#include <wchar.h>
#include "driver.h"
const int MaxDrivers=64;
struct Driver {wchar_t label[256],clsid[64];} drivers[MaxDrivers];
int enumerateDrivers(){
 HKEY root;int count=0;
 if(RegOpenKeyExW(HKEY_LOCAL_MACHINE,L"SOFTWARE\\ASIO",0,KEY_READ,&root)!=ERROR_SUCCESS)return 0;
 for(DWORD i=0;count<MaxDrivers;i++){
  Driver &d=drivers[count];DWORD n=256,sz=sizeof d.clsid;
  if(RegEnumKeyExW(root,i,d.label,&n,NULL,NULL,NULL,NULL)!=ERROR_SUCCESS)break;
  if(!RegGetValueW(root,d.label,L"CLSID",RRF_RT_REG_SZ,NULL,d.clsid,&sz))count++;
 }
 RegCloseKey(root);return count;
}
SOCKET rx=INVALID_SOCKET;IN_ADDR allowed;
int listenTo(const wchar_t* ip,int port,const wchar_t* peer){
 if(rx!=INVALID_SOCKET){closesocket(rx);rx=INVALID_SOCKET;}
 sockaddr_in addr={};addr.sin_family=AF_INET;addr.sin_port=htons((u_short)port);
 allowed.s_addr=0;
 if(InetPtonW(AF_INET,ip,&addr.sin_addr)!=1||(*peer&&InetPtonW(AF_INET,peer,&allowed)!=1))return WSAEINVAL;
 SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return WSAGetLastError();
 u_long nb=1; BOOL one=TRUE;
 if(setsockopt(s,SOL_SOCKET,SO_EXCLUSIVEADDRUSE,(char*)&one,sizeof one)
  ||bind(s,(sockaddr*)&addr,sizeof addr)||ioctlsocket(s,FIONBIO,&nb)){
  int err=WSAGetLastError();closesocket(s);return err;
 }
 rx=s;return 0;
}
