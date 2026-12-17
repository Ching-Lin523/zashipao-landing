import { Children, cloneElement, isValidElement, useId, type ReactNode, type SVGProps } from 'react';

type ChairProps = SVGProps<SVGSVGElement>;
const ink = '#403A32';
/** Shared drawing scale; each chair remains independently usable and accessible. */
const pigmentColors = ['#BB5944', '#C76950', '#B9986B', '#C5A77C', '#C9AE84', '#454643', '#50514B', '#777870', '#A17C54', '#AF8B61', '#D8C49D', '#B58E5E', '#4F6B59', '#506B59', '#C5BAA3'];
function mutedPigment(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  if (hex === '#BB5944' || hex === '#C76950') {
    const warm = hex === '#BB5944' ? [186, 72, 43] : [196, 88, 49];
    return `rgb(${warm.join(',')})`;
  }
  const gray = rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11;
  return `rgb(${rgb.map(c => Math.round(c * .82 + gray * .18)).join(',')})`;
}
function ChairCanvas({ children, wash = 'standard', ...props }: ChairProps & { wash?: 'standard' | 'office' }) {
  const id = `chair-${useId().replace(/:/g, '')}`;
  // Only pigment is textured. Furniture contours stay crisp at the small display size.
  const paint = (nodes: ReactNode): ReactNode => Children.map(nodes, node => {
    if (!isValidElement<SVGProps<SVGElement>>(node)) return node;
    const colorIndex = pigmentColors.indexOf(String(node.props.fill));
    return cloneElement(node, {
      ...(colorIndex >= 0 ? { fill: `url(#${id}-paint-${colorIndex})` } : {}),
      ...(node.props.children ? { children: paint(node.props.children) } : {}),
    });
  });
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 112" fill="none" stroke={ink} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <defs>
      <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="8" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 .25" />
        <feComposite in="SourceGraphic" operator="in" />
      </filter>
      <mask id={`${id}-paper`} maskUnits="userSpaceOnUse" x="0" y="0" width="88" height="112">
        <path fill="white" stroke="none" d="M0 0H88V112H0Z" />
        {/* Uneven unpainted paper: broad dry-brush breaks, not white paint. */}
        {wash === 'office' ? <g fill="black" stroke="none">
          <path d="M26 19q4-2 9-1l-2 2-3 1 2 1-4 2-3-1 1-2Z" />
          <path d="M29 29q2-3 5-2l-1 3 2 1-3 2 1 2-3 3-2-1 1-3-2-1Z" />
          <path d="M46 20l5-1-1 2 3 1-2 2-4-1-2 1-1-2Z" />
          <path d="M43 36q5-3 9-1l-2 2 1 2-4 1 1 2-4 2-3-1 2-3-2-1Z" />
          <path d="m27 44 4-2 2 1-2 2 1 2-4 1-2-1Zm24 4 5-2-1 3-3 2-2-1Z" />
          <path d="M23 62l7-2 5 1-2 2-4-1-3 2Zm17 3 6-2 4 1-2 2-5 1Zm15-4 5-1 2 2-5 2Z" />
          <path d="m43 79 2-2 1 3-2 4-1-1Z" />
        </g> : <g fill="black" stroke="none">
          <path d="M14 17Q33 12 54 16L62 19Q42 17 30 23L16 25Z" />
          <path d="M27 25Q30 28 28 36L25 49 30 52Q34 38 35 31L38 23Z" />
          <path d="m43 30 15-5-3 5-9 6-4 12-3 2 2-13Z" />
          <path d="M15 59Q35 53 54 57L61 60Q38 58 24 64L16 63Z" />
          <path d="m30 66 18-3 13 1-4 3-17 2Z" />
          <path d="m18 81 8-9-2 12-4 11-3 1Zm39-5 5-2 5 17-3 2Z" />
        </g>}
      </mask>
      {pigmentColors.map((color, index) => <pattern key={color} id={`${id}-paint-${index}`} patternUnits="userSpaceOnUse" width="88" height="112">
        <g mask={`url(#${id}-paper)`} stroke="none">
          <path fill={mutedPigment(color)} filter={`url(#${id}-grain)`} d="M0 0H88V112H0Z" />
          <path fill={mutedPigment(color)} fillOpacity=".24" d="M15 20Q27 12 60 14L60 16Q32 15 17 23ZM18 52Q38 55 64 49L65 52Q41 59 18 55ZM17 67Q39 74 68 64L66 68Q35 77 17 70Z" />
        </g>
      </pattern>)}
    </defs>
    {paint(children)}
  </svg>;
}

