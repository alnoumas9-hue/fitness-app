"""Build assets/body.js from BodyParts3D STL files (CC BY 4.0, DBCLS).
usage: python3 -I tools/build_body.py <stl dir> <out.js>
Coordinates in: mm, -x = subject's right, -y = front, z = up. Out: metres, y up, +z front."""
import sys, os, base64, json
import numpy as np, trimesh, fast_simplification as fs
from scipy.spatial import cKDTree
from concurrent.futures import ProcessPoolExecutor
D, OUT = sys.argv[1], sys.argv[2]

# rig bone indices ---------------------------------------------------------
BN = ['pelvis','lumbar','thorax','neck','head',
 'scap','shH','hum','elH','fore','tw1','tw2','hand',
 'i1','i2','i3','m1','m2','m3','r1','r2','r3','l1','l2','l3','t0','t1','t2',
 'hipH','fem','knH','shin','foot','toes']
B = {n:i for i,n in enumerate(BN)}

# (group, blend rule, FMA ids, triangle budget multiplier)
P = [
 ('pec_up','pec',['FMA34690'],1.5),('pec_mid','pec',['FMA79979','FMA45874'],1.5),
 ('delt_ant','delt',['FMA34680'],1.6),('delt_lat','delt',['FMA34682'],1.6),('delt_post','delt',['FMA34684'],1.6),
 ('trap_up','trap',['FMA33586'],1.2),('trap_mid','trap',['FMA33584'],1.2),('trap_low','trap',['FMA33581'],1.2),
 ('lats','lat',['FMA13358'],1.2),('teres','cuff',['FMA32551'],1.2),('cuff','cuff',['FMA32547','FMA32553'],1.1),('cuff','cuff',['FMA32544'],.5),
 ('rhomboid','trap',['FMA13381','FMA13383'],.6),
 ('erector','spine',['FMA22740','FMA22742','FMA22751','FMA22779','FMA22878'],.8),
 ('abs','spine',['FMA13377'],1.5),('oblique','spine',['FMA13336'],1.3),('serratus','spine',['FMA13398'],1.3),
 ('biceps','arm',['FMA37684','FMA37686'],1.7),('brachialis','arm',['FMA37668','FMA37665'],1.3),
 ('triceps','arm',['FMA37695','FMA37697','FMA37699'],1.6),
 ('forearm','arm',['FMA38486','FMA38495','FMA38498','FMA38501','FMA38504','FMA37705','BP45','BP47','FMA38460','FMA38463','FMA38617','FMA38619','FMA38638','FMA38640','FMA38560','FMA38562','FMA38516','FMA38519','FMA38479','FMA38482'],1.0),
 ('glute_max','glute',['FMA22328'],1.3),('glute_med','hip',['FMA22330'],1.2),('tfl','hip',['FMA22425'],1.2),
 ('adductor','add',['FMA22450','FMA22452','FMA22456','FMA22459','FMA43883'],1.0),('sartorius','hip',['FMA22354'],1.3),
 ('hipflexor','hip',['FMA22342','FMA22322'],.35),
 ('quads','hip',['FMA38928','FMA38930','FMA38932'],1.5),('quads','hip',['FMA38934'],.5),
 ('hams','ham',['FMA45888','FMA45891','FMA22358','FMA22448'],1.4),
 ('gastroc','leg',['FMA45957','FMA45960'],1.6),('soleus','leg',['FMA22558'],1.2),
 ('tibialis','leg',['FMA22544','FMA22548','FMA22546'],1.1),('peroneal','leg',['FMA22552','FMA22554'],1.1),
 ('neck','spine',['FMA13408','FMA22728','FMA32540','FMA13390','FMA13392','FMA13388','FMA13346','FMA13348','FMA22876'],.9),
 ('tendon','hip',['FMA58776'],1.0),('tendon','leg',['FMA258847'],1.4),
 ('bone','scap',['FMA13322'],1.2),('bone','scap',['FMA13395'],.5),
 ('bone','spine',['BP28','FMA7857','FMA7882','FMA7909','FMA7957','FMA8066','FMA8175','FMA8229','FMA8283','FMA8364','FMA8445','FMA8531','FMA8533','FMA7886','FMA7913','FMA7976','FMA8070','FMA8194'],.5),
 ('bone','pelvis',['FMA16586'],.6),
 ('bone','arm',['FMA23130','FMA23464','FMA23467'],.6),('bone','hip',['FMA24474'],.5),('bone','leg',['FMA24477','FMA24480'],.8),('bone','patella',['FMA24486'],1.4),
]
MID = [('bone','spine',['FMA7486','FMA7487','FMA7488','FMA16202','FMA13076','FMA13075','FMA13074','FMA13073','FMA13072','FMA10081','FMA10059','FMA10037','FMA10014','FMA12525','FMA12524','FMA12523','FMA12522'],.5),
 ('tendon','spine',['FMA11336'],1.0),('neck','spine',['FMA7394','FMA55099'],.7),('rib','spine',['FMA9756'],.30)]
