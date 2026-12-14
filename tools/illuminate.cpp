// Static diffuse light transport. Compile with -O3 -fopenmp -l:libembree4.so.4.
// Embree 4 single-ray C ABI. No instancing, single shared triangle buffer.
#include <cstdio>
#include <cstdlib>
#include <algorithm>
#include <cmath>
#include <vector>
#include <omp.h>
using namespace std;
struct V {
  float x=0,y=0,z=0;
  V operator+(V a) const {return {x+a.x,y+a.y,z+a.z};}
  V operator-(V a) const {return {x-a.x,y-a.y,z-a.z};}
  V operator*(V a) const {return {x*a.x,y*a.y,z*a.z};}
  V operator*(float s) const {return {x*s,y*s,z*s};}
  float dot(V a) const {return x*a.x+y*a.y+z*a.z;}
  V cross(V a) const {return {y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
  float norm() const {return sqrtf(dot(*this));}
  V unit() const {return (*this)*(1/max(1e-8f,norm()));}
  V cap(float c) const {return (*this)*(c/max(c,max(x,max(y,z))));}
};
using u32=unsigned int;
struct alignas(16) Ray {
 V p; float near; V dir; float time;
 float t; u32 mask,id,flags;
 V ng; float u,v; u32 tri,geom,instances[24];
};
extern "C" {
 void *rtcNewDevice(const char*), *rtcNewGeometry(void*,int), *rtcNewScene(void*);
 void rtcSetSharedGeometryBuffer(void*,int,int,int,void*,size_t,size_t,size_t);
 void rtcCommitGeometry(void*), rtcCommitScene(void*);
 u32 rtcGetDeviceError(void*);
 u32 rtcAttachGeometry(void*,void*);
 void rtcIntersect1(void*,Ray*,void*),rtcOccluded1(void*,Ray*,void*);
}
void *scene;
bool visible(V p,V d,float t) {
 Ray ray;
 ray.p=p;ray.near=.00055f;ray.dir=d;ray.time=0;ray.t=t;ray.mask=~0U;ray.id=ray.flags=0;
 rtcOccluded1(scene,&ray,nullptr);
 return ray.t>=0;
}
struct Sample {
 V n,d;
 Sample operator+(Sample a) const {return {n+a.n,d+a.d};}
 Sample operator*(float w)const{return {n*w,d*w};}
 Sample operator*(V rgb)const{return {n*rgb,d*rgb};}
};
struct Point {V p,n,rho; float doubleSided;};
struct Tri {int a,b,c;};
vector<Point> pts;
vector<Tri> faces;
struct RNG {
 u32 v;
 float f(){v=v*1664525u+1013904223u; return (float)(v>>8)*(1.f/16777216);}
 V sphere(){float x=f()*6.2831853f,y=2*f()-1,s=sqrtf(1-y*y);return {s*cosf(x),y,s*sinf(x)};}
};
struct Light {
 V loc,color,dir; float power,focus,radius;
};
const V warm{1,.806,.55},led{1,.627,.303},white{1,.96,.874},cool{.818,.94,1};
Light spots[]={
 // Ceiling lamps: wall wash, reading spot and grazing light
 {{2.10,2.56,2.53},cool,{-1,-.195,-.32},2.38,11,.036},
 {{2.426,2.505,2.66},white,{.96,-.55,.09},1.60,6,.05},
 {{2.239,2.458,2.72},warm,{.03,-1,-.16},1.08,4,.034},
 {{.196,1.58,4.729},warm,{-.04,1,0},1.75,16,.026},
 {{.163,1.19,4.50},white,{-.34,-.67,-.66},.92,11,.019},
 {{.30,.93,4.73},white,{.44,-.85,.28},1.04,12,.028},
 {{4.32,1.52,.486},warm,{0,1,0},.73,2,.089},
 {{4.32,1.253,.486},warm,{0,-1,0},.27,2,.078},
 {{4.32,1.413,.48},warm,{0,0,0},.076,0,.10},
 {{.58,2.48,6.21},white,{0,-1,0},1.17,1,.14},
 {{5.31,1.17,4.95},warm,{0,0,0},.2,0,.19},
 {{5.49,2.54,4.15},white,{0,-1,0},.82,1,.12}
};
float cosine(float dot,float two){return max(dot,-dot*two);}
Sample illuminate(Point pt,RNG& gen,int Q){
 V n=pt.n,p=pt.p+n*.00074f,night,day;
 float two=pt.doubleSided;
 for(auto l:spots){
   V dir=l.loc-p;
   float s=dir.norm();
   dir=dir*(1/max(s,1e-5f));
   float ao=cosine(n.dot(dir),two);
   if(ao<=0)continue;
   float flux=l.power*ao/(s*s+.014f);
   if(l.focus>0)flux*=powf(max(0.f,-dir.dot(l.dir.unit())),l.focus);
   if(flux<.0004)continue;
   float vis=0;
   int count=(flux>.12?16:6)*Q;
   for(int i=0;i<count;i++){
     V to=l.loc-p+gen.sphere()*l.radius;
     if(visible(p,to.unit(),to.norm()-.002f))vis+=1;
   }
   night=night+l.color*(vis*flux/count);
 }
 auto bead=[&](V from, V col,float intensity,float bias=1.f) {
   V dir=from-p;
   float s=dir.norm();dir=dir*(1/max(s,.0001f));
   float f=intensity*cosine(dir.dot(n),two)/(s*s+.0015f);
   if(f>.00012 && visible(p,dir,s-.002f))night=night+col*(f*bias);
 };
 if(p.x<1.6f && p.y<.5f)
   for(int i=-16;i<=16;i++)bead({.295f,.091f,1.76f+.05f*i},led,.0115f);
 if(p.x>2.65f && p.y<2.5f)
   for(int i=0;i<42;i++)bead({4.556f,.764f,.85f+.05f*i},V{1,.71,.475},.0100f);
 if(p.z<1.3f && p.x<2.5f){
   for(int i=0;i<2;i++) for(int j=0;j<26;j++)bead({.474f+1.236f*i,.11f+.086f*j,.048f}, j%3==0?cool:led,.00174f);
   for(int j=0;j<14;j++)bead({.5f+.09f*j,2.29f,.048f},j%3==0?cool:led,.00174f);
 }
 // Treat the two openings as extended sky emitters. Integrate their solid angle.
 if(p.z>0){
   int N=4+3*Q;
   float total=0;
   for(int side=0;side<2;side++)for(int x=0;x<N;x++)for(int y=0;y<N;y++){
     V dir=V{.55f+side*2.39f+1.078f*(x+gen.f())/N,.076f+2.044f*(y+gen.f())/N,-.13f}-p;
     float s=dir.norm();dir=dir*(1/s);
     float E=cosine(dir.dot(n),two)*(-dir.z)/(s*s+.004f);
     if(E>0 && visible(p,dir,s))total+=E*(.86f-.23f*dir.y);
   }
   day=V{.795f,.901f,1.f}*(total*4.85f/(N*N));
   // Fine penumbra from a low winter sun.
   V sun=V{.46f,.61f,-1}.unit();
   float c=cosine(sun.dot(n),two);
   if(c>0){
     int lit=0;
     for(int i=0;i<12*Q;i++)if(visible(p,sun+gen.sphere()*.013f,15.f))lit++;
     day=day+V{1,.85f,.62f}*(4.4f*c*lit/(12*Q));
   }
 }
 return {night,day};
}
struct Edge {int j; float w;};
vector<vector<Edge>> links;
void filter(vector<Sample>& src,int passes) {
 vector<Sample> out(src.size());
 for(int p=0;p<passes;p++){
  #pragma omp parallel for schedule(static)
  for(int i=0;i<(int)pts.size();i++){
    Sample t=src[i]*4;
    float w=4;
    for(auto e:links[i]){t=t+src[e.j]*e.w;w+=e.w;}
    out[i]=t*(1.f/w);
  }
  src.swap(out);
 }
}
int main(int argc,char** argv){
 auto start=omp_get_wtime();
 int Q=argc>1?atoi(argv[1]):1;
 int nv,nf;
 if(fread(&nv,4,1,stdin)!=1||fread(&nf,4,1,stdin)!=1)return 1;
 pts.resize(nv);faces.resize(nf);links.resize(nv);
 if(fread(pts.data(),sizeof(Point),nv,stdin)!=nv||fread(faces.data(),sizeof(Tri),nf,stdin)!=nf)return 2;
 auto dev=rtcNewDevice(nullptr);
 scene=rtcNewScene(dev);
 auto geo=rtcNewGeometry(dev,0);
 rtcSetSharedGeometryBuffer(geo,1,0,0x9003,pts.data(),0,sizeof(Point),nv);
 rtcSetSharedGeometryBuffer(geo,0,0,0x5003,faces.data(),0,sizeof(Tri),nf);
 if(auto err=rtcGetDeviceError(dev)){fprintf(stderr,"Geometry error %d\n",err);return 3;}
 rtcCommitGeometry(geo);
 rtcAttachGeometry(scene,geo);
 rtcCommitScene(scene);
 if(rtcGetDeviceError(dev))return 4;
 for(auto [a,b,c]:faces) {
  auto edge=[](int a,int b){
   float d=(pts[a].p-pts[b].p).norm();
   float w=max(0.f,(pts[a].n.dot(pts[b].n)-.6f)*2.5f)*min(1.f,.023f/max(.0001f,d));
   if(w>0)links[a].push_back({b,w});
  };
  edge(a,b);edge(b,c);edge(c,a);
 }
 fprintf(stderr,"%d samples, %d faces, %.2fs\n",nv,nf,omp_get_wtime()-start);
 vector<Sample> sum(nv),r(nv),irr(nv),occlusion(nv);
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<nv;i++){
   RNG gen{(u32)i*2750159u+1737u};
   sum[i]=illuminate(pts[i],gen,Q);
 }
 filter(sum,1);
 fprintf(stderr,"Direct %.2fs\n",omp_get_wtime()-start);
 const vector<Sample> direct=sum;
 for(int bounce=0;bounce<3;bounce++){
   for(int i=0;i<nv;i++){
    auto a=sum[i]*pts[i].rho;
    r[i]={a.n.cap(2.4f),a.d.cap(4.5f)};
   }
   #pragma omp parallel for schedule(dynamic,128)
   for(int i=0;i<nv;i++){
     V n=pts[i].n,org=pts[i].p+n*.0007f;
     V ax=n.cross(abs(n.x)>.8f?V{0,1,0}:V{1,0,0}).unit(),ay=n.cross(ax);
     RNG gen{((u32)i*123727u+181u)*(bounce+27)};
     float off=gen.f(),occ=0,local=0;
     int N=(bounce==0?64:32)*Q;
     Sample light;
     for(int k=0;k<N;k++) {
       float h=(k+gen.f())/N,phi=6.2831853f*off+k*2.39996323f;
       V dir=n*sqrtf(1-h)+(ax*cosf(phi)+ay*sinf(phi))*sqrtf(h);
       Ray ray;
       ray.p=org;ray.near=.001f;ray.dir=dir;ray.time=0;ray.t=12.f;ray.mask=~0U;ray.id=ray.flags=0;ray.geom=~0U;
       rtcIntersect1(scene,&ray,nullptr);
       if(ray.geom==~0U) {occ+=1; local+=1; continue;}
       auto [a,b,c]=faces[ray.tri];
       light=light+r[a]*(1-ray.u-ray.v)+r[b]*ray.u+r[c]*ray.v;
       occ+=min(1.f,ray.t*1.35f);local+=min(1.f,ray.t*6.f);
     }
     float ao=(occ/N)*.976f+.024f;
     irr[i]=light*(1.f/N)+Sample{{.066f,.059f,.053f},{.136f,.131f,.123f}}*ao;
     if(!bounce)occlusion[i].n.x=.40f+.60f*local/N;
   }
   filter(irr,6);
   #pragma omp parallel for schedule(static)
   for(int i=0;i<nv;i++){
     sum[i]=direct[i]+irr[i];
   }
   fprintf(stderr,"Bounce %d %.2fs\n",bounce+1,omp_get_wtime()-start);
 }
 filter(occlusion,2);
 int vi=0;
 for(auto sample:sum){
   sample=sample*occlusion[vi++].n.x;
   V pair[]={sample.n,sample.d};
   for(V c:pair)for(float x:{c.x,c.y,c.z})putchar(min(255,max(0,int(122.f*cbrtf(max(x,0.f))+.5f))));
 }
}
