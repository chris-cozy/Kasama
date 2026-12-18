import {useId,useLayoutEffect,useRef} from 'react'
import type {Soul} from '../shared/client'
import {resolveExpression} from './expression'
import type {Reaction,Swing} from './gestures'
import {BackHair,FrontHair,HairPaint} from './StarlightHair'
import {attachStarlight} from './starlightRig'

type Props={s:Soul;reaction?:Reaction;icon?:boolean;paused?:boolean;speaking?:boolean;swing?:Swing;tap?:number}
const sides=[false,true]
const mirror=(right:boolean)=>right?'translate(320 0) scale(-1 1)':undefined

function Paint({id}:{id:string}){
  return <defs>
    <HairPaint id={id}/>
    <radialGradient id={id+'skin'} cx=".51" cy=".62" r=".55">
      <stop stopColor="#ffe0d4"/><stop offset=".55" stopColor="#fdddcf"/><stop offset=".85" stopColor="#ffd7cb"/><stop offset="1" stopColor="#f6b9ad"/>
    </radialGradient>
    <linearGradient id={id+'neck'} x1="0" y1=".1" x2=".02" y2=".78">
      <stop stopColor="#e39d94"/><stop offset=".29" stopColor="#f7c7ba"/><stop offset=".47" stopColor="#ffdfd2"/><stop offset="1" stopColor="#ffdbcc"/>
    </linearGradient>
    <linearGradient id={id+'brow-shadow'} x2="0" y2="1">
      <stop stopColor="#cc7979" stopOpacity=".52"/><stop offset="1" stopColor="#fbaca2" stopOpacity="0"/>
    </linearGradient>
    <linearGradient id={id+'white'} gradientUnits="userSpaceOnUse" x2="0" y1="130" y2="150">
      <stop stopColor="#ce999a"/><stop offset=".47" stopColor="#f8e6e1"/><stop offset="1" stopColor="#fffaf6"/>
    </linearGradient>
    <radialGradient id={id+'iris'} cx=".5" cy=".88" r=".77">
      <stop stopColor="#f4b5a5"/><stop offset=".32" stopColor="#ab736d"/><stop offset=".63" stopColor="#58343b"/>
      <stop offset="1" stopColor="#261b25"/>
    </radialGradient>
    <linearGradient id={id+'pupil'} x2="0" y2="1">
      <stop stopColor="#241a22"/><stop offset=".72" stopColor="#2f1e24"/><stop offset="1" stopColor="#4e2e35"/>
    </linearGradient>
    <radialGradient id={id+'cornea'}>
      <stop stopColor="#afa1b7" stopOpacity=".41"/><stop offset="1" stopColor="#987e94" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id={id+'light'}>
      <stop stopColor="#fffefb"/><stop offset=".46" stopColor="#fffaf5" stopOpacity=".96"/>
      <stop offset="1" stopColor="#ffecdc" stopOpacity="0"/>
    </radialGradient>
    <linearGradient id={id+'ink'} x2="1" y2=".12">
      <stop stopColor="#3c2127"/><stop offset=".75" stopColor="#382125"/><stop offset="1" stopColor="#643935"/>
    </linearGradient>
    <linearGradient id={id+'rim'} x2="1" y2="0">
      <stop stopColor="#6b3734"/><stop offset=".36" stopColor="#cc7569"/>
      <stop offset=".74" stopColor="#ca786a" stopOpacity=".35"/><stop offset="1" stopColor="#ffbea9" stopOpacity="0"/>
    </linearGradient>
    <radialGradient id={id+'rose'}>
      <stop stopColor="#f67273" stopOpacity=".73"/><stop offset=".55" stopColor="#ff9386" stopOpacity=".46"/><stop offset="1" stopColor="#ff9e94" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id={id+'lip'} cx=".5" cy=".48" r=".54" fx=".5" fy=".35">
      <stop stopColor="#df645e" stopOpacity=".61"/><stop offset=".48" stopColor="#ff9486" stopOpacity=".57"/>
      <stop offset=".77" stopColor="#fd9080" stopOpacity=".33"/><stop offset="1" stopColor="#f98776" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id={id+'lip-shadow'}>
      <stop stopColor="#ba5b53" stopOpacity=".52"/><stop offset="1" stopColor="#d16c61" stopOpacity="0"/>
    </radialGradient>
    <linearGradient id={id+'mouth'} x2="0" y2="1">
      <stop stopColor="#6b333f"/><stop offset=".57" stopColor="#a84853"/><stop offset="1" stopColor="#ea7a79"/>
    </linearGradient>
  </defs>
}

