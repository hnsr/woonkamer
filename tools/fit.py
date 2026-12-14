"""Bundle adjustment of hand-picked landmarks, pixels on 1200x900 proxies.
Coordinate frame: x TV towards art wall, y height, z windows towards hall.
Requires numpy. Values constrain the model, not measured construction dimensions.
"""
import numpy as np
from math import *
names='W H D returnX hallX passage tv vit spot longZ shortX shortZ coffeeX coffeeZ cW cD cH pictZ pictY lampX lampZ lampY smokeX smokeZ ceilingX ceilingZ win1 win2 win3 win4 head mull footX footZ footW footD footH F K'.split()
initial=np.array([4.3,2.6,5.5,4,1.05,3.8,1.7,4.0,4.48,1.85,2.32,3.7,2.25,1.8,1.10,.7,.4,1.85,1.56,4.09,.48,1.5,2.2,3.3,2.15,2.4,.58,1.75,2.52,3.9,2.14,.90,2.14,.54,.9,.70,.42,495,0]+[
 .8,1.56,5.1,.48,-.20,0,
 3.7,1.55,4.75,-.66,-.19,0,
 .35,1.28,1.88,1.57,-.09,0,
 3.48,1.29,1.9,-1.57,-.05,0,
 2.22,1.29,1.8,pi,-.12,0])
def project(a,log=False):
 W,H,D,ret,hall,p,t,v,s,l,x,z,c,j,cw,cd,ch,b,by,u,r,ly,sx,sz,k,n,w1,w2,w3,w4,h,m,fx,fz,fw,fd,fh,f,K=a[:len(names)]
 coords=[]
 def q(cam,px,py,X,Y,Z,sd=4):
  coords.append([cam-1,px,py,X,Y,Z,sd])
 # ceiling lines, far wall
 for i in [[1,185,295,0,H,0],[1,640,337,W,H,0],[2,622,325,0,H,0],[2,1167,264,W,H,0],[3,358,274,W,H,0],[4,897,241,0,H,0],
 [3,918,265,W,H,p],[3,902,612,W,0,p],[1,1101,245,W,H,p],[1,1050,693,W,0,p],
 [5,742,282,hall,H,D],[5,343,282,ret,H,D],[5,343,614,ret,0,D],[5,738,599,hall,0,D]]:
  q(*i,5)
 for i,px,py in [[1,595,258],[2,627,237],[3,863,14],[5,612,-4]]:q(i,px,py,k,H-.025,n,6)
 for i,px,py in [[1,694,223],[2,532,198],[3,1128,22],[5,588,152]]:q(i,px,py,sx,H-.04,sz,6)
 for i,px,py in [[1,646,434],[2,1092,460],[3,403,441]]:q(i,px,py,u,ly,r,6)
 # art
 for i,px,py,ix,iy in [[3,487,367,-1,1],[3,557,366,-1,1],[3,560,463,-1,-1],[3,490,464,-1,-1],[3,728,364,1,1],[3,726,461,1,-1],[1,691,389,-1,1],[1,691,452,-1,-1],[1,846,384,1,1],[1,841,471,1,-1]]:
  q(i,px,py,W-.02,by+iy*.357,b+ix*(.887 if px!=557 and px!=560 else .37))
 # window line
 for i,px,py,X,Y in [[1,264,361,w1,h],[1,405,363,w2,h],[1,524,371,w3,h],[1,604,374,w4,h],[2,657,354,w1,h],[2,744,350,w2,h],[2,872,350,w3,h],[2,1044,342,w4,h],[1,272,490,w1,m],[1,409,483,w2,m],[1,525,477,w3,m],[1,603,473,w4,m],[2,661,466,w1,m],[2,737,467,w2,m],[2,871,482,w3,m],[2,1025,507,w4,m],[3,296,315,w4,h],[3,303,516,w4,m]]:
  q(i,px,py,X,Y,0,6)
 # tv
 for i,left,right,bot in [[4,(530,451),(742,454),(737,574)],[2,(471,440),(576,435),(575,501)]]:
  q(i,*left,.24,1.23,t+.622)
  q(i,*right,.24,1.23,t-.622)
  q(i,*bot,.24,.52,t-.622)
 for i,L,R,B,E in [[4,(479,588),(789,593),(480,651),(787,658)],[2,(451,530),(602,502),(451,569),(602,536)]]:
  for pt,Y,Z in [(L,.48,t+.9),(R,.48,t-.9),(B,.10,t+.9),(E,.1,t-.9)]:
   q(i,*pt,.42,Y,Z)
 for i,px,py,d in [[4,435,494,1],[4,842,501,-1],[2,427,473,1],[2,617,454,-1],[5,1151,566,1]]:
  q(i,px,py,.405,1.015,t+1.155*d,7)
 for i,px,py in [[2,134,418],[4,178,410],[5,906,422]]:q(i,px,py,.196,1.56,s,7)
 for i,px,py in [[4,200,644],[2,157,658],[5,892,634]]:q(i,px,py,.196,.02,s,7)
 for i,px,py in [[4,247,414],[2,237,420],[5,972,428]]:q(i,px,py,.32,1.51,v,6)
 # sofas
 for i,px,py,rel,Y,depth in [[3,406,600,-1,.52,.99],[3,796,598,1,.52,.99],[3,405,680,-1,.02,.99],[3,794,676,1,.02,.99],[3,601,648,0,.235,.99],[3,601,515,0,.86,.2],[1,621,528,-1,.52,.99],[1,787,584,1,.52,.99],[1,858,565,1,.52,.04],[1,678,489,-.77,.86,.18],[1,824,519,.77,.86,.18]]:
  q(i,px,py,W-depth,Y,l+rel*1.14,6)
 for i,px,py,rel,Y,depth in [[5,350,695,1,.52,0],[5,812,690,-1,.52,0],[5,351,793,1,.02,0],[5,813,795,-1,.02,0],[5,583,754,0,.235,0],[5,590,554,0,.86,.80],[5,588,643,0,.43,.60],[1,686,855,-1,.52,.95],[1,950,686,1,.52,.95],[1,946,760,1,.02,.95],[2,708,727,1,.52,0],[3,861,623,1,.52,0],[3,861,699,1,.02,0]]:
  q(i,px,py,x+rel*.95,Y,z+depth,8)
 for i,A,B,C,Dd in [[1,(526,572),(587,557),(665,604),(589,628)],[2,(687,570),(796,591),(711,655),(625,615)],[3,(497,697),(743,697),(817,828),(451,828)]]:
  for pt,lx,lz in [(A,-1,-1),(B,1,-1),(C,1,1),(Dd,-1,1)]:
   if i==3:lx,lz=-lz,lx
   q(i,*pt,c+lx*cd*.5,ch,j+lz*cw*.5,6)
 for i,px,py,ix,iz in [[1,436,545,-1,-1],[1,455,562,-1,1],[1,545,547,1,1],[1,516,527,1,-1],[2,706,546,-1,1],[2,798,565,1,1],[2,830,547,1,-1],[2,744,527,-1,-1],[3,344,725,1,1]]:
  q(i,px,py,fx+ix*fw/2,fh,fz+iz*fd/2,7)
 return np.array(coords)
