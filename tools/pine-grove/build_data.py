"""Turn the downloaded terrain, imagery, roads and footprints into assets/site-data.js.
Run inside the folder holding dem_*.npy, naip_*.img, osm.json, st.json, origin.json (see fetch.py, tiles.py).
Local frame: metres east/north of the address point (UTM 19N); heights in metres (NAVD88)."""
import json,base64,io,sys,math,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageFile
ImageFile.LOAD_TRUNCATED_IMAGES=True
sys.path.insert(0,os.path.dirname(__file__))
from fetch import utm
OUT=sys.argv[1]
ox,oy=json.load(open('origin.json'))
rng=np.random.default_rng(7)
near,mid,far=(np.load(f'dem_{n}.npy').astype(float) for n in('near','mid','far'))
bad=~np.isfinite(far)|(far<-5)|(far>600)
far[bad]=0
print('far cells cleaned',bad.sum())
def grid(z,r,x0,x1,y0,y1,step):
    """Bilinear heights at grid vertices; rows run north to south."""
    n=z.shape[0];cell=2*r/n
    X=np.arange(x0,x1+.1,step);Y=np.arange(y1,y0-.1,-step)
    c=np.clip((X+r)/cell-.5,0,n-1.001);q=np.clip((r-Y)/cell-.5,0,n-1.001)
    j=c.astype(int);i=q.astype(int);b=(c-j)[None,:];a=(q-i)[:,None]
    f=lambda I,J:z[np.ix_(I,J)]
    return (1-a)*((1-b)*f(i,j)+b*f(i,j+1))+a*((1-b)*f(i+1,j)+b*f(i+1,j+1))
NX0,NX1,NY=-184,136,160
F=grid(far,8192,-8192,8192,-8192,8192,64); F[F<.2]=-6
M=grid(mid,1024,-1024,1024,-1024,1024,4)
M[M<-1]=-4
N=grid(near,256,NX0,NX1,-NY,NY,1)
def blend(fine,fs,x0,y1,coarse,cs,cx0,cy1,w):
    """Ease the edge of a fine grid onto the coarse one so the seams close."""
    h,k=fine.shape;X=x0+np.arange(k)*fs;Y=y1-np.arange(h)*fs
    c=(X-cx0)/cs;q=(cy1-Y)/cs;j=np.minimum(c.astype(int),coarse.shape[1]-2);i=np.minimum(q.astype(int),coarse.shape[0]-2);b=(c-j)[None,:];a=(q-i)[:,None]
    f=lambda I,J:coarse[np.ix_(I,J)]
    C=(1-a)*((1-b)*f(i,j)+b*f(i,j+1))+a*((1-b)*f(i+1,j)+b*f(i+1,j+1))
    d=np.minimum(np.minimum.outer(np.minimum(np.arange(h),h-1-np.arange(h)),np.full(k,9e9)),np.minimum(np.arange(k),k-1-np.arange(k))[None,:])*fs
    t=np.clip(d/w,0,1);return fine*t+C*(1-t)
M=blend(M,4,-1024,1024,F,64,-8192,8192,48)
N=blend(N,1,NX0,NY,M,4,-1024,1024,8)
def b64(a): return base64.b64encode(a.astype('<i2').tobytes()).decode()
def H(E,Nn):
    r=np.clip((1024-Nn)/4,0,511.99);c=np.clip((E+1024)/4,0,511.99);return M[int(r),int(c)]
# Roads
osm=json.load(open('osm.json'))['elements'];roads=[]
for e in osm:
    if 'highway' not in e['tags']:continue
    p=[tuple(a-b for a,b in zip(utm(g['lat'],g['lon']),(ox,oy))) for g in e['geometry']]
    main=e['tags']['highway']=='trunk'
    p=[q for q in p if abs(q[0])<1100 and abs(q[1])<1150]
    if len(p)<2:continue
    if main and any(abs(q[0]+4)<2 and abs(q[1]+30)<2 for q in p):
        # Route 1 past the property comes from the drone photo; OSM is a few metres off here
        seg=[(-33.2,-64.5),(-19.3,-47.4),(-11.3,-37.7),(-2.7,-27.0),(6.9,-15.3),(17.4,-2.3),(27.9,10.6)]
        p=[q for q in p if q[1]<-110]+seg+[q for q in p if q[1]>60]
    roads.append(dict(name=e['tags'].get('name') or '',main=main,gravel='gravel' in e['tags'].get('surface','') or not e['tags'].get('name'),w=8.4 if main else 4.2,p=[[round(a,1),round(b,1)] for a,b in p]))
trunk=[r for r in roads if r['main']]
if len(trunk)>1: # Route 1 changes name at the town line; join the pieces south to north
    trunk.sort(key=lambda r:min(q[1] for q in r['p']));pts1=[]
    for t in trunk:
        for q in (t['p'] if t['p'][0][1]<t['p'][-1][1] else t['p'][::-1]):
            if not pts1 or q[1]>pts1[-1][1]+1:pts1.append(q)
    roads=[r for r in roads if not r['main']]+[dict(trunk[0],name='Route 1',p=pts1)]