function Eye({id,right}:{id:string;right:boolean}){
  const mask=id+(right?'R':'L')
  const fill=(name:string)=>'url(#'+id+name+')'
  return <g className="sl-eye" transform={mirror(right)}>
    <path className="sl-crease" id={mask+'crease'} fill="#954e47"/>
    <clipPath id={mask}><path className="sl-aperture"/></clipPath>
    <g clipPath={'url(#'+mask+')'}>
      <path d="M104 109H156V163H104Z" fill={fill('white')}/>
      <g className="sl-iris">
        <ellipse rx="9.02" ry="9.38" fill={fill('iris')} stroke="#41232a" strokeWidth=".82"/>
        <ellipse cy="-.98" rx="3.45" ry="4.73" fill={fill('pupil')}/>
        <path fill="#ffcfbf" opacity=".32" d="M-5.6 7.1Q-2 3.1 3 4.65Q5 5.4 5.2 6.8Q0 10-5.6 7.1Z"/>
        <path fill="none" stroke="#f6b6a4" opacity=".42" strokeWidth=".43" d="M-7 5L-6.2 4M-6 6L-5.4 5M6.7 4.9L5.8 4.2M4.8 6.8L4 5.6"/>
        <ellipse cy="-3.7" rx="8.6" ry="5.6" fill={fill('cornea')}/>
        <path fill="#beb0c6" opacity=".095" d="M-8.8-1Q-8-6-2-6Q-2-3-4 .3Q-7 1-8.8-1M2-5.5Q6-9 8.1-2.5Q4-1 2-5.5"/>
        <path fill="#fff5ec" opacity=".92" d="M-9.58 3Q-8 2.6-6.5 2.6L-7.5 4.9L-9.5 5.5Z"/>
        <g transform={right?'translate(.8 -3.4)':'translate(.3 -3.4)'}>
          <circle r="1.96" fill={fill('light')} opacity=".48"/>
          <circle r="1.24" fill="#fffdf7"/>
          <circle cy="2.5" r=".43" fill="#ffecdf"/>
        </g>
        <path className="sl-glint" transform="translate(5.8 3.2)" fill="#fff5e3" d="M0-2L.6-.4L2 0L.5.5L0 2L-.5.5L-2 0L-.5-.5Z"/>
      </g>
      <path className="sl-eye-shadow" stroke="#713441" strokeWidth="6.2" opacity=".17" fill="none"/>
    </g>
    <path className="sl-rim" stroke={fill('rim')} strokeWidth=".88" fill="none"/>
    <path className="sl-lower" fill="#643738"/>
    <g id={mask+'lash'} fill={fill('ink')}>
      <path className="sl-lash"/>
      <path className="sl-upper"/>
    </g>
    <path transform="translate(0 6)" className="sl-tear" fill="#fff" d="M113 139Q119 145 134 143Q127 146 118 144Q115 151 116 157Q112 161 113 153Q116 145 113 139"/>
  </g>
}

