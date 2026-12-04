# 根据肘/腕目标点反解手臂欧拉角（three.js XYZ 顺序），用来写关键帧
from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import numpy as np
from scipy.optimize import minimize
SH = np.array([0.5, 1.1, 0.05]); UP = 0.25; FORE = 0.2
def Rx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a): c,s=np.cos(a),np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def fk(p, k=1.0):
    sx,sy,sz,ex,ez = p
    R1 = Rx(sx)@Ry(sy)@Rz(sz); R2 = R1@Rx(ex)@Rz(ez)
    el = SH + R1@np.array([0,-UP*k,0]); wr = el + R2@np.array([0,-FORE*k,0])
    return el, wr
CAP = {'chin':1.5,'shh':1.55,'thumb':1.4,'shock':1.3,'nape':1.3,'crossL':1.2,'crossR':1.2}
def solve(el_t, wr_t, x0=(-0.5,0,0,-1,0), cap=1.0):
    el_t, wr_t = np.array(el_t), np.array(wr_t)
    k = float(np.clip(np.linalg.norm(wr_t-SH)/((UP+FORE)*0.92), 1.0, cap))
    d_el = (el_t-SH)/np.linalg.norm(el_t-SH)*UP*k + SH
    def f(p):
        el, wr = fk(p, k)
        dw = (wr_t-d_el); dw = dw/np.linalg.norm(dw)*FORE*k + d_el
        return np.sum((el-d_el)**2)*3 + np.sum((wr-dw)**2) + 0.002*(p[1]**2)
    best=None
    for s in range(30):
        x = np.array(x0) + np.random.randn(5)*0.8
        r = minimize(f, x, method='L-BFGS-B', bounds=[(-3.2,1),(-1.5,1.5),(-1.5,3),(-2.6,0.3),(-2.2,1.2)])
        if best is None or r.fun < best.fun: best = r
    return best.x, best.fun, k
import sys, json
T = {
 'hug':   ((0.62,0.88,0.28),(0.3,0.8,0.62)),
 'chin':  ((0.42,1.0,0.6),(0.1,1.52,0.62)),
 'shh':   ((0.45,1.05,0.55),(0.05,1.5,0.66)),
 'shock': ((0.78,1.5,0.12),(0.42,1.82,0.18)),
 'nape':  ((0.78,1.62,-0.05),(0.3,1.9,-0.12)),
 'hip':   ((0.82,0.95,-0.05),(0.62,0.74,0.12)),
 'crossL':((0.55,0.9,0.42),(0.05,0.98,0.66)),
 'crossR':((0.55,0.88,0.40),(0.05,0.92,0.7)),
 'thumb': ((0.42,1.02,0.38),(0.22,1.22,0.68)),
 'palm':  ((0.7,1.08,0.25),(0.85,1.12,0.45)),
 'fist':  ((0.72,0.88,0.05),(0.42,0.92,0.48)),
 'point': ((0.75,1.12,0.12),(0.95,1.15,0.2)),
 'wave':  ((0.82,1.28,0.08),(0.92,1.48,0.12)),
 'shrug': ((0.72,0.88,0.12),(0.86,0.95,0.32)),
 'grabFoot': ((0.75,0.88,0.05),(0.78,0.66,0.12)),
 'side':  ((0.75,1.1,0.05),(0.95,1.12,0.05)),
 'up':    ((0.7,1.35,0.05),(0.78,1.55,0.08)),
 'wide':  ((0.72,0.9,0.18),(0.55,0.82,0.5)),
 'patIn': ((0.6,0.86,0.3),(0.28,0.78,0.66)),
}
out={}
for k,(e,w) in T.items():
    x,fun,kk = solve(e,w,cap=CAP.get(k,1.0))
    out[k] = dict(ShX=round(x[0],2), ShY=round(x[1],2), ShZ=round(x[2],2), ElX=round(x[3],2), ElZ=round(x[4],2), Len=round(kk,2))
    print(k, out[k], 'err=%.4f'%fun)
json.dump(out, open(str(REPO / 'tools/arm_ik.json'),'w'), indent=1)