# Footprints → oriented boxes
houses=[]
for f in json.load(open('st.json'))['features']:
    r=np.array(f['geometry']['rings'][0])-[ox,oy];c=r.mean(0)
    if abs(c[0])>1000 or abs(c[1])>1000:continue
    if -100<c[0]<0 and -50<c[1]<45:continue # the property itself is modelled by hand
    best=None
    for a in np.radians(range(0,90,2)):
        R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]);q=r@R.T;lo,hi=q.min(0),q.max(0);A=np.prod(hi-lo)
        if best is None or A<best[0]:best=(A,a,(lo+hi)/2@R,hi-lo)
    _,a,c,s=best
    houses.append([round(float(v),2) for v in(c[0],c[1],s[0],s[1],a)])
# Tree cover from the imagery: canopy is darker and rougher than lawns, roofs and roads
im=Image.open('naip_mid.img').convert('RGB');A=np.asarray(im).astype(float)
L=np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(3))).astype(float)
z2=np.kron(M[:-1,:-1],np.ones((4,4)))
E,Nn=np.meshgrid(np.arange(2048)-1023.5,1023.5-np.arange(2048))
mask=Image.new('L',(2048,2048),255);g=ImageDraw.Draw(mask);P=lambda q:(q[0]+1024,1024-q[1])
for r in roads:g.line([P(q) for q in r['p']],fill=0,width=int(r['w']+(9 if r['main'] else 3)))
for h in houses:
    x,y=P(h);k=max(h[2],h[3])/2+4;g.ellipse((x-k,y-k,x+k,y+k),fill=0)
right=E>612 # the image is two flights with different exposure
tree=(L<np.where(right,118,124))&(z2>2.6)&(np.asarray(mask)>0)
tree=np.asarray(Image.fromarray((tree*255).astype('uint8')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(11)))>127 # shadows between crowns are not gaps
tree&=(np.asarray(mask)>0)&(z2>2.6)
print('tree cover of land',round(tree.sum()/(z2>2).sum(),2))
Image.fromarray((tree*255).astype('uint8')).resize((1000,1000)).save('mask.jpg')
pts=[]
def scatter(cell,ok,near):
    n=int(2048/cell)
    for i in range(n):
        for j in range(n):
            e=-1024+(j+rng.random())*cell;m=-1024+(i+rng.random())*cell
            inn=NX0+2<e<NX1-2 and -NY+2<m<NY-2
            if inn!=near:continue
            if tree[min(2047,int(1024-m)),min(2047,int(e+1024))]:pts.append((e,m))
scatter(7.4,tree,False);nm=len(pts)
mt=np.array(pts);print('mid trees',nm)
pts=[];scatter(4.9,tree,True);nt=np.array(pts);print('near trees',len(pts))
# Textures
rgb=A/255
lum=rgb.mean(2,keepdims=True)
green=np.array([.20,.27,.115])*(.55+lum*1.5)
t=np.asarray(Image.fromarray((tree*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2)))[...,None]/255
base=rgb*np.where(right[...,None],np.array([1.02,.97,.9]),np.array([.96,1.03,.86]))
tex=np.clip(green*t+base*(1-t),0,1)
sea=(z2<.3)[...,None];tex=np.where(sea,np.array([.16,.17,.13]),tex)
def webp(a,size,q):
    b=io.BytesIO();Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).resize((size,size),Image.LANCZOS).save(b,'WEBP',quality=q,method=6);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
fi=np.asarray(Image.open('naip_far.img').convert('RGB').filter(ImageFilter.GaussianBlur(1))).astype(float)/255
fl=fi.mean(2,keepdims=True);ft=np.clip((.52-fl)*8,0,1);fg=np.array([.17,.25,.105])*(.6+fl*1.4)
ftex=fg*ft+fi*(1-ft)
data=dict(near=dict(x0=NX0,x1=NX1,y0=-NY,y1=NY,step=1,h=b64(np.round(N*100))),mid=dict(x0=-1024,x1=1024,y0=-1024,y1=1024,step=4,h=b64(np.round(M*100))),far=dict(x0=-8192,x1=8192,y0=-8192,y1=8192,step=64,h=b64(np.round(F*50))),
 roads=roads,houses=houses,trees=b64(np.round(mt*30)),nearTrees=b64(np.round(nt*100)),midTex=webp(tex,2048,72),farTex=webp(ftex,1024,75))
s='window.PINE_GROVE='+json.dumps(data,separators=(',',':'))+';\n'
open(OUT,'w').write(s);print('houses',len(houses),'roads',len(roads),'MB',round(len(s)/1e6,2))
coast=[tuple(round(a-b) for a,b in zip(utm(g['lat'],g['lon']),(ox,oy))) for e in osm if e['tags'].get('natural')=='coastline' for g in e['geometry']]
print('coast near lane',[q for q in coast if 300<q[0]<520 and -400<q[1]<-100]);print('lane end heights',[(d,round(float(H(365+d*.6,-236-d*.8)),1)) for d in range(0,80,8)])