function Face({id}:{id:string}){
  const fill=(name:string)=>'url(#'+id+name+')'
  return <>
    <path fill={fill('skin')} stroke="#814943" strokeWidth=".94"
      d="M103 87C103 129 108 161 118 178C127 194 144 200 156 207Q160 209 164 207C180 199 196 191 203 177C213 159 217 126 217 85L175 45L130 57Z"/>
    <path fill={fill('brow-shadow')} d="M109 115H211L210 144Q161 154 110 150Z"/>
    <g className="sl-features">
      <g transform="translate(0 6)">
      <ellipse className="sl-flush" cx="160" cy="154" rx="49" ry="14" fill={fill('rose')}/>
      {sides.map(right=><g key={+right} transform={mirror(right)}>
        <ellipse cx="125" cy="154" rx="22" ry="18" fill={fill('rose')} opacity=".29"/>
        <g className="sl-cheek">
          <ellipse cx="124" cy="153" rx="19" ry="11" fill={fill('rose')}/>
          <path fill="none" stroke="#d36763" opacity=".46" strokeWidth=".75" d="M117 152L115 155M121 151L118 156M125 152L122 157M129 152L126 157M133 152L131 156"/>
        </g>
        <path fill="#fff4e8" d="M116 150L117 148L118 150L117 151Z"/>
      </g>)}
      </g>
      <ellipse cx="123.8" cy="158.9" rx=".91" ry=".91" fill="#6a3932"/>
      <circle cx="188.6" cy="173" r=".84" fill="#6a3932"/>
      {sides.map(right=><Eye key={+right} id={id} right={right}/>)}
      <path fill="#f6a398" opacity=".34" d="M159 158Q152 164 158 165L160 164Z"/>
      <path fill="#c06551" d="M159 165.8L160 168.4L158.6 167Z"/>
      <path fill="#fff6eb" d="M160 157Q165 162 161 163Q159 164 160 157"/>
      <g transform="translate(160.55 182.16)">
        <ellipse cy=".4" rx="8.6" ry="6.3" fill={fill('rose')} opacity=".44"/>
        <ellipse className="sl-lip-shadow" rx="3.49" ry="1.18" fill={fill('lip-shadow')}/>
        <path className="sl-lip" fill={fill('lip')}/>
        <path className="sl-mouth" fill={fill('mouth')} stroke="#90403a" strokeWidth=".36"/>
        <path className="sl-corners" stroke="#733027" strokeWidth="1.03"/>
        <path className="sl-lip-light" fill="#fff5e7" d="M-3 .3Q-2-.45-.4 .2Q-2 .7-3 .3M.2 0Q1.1-.75 1.95-.1Q.9 .3.2 0M2.55-.6L3.05-.7L2.8-.2Z"/>
      </g>
    </g>
    <FrontHair id={id}/>
    <g className="sl-overlap" opacity=".82">
      <use href={'#'+id+'Lcrease'} opacity=".64"/>
      <use href={'#'+id+'Rcrease'} opacity=".64" transform={mirror(true)}/>
      <use href={'#'+id+'Llash'}/>
      <use href={'#'+id+'Rlash'} transform={mirror(true)}/>
    </g>
    {sides.map(right=><path key={+right} className="sl-brow" transform={mirror(right)} fill="#352129" opacity=".86"/>)}
  </>
}