PH = dict(i1='FMA24451',i2='FMA24455',i3='FMA24460',m1='FMA24452',m2='FMA24456',m3='FMA24461',r1='FMA24453',r2='FMA24457',r3='FMA24462',
 l1='FMA24454',l2='FMA24458',l3='FMA24463',t0='FMA24464',t1='FMA24450',t2='FMA24459')
CARP = ['FMA24446','FMA24435','FMA24437','FMA24439','FMA24443','FMA23725','FMA24448','FMA24466','FMA24468','FMA24470','FMA24472']

def load(i):
    m = trimesh.load(f'{D}/{i}.stl', process=False); m.merge_vertices(); return m
def V(i): return load(i).vertices
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

# joints -------------------------------------------------------------------
def sphere(p):
    A=np.c_[2*p,np.ones(len(p))]; s=np.linalg.lstsq(A,(p**2).sum(1),rcond=None)[0]; return s[:3]
hum=V('FMA23130'); fem=V('FMA24474'); tib=V('FMA24477'); uln=V('FMA23467'); rad=V('FMA23464')
S=sphere(hum[(hum[:,2]>1318)&(hum[:,0]>-178)]); H=sphere(fem[(fem[:,2]>808)&(fem[:,0]>-88)])
e=hum[hum[:,2]<1065]; E=e.mean(0); k=fem[fem[:,2]<440]; K=(k.min(0)+k.max(0))/2; K[2]+=3
tal=V('FMA24482'); A=(tal.min(0)+tal.max(0))/2; A[2]=tal[:,2].max()-8
W=np.r_[rad[rad[:,2]<825],uln[uln[:,2]<825]].mean(0); W[2]-=8
ph={k:V(v) for k,v in PH.items()}
def top(p,q): # joint = end of p nearest to q's centroid
    c=q.mean(0); d=np.linalg.norm(p-c,axis=1); return p[np.argsort(d)[:max(6,len(p)//25)]].mean(0)
J=dict(pelvis=[0,-70,905],lumbar=[0,-75,945],thorax=[0,-75,1090],neck=[0,-65,1385],head=[0,-75,1478],
 scap=[-15,-125,1345],shH=S,hum=S,elH=E,fore=E,tw1=(E+W)/2,tw2=W,hand=W,hipH=H,fem=H,knH=K,shin=K,foot=A,toes=[-95,-172,4])
car=np.concatenate([V(c) for c in CARP]); mc={'i':'FMA24466','m':'FMA24468','r':'FMA24470','l':'FMA24472'}
for f in 'imrl':
    J[f+'1']=top(ph[f+'1'],V(mc[f])); J[f+'2']=top(ph[f+'2'],ph[f+'1']); J[f+'3']=top(ph[f+'3'],ph[f+'2'])
J['t0']=top(ph['t0'],V('FMA24443')); J['t1']=top(ph['t1'],ph['t0']); J['t2']=top(ph['t2'],ph['t1'])
J={k:np.asarray(v,float) for k,v in J.items()}
hb=[(B[k],ph[k]) for k in ph]+[(B['hand'],car)]
trees=[(b,cKDTree(p)) for b,p in hb]

def mk(n): return np.zeros((n,len(BN)))
def spine(v):
    z=v[:,2]; w=mk(len(v)); c=[890,1010,1130,1335,1425,1500]; ids=[0,1,2,2,3,4]
    for i in range(5):
        t=ss(c[i],c[i+1],z); m=(z>=c[i])&(z<c[i+1]); w[m,ids[i]]+=1-t[m]; w[m,ids[i+1]]+=t[m]
    w[z<c[0],0]=1; w[z>=c[-1],4]=1; return w
def tri(w0,h,b,t): # base weights -> helper -> bone
    a=np.clip(1-2*t,0,1)[:,None]; c=np.clip(2*t-1,0,1); w=w0*a; w[:,B[h]]+=1-a[:,0]-c; w[:,B[b]]+=c; return w
def one(n,b): w=mk(n); w[:,B[b]]=1; return w
def armdown(v):
    n=len(v); ax=(W-E)/np.linalg.norm(W-E); u=(v-E)@ax; L=np.linalg.norm(W-E)
    w=tri(one(n,'hum'),'elH','fore',ss(-38,38,u)); f=w[:,B['fore']].copy(); w[:,B['fore']]=0
    p=np.clip(u/L,0,1); a=np.clip(1-2*p,0,1); c=np.clip(2*p-1,0,1)
    w[:,B['fore']]=f*a; w[:,B['tw1']]=f*(1-a-c); w[:,B['tw2']]=f*c
    hnd=ss(L-14,L+12,u); m=hnd>0
    if m.any():
        d=np.stack([t.query(v[m])[0] for _,t in trees],1); d0=d.min(1,keepdims=True); q=np.exp(-((d-d0)/4.0)**2); q[d-d0>9]=0; q/=q.sum(1,keepdims=True)
        hw=mk(m.sum()); 
        for j,(b,_) in enumerate(trees): hw[:,b]+=q[:,j]
        w[m]=w[m]*(1-hnd[m,None])+hw*hnd[m,None]
    return w
def legdown(v,w0):
    z=v[:,2]; w=w0; t=ss(K[2]+48,K[2]-42,z) if False else 1-ss(K[2]-42,K[2]+48,z)
    f=w[:,B['fem']].copy(); w[:,B['fem']]=0; w+=tri(one(len(v),'fem'),'knH','shin',t)*f[:,None]
    ft=1-ss(A[2]-18,A[2]+30,z); s=w[:,B['shin']].copy(); w[:,B['shin']]=s*(1-ft); toe=ss(158,186,-v[:,1])
    w[:,B['foot']]+=s*ft*(1-toe); w[:,B['toes']]+=s*ft*toe; return w
def weights(rule,v):
    n=len(v); x,y,z=v.T
    if rule=='spine': return spine(v)
    if rule=='pelvis': return one(n,'pelvis')
    if rule=='scap': return one(n,'scap')*ss(20,70,-x)[:,None]+spine(v)*(1-ss(20,70,-x))[:,None]
    if rule=='patella': return one(n,'knH')
    if rule=='pec': 
        up=np.clip((z-1290)/50,0,1)*ss(50,110,-x)*.6; w0=spine(v)*(1-up)[:,None]; w0[:,B['scap']]+=up
        return tri(w0,'shH','hum',ss(98,190,-x))
    if rule=='delt': return tri(one(n,'scap'),'shH','hum',1-ss(S[2]-75,S[2]+22,z))
    if rule=='trap':
        t=ss(25,95,-x); return spine(v)*(1-t)[:,None]+one(n,'scap')*t[:,None]
    if rule=='lat':
        ins=np.array([-172,-72,1275]); d=np.linalg.norm(v-ins,axis=1); w0=spine(v); t=ss(1190,1260,z)*ss(80,130,-x)*.5; w0*=(1-t)[:,None]; w0[:,B['scap']]+=t
        return tri(w0,'shH','hum',1-ss(15,150,d))
    if rule=='cuff': return tri(one(n,'scap'),'shH','hum',ss(118,185,-x))
    if rule=='arm':
        w=armdown(v); t=ss(S[2]-55,S[2]+15,z)*(1 if True else 0); h=w[:,B['hum']].copy(); w[:,B['hum']]=h*(1-t); w[:,B['shH']]+=h*t*.6; w[:,B['scap']]+=h*t*.4; return w
    if rule=='hip': return legdown(v,tri(one(n,'pelvis'),'hipH','fem',1-ss(H[2]-65,H[2]+45,z)))
    if rule=='glute': return tri(one(n,'pelvis'),'hipH','fem',1-ss(705,865,z+ (x+90)*.35))
    if rule=='ham': return legdown(v,tri(one(n,'pelvis'),'hipH','fem',1-ss(H[2]-130,H[2]-40,z)))
    if rule=='add': return legdown(v,tri(one(n,'pelvis'),'hipH','fem',1-ss(H[2]-120,H[2]-10,z-(x+60)*-.4)))
    if rule=='leg': return legdown(v,one(n,'fem'))
    raise 0

def simp(v,f,target):
    if len(f)<=target: return v,f
    v2,f2=fs.simplify(v.astype(np.float32),f.astype(np.int32),target_count=int(target),agg=7); return v2.astype(float),f2
DENS=0.066 # tris per mm^2 budget
def part(a):
    g,rule,i,mul=a; m=load(i)
    if len(m.faces)<1: return None
    v,f=np.asarray(m.vertices),np.asarray(m.faces)
    if g=='oblique': # trim the aponeurosis that hides the rectus abdominis from the front
        t=cKDTree(V('FMA13377')[:,[0,2]]); c=v[f].mean(1); hide=(c[:,1]<-90)&((t.query(c[:,[0,2]])[0]<3)|(c[:,0]>-22)); f=f[~hide]
        k=trimesh.Trimesh(v,f,process=False); k.remove_unreferenced_vertices(); v,f=np.asarray(k.vertices),np.asarray(k.faces)
    if len(f)>60000:  # pre-reduce
        v,f=simp(v,f,30000)
    area=trimesh.Trimesh(v,f,process=False).area; v,f=simp(np.asarray(v),np.asarray(f),int(max(60,min(5200,area*DENS*mul/2))))
    return g,rule,i,v,f
def skin():
    m=load('FMA7163'); cs=trimesh.graph.connected_components(m.face_adjacency,nodes=np.arange(len(m.faces))); big=max(cs,key=len)
    f=m.faces; v=m.vertices; out=[]; print('skin comps',sorted(map(len,cs))[-4:])
    c=v[f].mean(1); x,y,z=c.T
    head=z>1398+(y+165)*.42; hand=(x<-190)&(((c-W)@((W-E)/np.linalg.norm(W-E)))>-14); foot=(x<0)&(z<88)
    for g,rule,mask,n in [('skin','headskin',head,16000),('skin','arm',hand,7000),('skin','leg',foot,3600)]:
        s=trimesh.Trimesh(v,f[mask],process=False); s.remove_unreferenced_vertices()
        cs=[c for c in trimesh.graph.connected_components(s.face_adjacency,nodes=np.arange(len(s.faces))) if len(c)>300]
        ext=lambda c: np.prod(np.ptp(s.vertices[s.faces[c]].reshape(-1,3),axis=0))
        print(rule,[(len(c),round(ext(c)/1e6,3)) for c in cs][:8])
        cc=max(cs,key=ext); s=trimesh.Trimesh(s.vertices,s.faces[cc],process=False); s.remove_unreferenced_vertices()
        vv,ff=np.asarray(s.vertices),np.asarray(s.faces)
        if len(ff)>80000: vv,ff=simp(vv,ff,60000)
        vv,ff=simp(vv,ff,n); out.append((g,rule,'FMA7163',vv,ff))
    return out
if __name__=='__main__':
    jobs=[(g,r,i,mul) for g,r,ids,mul in P for i in ids]; mid=[(g,r,i,mul) for g,r,ids,mul in MID for i in ids]
    with ProcessPoolExecutor(4) as ex:
        sk=ex.submit(skin); R=list(ex.map(part,jobs)); M=list(ex.map(part,mid)); sk=sk.result()
    M.append(sk[0]); R+=sk[1:]
    G=[]; blobs={}
    for name,L in (('right',R),('mid',M)):
        vs,fs_,gs,ws,o=[],[],[],[],0
        for g,rule,i,v,f in L:
            if g not in G: G.append(g)
            w=spine(v) if rule=='headskin' else weights(rule,v)
            if rule=='headskin': w=mk(len(v)); t=ss(1410,1475,v[:,2]); w[:,3]=1-t; w[:,4]=t
            assert np.allclose(w.sum(1),1,atol=1e-3),(g,rule,i,w.sum(1).min(),w.sum(1).max())
            vs.append(v); fs_.append(f+o); gs.append(np.full(len(v),G.index(g))); ws.append(w); o+=len(v)
        v=np.concatenate(vs); f=np.concatenate(fs_); w=np.concatenate(ws); g=np.concatenate(gs)
        idx=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,idx,1); ww/=ww.sum(1,keepdims=True); wq=np.round(ww*255).astype(int); wq[:,0]+=255-wq.sum(1)
        p=np.c_[v[:,0],v[:,2],-v[:,1]]; q=np.round(p*10).astype(np.int16)
        b=q.tobytes()+idx.astype(np.uint8).tobytes()+wq.astype(np.uint8).tobytes()+g.astype(np.uint8).tobytes()
        b+=b'\0'*(-len(b)%4); b+=f.astype(np.uint32 if o>65535 else np.uint16).tobytes()
        blobs[name]=dict(nv=int(len(v)),nf=int(len(f)),wide=bool(o>65535),b64=base64.b64encode(b).decode())
        print(name,len(v),len(f),len(b))
    joints={k:[round(float(p[0])/1000,4),round(float(p[2])/1000,4),round(-float(p[1])/1000,4)] for k,p in J.items()}
    open(OUT,'w').write('/* Derived from BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International. Decimated, mirrored and skinned. */\nwindow.BODY='+json.dumps(dict(groups=G,bones=BN,joints=joints,**blobs))+';\n')
    print(os.path.getsize(OUT))
