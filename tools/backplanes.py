"""Generate floor materials and their conductor coordinate maps. One metre = 280 texels."""
from PIL import Image,ImageDraw,ImageFont
import math,random,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'dist'
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',16)
small=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',11)
def box(x,y,w,h,c,edge=None,r=2):
    d.rounded_rectangle((x,y,x+w,y+h),r,fill=c,outline=edge,width=2)
def dot(x,y,r,c,edge=None):
    d.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=edge,width=2)
def screw(x,y):
    for radius,c in [(11,'#080909'),(9,'#9aafb1'),(7,'#344048'),(5,'#15292b')]:dot(x,y,radius,c)
    d.line([x-4,y+3,x+4,y-3],fill='#929186',width=2)
def frame(x,y,w,h,base):
    box(x+8,y+12,w,h,'#060d14',r=9)
    box(x-3,y-3,w+6,h+6,'#56656d','#10202a',9)
    box(x,y,w,h,base,'#13191d',8)
    d.line((x+6,y+3,x+w-6,y+3),fill='#8f999d',width=2)
    d.line((x+5,y+h-4,x+w-5,y+h-4),fill='#090c12',width=4)
def chip(x,y,w,h,idx,pad):
    a,b=x-w//2,y-h//2
    for n in range(-4,5):
        for side in [-1,1]:
            for v in [0,1]:
                ex,ey=(x+n*13,y+side*h//2) if v else (x+side*w//2,y+n*13)
                box(ex-(4 if v else 17),ey-(17 if v else 4),8 if v else 34,34 if v else 8,'#938a69','#454138')
                box(ex-(2 if v else 15),ey-(15 if v else 2),4 if v else 30,30 if v else 4,'#e2ce95')
    frame(a,b,w,h,'#212431')
    dot(a+14,b+14,5,'#070f17','#7a7878')
    if pad or era==5:
        box(a+18,b+18,w-36,h-36,'#223643','#bba56c',9)
        for j in range(0,w-54,14):
            for k in range(0,h-54,14):
                box(a+26+j,b+26+k,10,10,random.choice(['#104452','#277074','#284a65','#152d4d']))
    elif idx%3==1 and era!=2:
        for k in range(10,w-12,11):
            box(a+k,b+12,7,h-24,'#070d17','#667886')
            d.line([a+k,b+12,a+k,b+h-12],fill='#a7b4bc')
    else:
        d.text((a+18,y-20),'CTG '+str(200+idx),font=font,fill='#969e9c')
        d.text((a+18,y+5),'SN  '+str(random.randint(1000,9999)),font=small,fill='#73777c')
        for j in range(5):box(a+20+12*j,y+25,6,5,'#635b45')
def primitive(x,y,w,h,k):
    frame(x-w//2,y-h//2,w,h,'#27363b' if era==1 else '#37271f')
    if k%3==0:
        for n in range(-4,5):
            box(x-w*.36,y+n*13-4,w*.72,8,'#040c11','#172831',4)
            d.line((x-w*.35,y+n*13+4,x+w*.35,y+n*13+4),fill='#87908a')
    elif k%3==1:
        for i in range(-3,4):
            for j in [-25,25]:
                dot(x+16*i,y+j,7,'#050707','#c2a36f')
                if random.random()<.48:dot(x+16*i,y+j,4,'#ed9d43')
    else:
        for r,c in [(62,'#0d1213'),(58,'#878171'),(52,'#3b403c'),(46,'#151d22'),(24,'#af9063'),(21,'#2c2c29')]:dot(x,y,r,c)
        for n in range(12):dot(x+36*math.sin(n*.5236),y+36*math.cos(n*.5236),5,'#dfbb81')
        screw(x,y)
def connect(a,b,vert,node):
    x,y=a;X,Y=b
    for i in range(-3,4):
        n=i*13
        if vert:
            k=(y+Y)//2-abs(X-x)//2+int(n*.42)
            pts=[(x+n,y),(x+n,k),(X+n,k+abs(X-x)),(X+n,Y)]
        else:
            k=(x+X)//2-abs(Y-y)//2+int(n*.42)
            pts=[(x,y+n),(k,y+n),(k+abs(Y-y),Y+n),(X,Y+n)]
        d.line(pts,fill='#071015',width=10,joint='curve')
        d.line(pts,fill=metal,width=6,joint='curve')
        d.line(pts,fill='#c2a261' if era<3 else '#70868d',width=2)
        random.randint(0,220) # keep seeded artwork stable
        run=0
        total=sum(math.dist(p,q) for p,q in zip(pts,pts[1:]))
        for p,q in zip(pts,pts[1:]):
            m=math.dist(p,q)
            for h in range(0,int(m),3):
                point=lambda j:tuple(round(v+(u-v)*min(j/m,1)) for v,u in zip(p,q))
                route.line([point(h),point(h+3)],fill=(255,int(255*(run+h)/total),node+(101 if vert else 51)),width=7)
            run+=m
pads=[];components=[]
for era in range(6):
    random.seed(281+era)
    N=3072
    base=['#342119','#263b3e','#0a4433','#0c2447','#161423','#0d2639'][era]
    metal=['#8e4921','#6c786c','#8c7038','#42608d','#725684','#207394'][era]
    im=Image.new('RGB',(N,N),base);d=ImageDraw.Draw(im)
    mask=Image.new('RGB',im.size);route=ImageDraw.Draw(mask)
    for i in range(0,N,448):
        for j in range(0,N,448):
            if era<2:
                box(i,j,446,446,base,'#090e13',7)
                d.line((i+5,j+4,i+440,j+4),fill='#637478',width=3)
                for n in range(0,432,12):d.line((i+7,j+8+n,i+438,j+8+n),fill='#2a3737' if era else '#453023')
                for n in (20,426):
                    for k in (20,426):screw(i+n,j+k)
            else:
                for k in range(36):
                    x=i+random.randrange(420);y=j+random.randrange(420)
                    dot(x,y,5,metal);dot(x,y,3,'#061519')
                for k in range(6):
                    x=i+random.randrange(400);y=j+random.randrange(400)
                    for n in range(random.randrange(2,7)):
                        box(x,y+n*13,23,8,'#aaa68b')
                        box(x+4,y+n*13,15,8,random.choice(['#202028','#8a502b']))
    nodes={(i,j):(224+i*438+random.randint(-95,95),221+j*431+random.randint(-88,88)) for i in range(7) for j in range(7)}
    components.append([[round(v/280,5) for v in nodes[k%7,k//7]] for k in range(49)])
    special=[[(1,1),(4,3)],[(4,1),(1,3)],[(2,3),(4,1)],[(1,2),(4,2)],[(3,1),(1,3)],[(4,2),(2,1)]][era]
    pads.append([[round(q/280,5) for q in nodes[i]] for i in special])
    for (i,j),p in nodes.items():
        if i<6:connect(p,nodes[i+1,j],False,i+7*j)
        if j<6:connect(p,nodes[i,j+1],True,i+7*j)
    for (i,j),(x,y) in nodes.items():
        key=(i,j);k=i+j*7;pad=key in special
        w,h=(286,286) if pad else (random.randrange(145,231),random.randrange(142,202))
        if era<2:primitive(x,y,w,h,k)
        else:chip(x,y,w,h,k,pad)
        route.rectangle((x-w//2-12,y-h//2-12,x+w//2+12,y+h//2+12),fill=(0,0,1+k))
        d.text((x-w//2,y-h//2-26),('J' if pad else 'U')+str(k+1).zfill(3),font=small,fill='#aac3b4')
    im.save(root/f'maps/deck{era}.webp',quality=89)
    mask.resize((1536,1536),Image.Resampling.BOX).save(root/f'maps/paths{era}.webp',lossless=True)
(root/'pads.js').write_text('export const pads='+json.dumps(pads)+';\nexport const components='+json.dumps(components)+';\n')