function Shoulders({id}:{id:string}){
  const fill=(name:string)=>'url(#'+id+name+')'
  return <>
    <defs>
      <radialGradient id={id+'arm'} cx=".54" cy=".53" r=".68">
        <stop stopColor="#ffdfd2"/><stop offset=".56" stopColor="#fdd9ce"/>
        <stop offset=".88" stopColor="#fbc4b7"/><stop offset="1" stopColor="#e8a49c"/>
      </radialGradient>
      <linearGradient id={id+'chin'} x2="0" y2="1">
        <stop offset=".4" stopColor="#ad5452" stopOpacity=".58"/><stop offset="1" stopColor="#d3827a" stopOpacity=".3"/>
      </linearGradient>
      <linearGradient id={id+'shade'} x2=".91" y2=".25">
        <stop stopColor="#da867c" stopOpacity=".1"/><stop offset="1" stopColor="#d4837b" stopOpacity=".62"/>
      </linearGradient>
      <radialGradient id={id+'fold'} cx=".5" cy=".36" r=".64">
        <stop stopColor="#514850"/><stop offset=".8" stopColor="#413941"/><stop offset="1" stopColor="#392f37"/>
      </radialGradient>
    </defs>
    <path fill={fill('neck')} stroke="#955b55" strokeWidth=".95"
      d="M137 182L181 183L182 211Q191 218 224 219L232 291L202 336H109L86 229Q127 218 137 210Z"/>
    <path fill={fill('chin')}
      d="M136 189L182 187L182 211C178 215 166 232 159 232Q150 230 137 216Z"/>
    <path fill="#e79b93" opacity=".38" d="M136 200Q140 207 137 220L136 212ZM182 205L182 221L178 202Z"/>
    <path fill="#ffe4d9" opacity=".72" d="M147 227Q156 234 160 232L176 222L166 236L160 242Z"/>
    <path fill="#ca7a74" opacity=".48" d="M114 229C132 235 143 232 156 242L149 234L146 230L147 235ZM167 242L175 226L173 235Q179 232 195 231Q175 235 167 242"/>
    <path fill="#fff0e6" opacity=".84" d="M125 235Q141 236 146 239L139 239ZM175 239Q185 235 195 236L181 239Z"/>
    <path fill={fill('shade')} opacity=".18" d="M160 302Q159 285 150 274Q161 285 161 290Q163 283 173 274Q162 290 162 301"/>
    <path fill="#bf746e" opacity=".49" d="M160 301L160 288Q161 296 163 288L161 301Z"/>
    <path fill={fill('fold')} stroke="#281e26" strokeWidth="1.15"
      d="M92 370L102 277C115 283 144 296 160 299Q184 294 220 276L226 370Z"/>
    <path fill="none" stroke="#332932" strokeWidth="1.7" d="M104 278Q139 295 160 299Q182 295 217 278"/>
    <path fill="none" stroke="#78646a" strokeWidth=".68" d="M109 282Q142 297 160 300Q182 297 213 281"/>
    <path fill="#302730" opacity=".32" d="M105 318Q119 334 159 329Q189 333 212 314L208 335Q184 353 141 343L163 342Q132 338 110 336Z"/>
    <path fill="#2d242e" opacity=".15" d="M113 332Q124 334 167 351Q186 346 204 346L192 368H113Z"/>
    <g transform="translate(160 305) rotate(-2)">
      <path fill="#2c222b" d="M-12-3L0 1L12-3L11 6L8 5L12 10L7 13L0 3L-7 12L-11 9L-8 5L-11 6Z"/>
      <path fill="#f8f3ef" stroke="#51414c" strokeWidth=".7"
        d="M-2-1Q-8-5-12-4L-11 5L-4 3L-11 9L-6 11L0 2L6 11L11 9L4 3L11 5L12-4Q7-5 2-1Z"/>
      <path fill="#c1b3bd" d="M-9-2Q-6-3-2 0L-9 1L-5 0ZM9-2L5 0L9 1L2 0ZM-5 5L-2 1L-1 2ZM2 1L6 5L1 2Z"/>
      <rect x="-2" y="-2" width="4.2" height="4.2" rx=".75" fill="#fff9f6" stroke="#81727a" strokeWidth=".6"/>
    </g>
    {sides.map(right=><g key={+right} transform={mirror(right)}>
      <path fill={fill('arm')} stroke="#91574f" strokeWidth=".93"
        d="M87 219C73 219 60 227 58 251C55 278 69 313 83 374L128 374Q109 305 103 272Q103 238 105 220Q98 217 87 219Z"/>
      <path fill="#fff1e6" opacity=".56" d="M60 273Q54 227 84 220Q57 231 60 273M68 235Q69 230 75 229Q74 232 68 235"/>
      <path fill={fill('shade')} d="M94 255Q94 272 103 287L113 330Q112 301 107 279L102 233Q99 231 94 255"/>
      <path fill="#a45956" opacity=".72" d="M95 259Q100 273 104 282L110 314L104 295Q98 275 95 259"/>
      <path fill="#372a32" stroke="#35242d" strokeWidth=".75" d="M83 219Q98 218 105 251L111 281L107 282L102 249Q98 226 83 219Z"/>
      <path fill="none" stroke="#856771" strokeWidth=".85" d="M88 220Q100 223 104 251"/>
    </g>)}
  </>
}

function FoldedArms(){
  return <g className="sl-arms" fill="#ffddca" stroke="#af6969" strokeWidth="1.1">
    <path d="M284 340Q279 369 266 384H206Q182 337 126 310Q105 304 83 310Q75 310 84 304Q112 285 141 293L240 320Q271 328 284 344"/>
    <path fill="#bf787b" opacity=".5" stroke="none" d="M142 299L189 312L225 333Q181 324 152 331Z"/>
    <path d="M35 337Q37 365 51 387H98Q138 334 181 315Q192 310 211 312L231 317Q238 316 231 311L218 305L240 310Q246 309 241 304L222 297L245 302Q251 300 244 295L220 287L243 293Q251 293 245 287Q221 274 201 278Q192 279 180 286L165 293Q114 306 78 325Q57 329 35 343"/>
    <path fill="#fff9ec" stroke="none" d="M77 330Q124 309 163 297L167 297Q119 317 77 330"/>
    <path fill="none" stroke="#d5948a" d="M78 325L68 329M218 305L205 302M222 297L207 294M220 287L207 286"/>
  </g>
}