export function RedPlasticChair(props: ChairProps) {
  return <ChairCanvas aria-label="紅色塑膠椅" role="img" {...props}>
    <path fill="#BB5944" d="M19 57 15 22Q14 15 21 14L57 12Q64 12 65 19L68 53 72 65 64 99 59 100 61 70 29 72 23 101 18 101 21 70 13 65Z"/>
    <path fill="#C76950" d="m18 56 42-5 12 12-43 6-16-4Z"/>
    <path d="m29 71 2 25-4 2-5-24m40-5 10 24-4 1-10-24"/>
    <path fill="#F9F6EF" d="M25 24q-3 0-2 4l3 20 5-1-2-21q0-3-4-2Zm12-2q-3 0-3 4l2 20 5-1-1-21q0-3-3-2Zm12-1q-3 0-3 4l1 19 5-1 1-19q0-4-4-3Z"/>
    <path d="m20 60 36-4m-31 9 35-5M19 19l39-3" stroke="#8E4738" strokeWidth=".8"/>
  </ChairCanvas>;
}
export function WindsorChair(props: ChairProps) {
  return <ChairCanvas aria-label="原木溫莎椅" role="img" {...props}>
    <path fill="#B9986B" d="m26 66-9 35 4 1 12-35m22-1 11 35 4-1-7-35m-32 0 5 28 4-1-2-29m17-1-6 31 4 1 9-29"/>
    <path d="m24 83 39 1m-28-6 16 1"/>
    <path fill="#C5A77C" d="M18 61q18-10 43-4l10 6q1 5-7 7-25 6-46-1-6-3 0-8Z"/>
    <path fill="#C9AE84" d="M19 59 16 34Q14 12 36 10q25-2 30 20l2 28-4 1-3-28Q56 14 37 15 20 16 21 34l2 24Z"/>
    <path d="m27 22 3 36m7-40 1 39m10-37-2 37m11-31-3 31" stroke="#796348" strokeWidth="1.8"/>
    <path d="M22 64q20 5 41-1m-40 5q19 4 36 0" stroke="#907651" strokeWidth=".7"/>
  </ChairCanvas>;
}
export function OfficeChair(props: ChairProps) {
  return <ChairCanvas wash="office" aria-label="黑色辦公椅" role="img" {...props}>
    <path fill="#454643" d="M27 15q13-5 31-1 5 2 4 8l-2 29q-1 5-7 6l-26-3q-5-1-5-7l1-25q0-5 4-7Z"/>
    <path d="m29 20-2 27q12 4 27 3l3-29" stroke="#777770" strokeWidth=".8"/>
    <path d="m43 56 1 6" strokeWidth="4"/>
    <path fill="#50514B" d="M23 60q17-5 36-1l10 6q3 5-3 7l-38 1-13-7q-2-4 8-6Z"/>
    <path d="m19 63-1-14 9 1m35 11 6-14-10-1" strokeWidth="2.6"/>
    <path d="m14 49 12 2m35-6 12 2" stroke="#50514B" strokeWidth="4"/>
    <path fill="#777870" d="m41 74 7 0-1 17-5 0Z"/>
    <path d="m44 90-23 9m23-9 23 8m-23-8 1 14m-1-14-12-1m12 1 13-3" strokeWidth="2.6"/>
    <g fill="#454643"><path d="M17 98q4-2 6 1v5h-6Zm47-1q4-1 6 2v4h-6Zm-23 6h7v5h-7ZM28 87h6v5h-6Zm27-2h6v5h-6Z"/></g>
  </ChairCanvas>;
}
export function CaneChair(props: ChairProps) {
  return <ChairCanvas aria-label="復古藤編木椅" role="img" {...props}>
    <path fill="#A17C54" d="m23 61-8 41 4 1 11-38m28-3 9 39 4-1-6-40m-37 2 6 30 4-1-4-28m20-2-6 32 4 1 9-33"/>
    <path fill="#AF8B61" d="m18 16 39-5q5-1 6 5l3 37-46 6-6-36q-1-6 4-7Z"/>
    <path fill="#D8C49D" d="m22 22 34-5 3 31-33 5Z"/>
    <path d="m28 22 4 28m3-29 4 29m3-31 4 29m3-30 4 29M24 29l32-5M25 36l32-5M26 43l31-5M27 49l31-5" stroke="#9D815B" strokeWidth=".75"/>
    <path fill="#B58E5E" d="m19 58 43-6 12 11-44 9-15-8Z"/>
    <path fill="#D8C49D" d="m25 59 35-5 8 8-36 6Z"/>
    <path d="m32 58 8 8m0-10 8 8m0-10 8 8m-27-1 35-5m-30 9 32-5" stroke="#9D815B" strokeWidth=".7"/>
    <path d="m24 84 40-3"/>
  </ChairCanvas>;
}
export function FoldingChair(props: ChairProps) {
  return <ChairCanvas aria-label="墨綠金屬摺疊椅" role="img" {...props}>
    <path d="M19 100 29 21q1-7 7-8l27 4q5 1 5 8l-1 37-17 38M31 59l37 42M64 60l-40 41" stroke="#405B4E" strokeWidth="3"/>
    <path fill="#4F6B59" d="m28 22 37 4-2 22-38-4Z"/>
    <path d="m31 27 30 3m-32 9 31 3" stroke="#84917B" strokeWidth=".8"/>
    <path fill="#506B59" d="m24 55 39 4 10 9-40-2-15-7Z"/>
    <path d="m33 66 40 2-1 4-39-2-15-8v-3m1 42 6 0m24-1 6 0m11 1 6 1"/>
    <circle cx="43" cy="79" r="1.6" fill="#C5BAA3"/>
    <path d="m24 57 36 4" stroke="#84917B" strokeWidth=".8"/>
  </ChairCanvas>;
}

export function FiveChairsIllustration({ className = '' }: { className?: string }) {
  // Preserve the individual SVG chairs above for reuse and comparison.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/illustrations/five-chairs-pen.webp" width="1050" height="350" alt="五張不同的椅子，代表雜事房的五個位置" className={`block h-auto w-[350px] max-w-full ${className}`} />;
}