def residual(a,log=False):
 co=project(a)
 ca=a[len(names):].reshape(5,6)[co[:,0].astype(int)]
 X,Y,Z=(co[:,3:6]-ca[:,:3]).T
 ang,el,roll=ca[:,3:].T
 fx,k=a[len(names)-2:len(names)]
 fw=X*np.sin(ang)-Z*np.cos(ang)
 rt=X*np.cos(ang)+Z*np.sin(ang)
 up=Y*np.cos(el)-fw*np.sin(el)
 ds=fw*np.cos(el)+Y*np.sin(el)
 xc=(rt*np.cos(roll)+up*np.sin(roll))/ds
 yc=(up*np.cos(roll)-rt*np.sin(roll))/ds
 f=fx*(1+k*(xc**2+yc**2))
 pred=np.array([600+f*xc,450-f*yc]).T
 err=(pred-co[:,1:3])/co[:,6:]
 if log:
  for i,r in enumerate(err):
   if np.linalg.norm(r)>1.65:print('outlier',co[i,0]+1,co[i,1:3],pred[i].round(),co[i,3:6].round(2))
  print('rms',np.sqrt(np.mean(err**2)))
 reg=np.array([(a[names.index(x)]-ref)/sigma for x,ref,sigma in [('F',490,40),('K',0,.015),('H',2.61,.12),('cW',1.0,.13),('cD',.6,.15),('footW',.9,.05),('footD',.7,.05),('footH',.43,.04),('lampY',1.5,.15),('head',2.15,.18),('mull',.92,.1),('pictY',1.57,.14),('returnX',4,.3),('hallX',1.1,.2)]])
 return np.r_[err.ravel(),reg]
a=initial.copy()
for iteration in range(32):
 f=residual(a)
 J=np.array([(residual(a+d)-f)*1e5 for d in np.eye(len(a))*1e-5]).T
 w=1/np.sqrt(1+(f/1.35)**2)
 a-=np.linalg.solve((J.T*w)@J+np.diag(np.sum(J**2,axis=0))*max(.2*.54**iteration,.00001),J.T@(w*f))
residual(a,True)
for name,value in zip(names,a): print(name,round(value,3))
print(a[len(names):].reshape(5,6).round(4))