function Pastime({reading}:{reading:boolean}){
  return <g className={reading?'sl-book':'sl-cube'} stroke="#4a3042" strokeWidth="1.6">
    {reading?<g>
      <path fill="#fce5c7" d="M70 277Q117 264 160 288Q201 264 250 277L246 348H74Z"/>
      <path fill="#426070" d="M66 278L160 293L254 278L245 363H75Z"/>
      <path fill="none" stroke="#deb478" strokeWidth="1" d="M74 284L150 298L153 357H82ZM168 298L246 284L238 357H165Z"/>
      <path stroke="#a0b1ac" d="M160 294V357"/>
      <path fill="#efc085" stroke="none" d="M111 300Q98 321 124 319Q99 333 111 300M123 298L125 303L130 305L125 306L123 311L121 306L116 305L121 303Z"/>
    </g>:<g>
      <path fill="#8b749d" d="M116 282L160 267L204 282V335L160 351L116 335Z"/>
      <path fill="#ffcf94" d="M116 282L160 267L204 282L160 298Z"/>
      <path fill="#759994" d="M204 282L160 298V351L204 335Z"/>
      <path fill="none" d="M138 275L182 290V344M182 275L138 290V344M116 308L160 325L204 308"/>
    </g>}
    {sides.map(right=><g key={+right} transform={mirror(right)}>
      <path transform={reading?undefined:'translate(47 0)'} fill="#ffe0d0" stroke="#ac6665" strokeWidth="1.1" d="M50 358Q48 331 57 318L80 306Q88 304 85 311L72 319L87 314Q96 313 91 320L74 327L89 323Q97 323 91 330L78 335L86 334Q96 334 88 340L77 346L71 359"/>
    </g>)}
  </g>
}

export function StarlightArt({s,reaction='idle',icon=false,paused=false,speaking=false,swing,tap=0}:Props){
  const id='eve'+useId().replace(/[^a-zA-Z0-9]/g,'')
  const root=useRef<SVGSVGElement>(null)
  const rig=useRef<ReturnType<typeof attachStarlight>|null>(null)
  const {pose,intensity,known}=resolveExpression(s.agent?.global_expression??'',s.agent?.emotional_status?.emotions)
  useLayoutEffect(()=>{
    const controller=attachStarlight(root.current!)
    rig.current=controller
    return ()=>controller.dispose()
  },[])
  useLayoutEffect(()=>{
    rig.current?.set({pose,intensity,known,reaction,tap,swing,speaking,
      still:icon||paused,activity:icon?'Listening':s.activity,work:icon?null:s.work})
  },[pose,intensity,known,reaction,tap,swing,speaking,icon,paused,s.activity,s.work])

  return <svg ref={root} className="sl-art" data-paused={paused||icon} aria-hidden="true"
    viewBox={icon?'46 5 212 212':'0 0 320 352'} preserveAspectRatio="xMidYMax meet" strokeLinejoin="round" strokeLinecap="round">
    <Paint id={id}/>
    <BackHair id={id}/>
    <g className="sl-body"><Shoulders id={id}/></g>
    <g className="sl-head"><Face id={id}/></g>
    {!icon&&<>
      <g transform="translate(51 -12) scale(.68 1.04)"><FoldedArms/></g>
      <g transform="translate(32 0) scale(.8 1)">
        <Pastime reading/>
        <Pastime reading={false}/>
      </g>
      <path className="sl-heart" fill="#f48595" stroke="#fff3ee" strokeWidth="1.4" d="M0 10C-26-8-4-17 0-5C12-22 24-7 0 10Z"/>
      <path className="sl-huff" fill="none" stroke="#f68792" strokeWidth="3.5" d="M-13-5Q-4-3-6-14M5-14Q3-4 14-4M-14 5Q-4 3-6 14M5 14Q3 3 14 5"/>
      <path className="sl-sleep" fill="none" stroke="#d4bafb" strokeWidth="3" d="M225 51H237L225 63H237M244 22H262L244 40H262"/>
    </>}
  </svg>
}
