import React from 'react';
const puffs = [[0,250,110],[130,205,95],[245,260,100],[380,285,80],[520,300,70],[680,295,75],[840,275,90],[960,215,100],[1090,240,115],[1200,190,90]];
export const Clouds = () => <svg className="clouds" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence baseFrequency=".018" numOctaves="4" /><feDisplacementMap in="SourceGraphic" scale="55" /><feGaussianBlur stdDeviation="2" /></filter>
  {([['var(--cloud-back)', -55], ['var(--cloud-front)', 25]] as const).map(([fill, y]) => <g key={y} fill={fill} filter="url(#soft)" transform={`translate(${y} ${y})`}>{puffs.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy} r={r} />)}<rect x="-80" y="290" width="1360" height="120" /></g>)}
</svg>;
export const Logo = () => <span className="logo"><i />CloudPulse</span>;
