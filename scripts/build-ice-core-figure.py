"""Render the two independently binned records in docs/science-data (no interpolation)."""
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import MultipleLocator

root = Path(__file__).resolve().parents[1]
data = np.genfromtxt(root / 'docs/science-data/ice-core-2000-year-bins.csv', delimiter=',', names=True)
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':11,'axes.labelcolor':'#33465b',
                     'xtick.color':'#46576b','ytick.color':'#46576b','axes.edgecolor':'#c6d1dc'})
fig, axes = plt.subplots(2, 1, figsize=(12, 5.2), sharex=True, gridspec_kw={'hspace':.25})
fig.patch.set_facecolor('white')
x = data['age_kyr']
for ax, field, label, color, step in [
    (axes[0],'co2_ppm','Atmospheric CO₂ (ppm)','#166b8c',40),
    (axes[1],'temperature_c','Dome C temperature anomaly (°C)','#ad5b27',4)]:
    y = data[field]
    ax.plot(x, y, color=color, lw=1.7)
    ax.scatter(x[np.isfinite(y)],y[np.isfinite(y)],s=3,color=color,zorder=2)
    ax.set_title(label,loc='left',fontsize=12,fontweight='bold',color=color,pad=10)
    ax.yaxis.set_major_locator(MultipleLocator(step))
    ax.grid(axis='y',color='#e4eaf0',lw=.8)
    ax.spines[['top','right']].set_visible(False)
    ax.tick_params(length=3)
    ax.set_xlim(800,0)
axes[0].set_ylim(165,315)
axes[1].axhline(0,lw=.9,color='#8595a4',ls='--')
axes[1].set_xlabel('Thousands of years before 1950', labelpad=10)
axes[1].set_xticks(np.arange(0,801,100))
fig.subplots_adjust(left=.10,right=.98,bottom=.13,top=.91)
fig.savefig(root / 'public/images/science/ice-core-history.png', dpi=160, bbox_inches='tight', pad_inches=.14)
