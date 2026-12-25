import math,subprocess,sys,json,urllib.parse
lat,lon=44.2558181,-69.0277093
a=6378137.0;f=1/298.257223563;e2=f*(2-f);k0=.9996
def utm(lat,lon):
    p=math.radians(lat);l=math.radians(lon+69);n=a/math.sqrt(1-e2*math.sin(p)**2);t=math.tan(p)**2;ep=e2/(1-e2);c=ep*math.cos(p)**2;A=l*math.cos(p)
    M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*math.sin(4*p)-(35*e2**3/3072)*math.sin(6*p))
    return 500000+k0*n*(A+(1-t+c)*A**3/6), k0*(M+n*math.tan(p)*(A*A/2+(5-t+9*c+4*c*c)*A**4/24))
if __name__=="__main__":
    x,y=utm(lat,lon);print(x,y)
    json.dump([x,y],open("origin.json","w"))
    def get(url,params,out):
        q=url+"?"+urllib.parse.urlencode(params)
        subprocess.run(["curl","-s","-m","55","-A","site-model/1.0","-o",out,q])
    dem="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
    naip="https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage"
    job=sys.argv[1]
    def bb(r,cx=0,cy=0): return f"{x+cx-r},{y+cy-r},{x+cx+r},{y+cy+r}"
    P=dict(bboxSR=32619,imageSR=32619,f="image")
    if job=="demnear": get(dem,dict(P,bbox=bb(256),size="1024,1024",format="tiff",pixelType="F32",interpolation="RSP_BilinearInterpolation"),"dem_near.tif")
    if job=="demmid": get(dem,dict(P,bbox=bb(1024),size="1024,1024",format="tiff",pixelType="F32",interpolation="RSP_BilinearInterpolation"),"dem_mid.tif")
    if job=="demfar": get(dem,dict(P,bbox=bb(8192),size="1024,1024",format="tiff",pixelType="F32",interpolation="RSP_BilinearInterpolation"),"dem_far.tif")
    if job=="naipnear": get(naip,dict(P,bbox=bb(128),size="1536,1536",format="jpgpng"),"naip_near.img")
    if job=="naipmid": get(naip,dict(P,bbox=bb(1024),size="2048,2048",format="jpgpng"),"naip_mid.img")
    if job=="naipfar": get(naip,dict(P,bbox=bb(8192),size="2048,2048",format="jpgpng"),"naip_far.img")
