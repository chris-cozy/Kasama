import  {memo} from 'react'

export const bed='/art/rest.webp'

// Move the sleeper at the shoulder joint. The hand, pillow and front fold stay planted.
const cuts={
  shoulder:'M867 390 Q934 337 979 307 C1038 256 1168 301 1284 373 Q1172 463 1028 685 L978 708 887 619Z',
  quilt:'M1024 674 C1080 516 1225 346 1390 342 Q1502 331 1590 358 V697 L1276 708 1073 739Z',
  face:'M304 376 Q441 143 624 169 Q778 201 913 325 L957 386 918 499 858 600 763 613 654 590 592 610 520 576 356 578Z',
  ear:'M343 804 Q359 764 434 764 L405 832 381 844Z',
  paw:'M-2 845 Q34 896 86 878 L221 868 Q267 867 269 905 L228 924 41 930 -2 919Z'
}

function Patch({name}:{name:keyof typeof cuts}) {
  return <use data-bed={name} href="#bed-paint" clipPath={'url(#bed-'+name+')'}/>
}

export const Bedside=memo(function Bedside(){
  return <svg className="bedside" viewBox="0 0 1586 992" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <image id="bed-paint" href={bed} width="1586" height="992"/>
      {Object.entries(cuts).map(([key,d])=><clipPath id={'bed-'+key} key={key}><path d={d}/></clipPath>)}
      <radialGradient id="bed-glow"><stop stopColor="#fff081" stopOpacity=".53"/><stop offset="1" stopColor="#ff9b32" stopOpacity="0"/></radialGradient>
      <linearGradient id="bed-falloff" x1="0" y1="0" x2="0" y2="1">
        <stop offset=".45" stopColor="white"/><stop offset=".75" stopColor="black"/>
      </linearGradient>
      <mask id="bed-seam"><rect width="1586" height="992" fill="url(#bed-falloff)"/></mask>
    </defs>
    <use href="#bed-paint"/>
    <circle className="bed-light" cx="202" cy="389" r="158" fill="url(#bed-glow)"/>
    <Patch name="face"/>
    <g mask="url(#bed-seam)">
      <Patch name="shoulder"/>
      <Patch name="quilt"/>
    </g>
    <Patch name="ear"/>
    <Patch name="paw"/>
  </svg>
})

export function bedtime(el:HTMLElement) {
  const get=(part:keyof typeof cuts)=>el.querySelector<SVGUseElement>('[data-bed="'+part+'"]')!
  const head=get('face'),shoulder=get('shoulder'),quilt=get('quilt'),ear=get('ear'),paw=get('paw')
  return (t:number)=>{
    const air=(1-Math.cos(t*1.32+.24*Math.sin(t*1.32)))/2
    shoulder.setAttribute('transform','rotate('+(-1.45*air)+' 898 612) translate(0 '+(-4*air)+')')
    quilt.setAttribute('transform','rotate('+(1.25*air)+' 1510 695) translate(0 '+(-3*air)+')')
    head.setAttribute('transform','rotate('+(-.33*air)+' 633 586)')
    const twitch=Math.max(0,Math.sin(t*.71))**60
    ear.setAttribute('transform','rotate('+(twitch*6*Math.sin(17*t))+' 382 815)')
    paw.setAttribute('transform','rotate('+(-2.2*Math.max(0,Math.sin(.94*t))**4)+' 40 902)')
  }
}
