import pandas as pd, numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':8.5,'pdf.fonttype':42,'ps.fonttype':42})
d=pd.read_csv('../data/BATU_HA_revision_batch.csv')
DEMS=[('SRTM','SRTM GL1','#D32F2F'),('COPERNICUS','Copernicus GLO30','#1976D2'),('ALOS','ALOS World 3D','#388E3C'),
      ('NASADEM','NASADEM','#F57C00'),('ASTER','ASTER GDEM v3','#9C27B0')]
piv=d.pivot(index='ID',columns='DEM',values='HI_M1'); names=d.groupby('ID').Basin.first().str.replace('_',' '); pub=d.groupby('ID').Pub_HI.first()
ids=list(piv.index); n=len(ids)
fig,ax=plt.subplots(figsize=(6.0,8.2))
bh=0.16; offs=(np.arange(5)-2)*bh
for j,(dem,lab,col) in enumerate(DEMS):
    ax.barh(np.arange(n)+offs[j],piv[dem].values,height=bh,color=col,label=lab,lw=0)
ax.scatter(pub.values,np.arange(n),marker='D',s=18,color='black',zorder=4,label='Published HI')
ax.set_yticks(np.arange(n)); ax.set_yticklabels(names.values,fontsize=7.5)
ax.set_ylim(n-0.5,-0.5)
ax.set_xlim(0,0.7); ax.set_xticks(np.arange(0,0.71,0.1)); ax.set_xlabel('Hypsometric integral (HI)',fontsize=9.5)
ax.xaxis.grid(True,color='#dddddd',lw=0.6); ax.set_axisbelow(True)
for s in ('top','right'): ax.spines[s].set_visible(False)
h=[Line2D([],[],ls='',marker='D',color='black',ms=5,label='Published HI')]+[Patch(color=c,label=l) for _,l,c in DEMS]
ax.legend(handles=h,loc='lower center',bbox_to_anchor=(0.45,1.0),ncol=3,frameon=False,fontsize=8.5,columnspacing=1.2,handlelength=1.4)
fig.tight_layout(pad=0.4)
fig.savefig('Figure_4.png',dpi=1250)
fig.savefig('Figure_4.tif',dpi=1250,pil_kwargs={'compression':'tiff_lzw'})
fig.savefig('Figure_4.pdf'); fig.savefig('Figure_4.eps')
