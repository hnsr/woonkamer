// Procedural sRGB oak, in millimetres. Generates a repeating 3.6 m square.
// g++ -O3 -std=c++17 -fopenmp tools/oak.cpp -o /tmp/thuis-oak
// /tmp/thuis-oak | magick ppm:- -quality 94 -sampling-factor 4:4:4 assets/oak.jpg
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>

namespace {
constexpr int N=3072, lanes=24, w=N/lanes;
constexpr double mm=3600./N;
using RGB=std::array<double,3>;
unsigned char image[N][N][3];

uint32_t hash(uint32_t x) {
  x ^= x>>16;
  x *= 0x7feb352du;
  x ^= x>>15;
  x *= 0x846ca68bu;
  return x^(x>>16);
}
double random(uint32_t i) {return hash(i)/4294967296.;}
double mix(double a, double b, double t) {return a+(b-a)*t;}
double smooth(double t) {return t*t*(3-2*t);}
double sat(double x) {return std::clamp(x,0.,1.);}
double sq(double x) {return x*x;}
double n(double x,double y,int layer=0) {
  int xi=int(std::floor(x)),yi=int(std::floor(y));
  double tx=smooth(x-xi),ty=smooth(y-yi);
  uint32_t step=0x9e3779b9u,s=uint32_t(xi)+uint32_t(yi)*step+layer*0xca4908a3u;
  return mix(mix(random(s),random(s+1),tx),mix(random(s+step),random(s+step+1),tx),ty)*2-1;
}

struct Board {
  double tint,lightness,cx,depth,tilt,phase,ringW,figure,stretch;
  double knotX,knotY,knotRadius,knotEcc,knotTilt;
  explicit Board(int id,int pixels) {
    uint32_t seed=hash(id+14925);
    auto pick=[&](double a,double b){return mix(a,b,random(seed++));};
    lightness=pick(-13,13)+pick(-6,6);
    tint=pick(-4,4);
    phase=pick(50,35000);
    // Flat-sawn oak varies from nearly straight grain to cathedral figures.
    cx=pick(-75,221);
    depth=pick(35,160);
    tilt=pick(-.038,.038);
    ringW=pick(3.1,5.9);
    figure=pick(.67,1.28);
    stretch=pick(.69,1.41);
    knotX=pick(-8,157);
    knotY=pick(50,pixels*mm-50.);
    knotRadius=pick(0.,1.)<.25 ? pick(2.4,9.3) : 0.;
    knotEcc=pick(1.05,2.95);
    knotTilt=pick(-.34,.34);
  }

  RGB sample(double x,double y,double length) const {
    // Deform the local fibre axis around the base of occasional branches.
    double u=x+phase,v=y+phase;
    double fleck=0,bend=0;
    if (knotRadius>0 && std::abs(y-knotY)<knotRadius*14) {
      double q=(y-knotY)/knotEcc;
      double p=x-knotX+(y-knotY)*knotTilt+1.1*n(u*.07,v*.15);
      double d=std::sqrt(sq(q)+sq(p))/knotRadius;
      double f=d+.28*n(u*.22,v*.13)+.12*n(u*.5,v*.32);
      fleck=-47*sat((1.-f)*3)-24*std::exp(-sq((f-.93)*6))
        +15*std::sin(f*13)*std::exp(-f*.75)+7*std::exp(-sq((f-1.6)*2.1));
      bend=-p*1.36*std::exp(-sq(d*.43));
    }
    // Slow undulation and smaller waves in each annual ring.
    const double axis=x+bend+6*n(u/102,v/233)+2*n(u/52,v/73)+.65*n(u/13,v/19);
    double c=cx+9*n(phase,v/368)+1.4*n(phase,v/94);
    double z=depth+tilt*(y-length*.5)+6.2*n(phase+66,v/270)+1.2*n(phase+1,v/107);
    double R=std::sqrt(sq(axis-c)+sq(z));
    R+=1.3*n((phase+R)/12,v/157)+.55*n(u/11,v/61)+.18*n(u/3,v/13);
    double rings=R/ringW+.21*n(R/15,phase)+.064*n(u/2.5,v/4.2);
    double band=rings-std::floor(rings);
    double growth=2.4-12*std::exp(-sq((band-.21)/.114))+3.*std::sin(6.283*(band-.32));
    double grain=growth*(.74+.43*n(u/63,v/143)) + 6*n((R+phase)*.181,v/174,1);
    // Wavy streaks at different scales, tiny dark vessels, pale medullary rays.
    double U=phase+axis+.3*n(u/11,v/11),V=v*stretch;
    grain+=10.2*n(U/27,V/164,2)+6*n(U/10,V/97,3)+4*n(U/3.3,V/83,4)
        +4.6*n(U/.97,V/31,5)+3.8*n(U/.77,V/8.5,6);
    double pores=sat((n(U/.94,V/7,7)-.38)*3.);
    grain-=pores*(6+8*std::exp(-sq((band-.21)/.23)));
    grain-=20*sat((n(U/2.5,V/31,8)+n(U/9,V/109,9)*.58-.84)*3);
    grain-=17*sat((n(U/6.2,V/56,16)+n(U/17,V/105,17)*.72-.93)*3);
    double ray=n((U+.13*V)/8,(V+.19*U)/1.9,10);
    grain+=11.*sat((ray+.6*n(U/31,V/53,11)-.89)*3);
    double broad=8.5*n(u/96,v/246,12)+4.8*n(u/31,v/24,13)+3.6*n(u/8,v/7,14);
    double value=lightness+broad+fleck+figure*grain;
    // The micro bevels are more visible along the long edges than the ends.
    double side=std::min(x,150.-x),end=std::min(y,length-y);
    double line=1-.31*std::exp(-sq(side/.82))-.092*std::exp(-sq(end/.61));
    value+=5.8*std::exp(-sq((x-1.5)/.83))-3.*std::exp(-sq((150-x-1.5)/.9));
    double chroma=tint+2.6*n(U/72,V/101,15);
    return {(174.+1.06*value+.64*chroma)*line,
            (129.+value-.36*chroma)*line,
            (84.+.88*value-.92*chroma)*line};
  }
};
}

int main() {
  // Stagger the end joints, with a circular row of three strips per lane.
  // Wrapping the integral pixel index keeps grain continuous across the tile.
  #pragma omp parallel for schedule(dynamic)
  for(int lane=0;lane<lanes;lane++) {
    int pos=(lane*555+int(random(lane+81)*232))%N;
    int a=875+int(random(lane+96)*286),b=901+int(random(lane+412)*255);
    int part=0;
    for (int length : {a,b,N-a-b}) {
      Board board(lane*3+part++,length);
      for (int j=0;j<length;j++) for(int i=0;i<w;i++) {
        RGB total={};
        for(double dy : {.25,.75}) for(double dx : {.25,.75}) {
          RGB c=board.sample((i+dx)*mm,(j+dy)*mm,length*mm);
          for(int k=0;k<3;k++) total[k]+=c[k]*.25;
        }
        int x=lane*w+i,y=(pos+j)%N;
        double grain=(random(x+y*N)-.5)*7.5;
        for(int k=0;k<3;k++) image[y][x][k]=(unsigned char)std::clamp(total[k]+grain+.5,0.,255.);
      }
      pos=(pos+length)%N;
    }
  }
  std::printf("P6\n%d %d\n255\n",N,N);
  std::fwrite(image,1,sizeof(image),stdout);
}
