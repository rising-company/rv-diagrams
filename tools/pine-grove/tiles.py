import json,sys,subprocess,urllib.parse
from concurrent.futures import ThreadPoolExecutor
ox,oy=json.load(open('origin.json'))
U="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
import os
def go(a):
    n,r,i,j=a; s=2*r/4; x=ox-r+i*s; y=oy+r-(j+1)*s; o=f"t/{n}_{i}_{j}.tif"
    if os.path.exists(o) and os.path.getsize(o)>262144: return
    q=U+"?"+urllib.parse.urlencode(dict(bbox=f"{x},{y},{x+s},{y+s}",bboxSR=32619,imageSR=32619,size="256,256",format="tiff",pixelType="F32",interpolation="RSP_BilinearInterpolation",f="image"))
    subprocess.run(["curl","-s","-m","25","--retry","1","-A","site-model/1.0","-o",o,q])
J=[(n,r,i,j) for n,r in(("near",256),("mid",1024),("far",8192)) for i in range(4) for j in range(4)]
with ThreadPoolExecutor(8) as e:list(e.map(go,J))
import numpy as np
from PIL import Image
for n,r in(("near",256),("mid",1024),("far",8192)):
    z=np.zeros((1024,1024),'f4')
    for i in range(4):
        for j in range(4):
            z[j*256:j*256+256,i*256:i*256+256]=np.array(Image.open(f"t/{n}_{i}_{j}.tif"))
    np.save(f"dem_{n}.npy",z);print(n,z.min(),z.max(),z[512,512])
