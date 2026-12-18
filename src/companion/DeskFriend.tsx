import {useLayoutEffect,useId,useRef} from 'react'
import {DeskProps} from '../shared/DeskProps'
import {resolveExpression} from './expression'
import type {Soul,Trait} from '../shared/client'
import {attachMotion} from './moonriseMotion'

const portrait='/art/moonrise.png'
const gestures='/art/gestures.webp'

// Source coordinates, 1122 x 1402. Leave the PNG untouched. Trace inside the
// ink at the white matte, with separate, fine flyaways at the temples.
const hair='M169 916 C191 841 210 729 217 618 Q234 379 257 272 C312 108 433 17 528 17 Q555 17 579 26 C662 -4 812 75 872 242 C902 332 923 469 925 564 Q930 677 936 788 Q939 848 964 906Z'
const shoulders='M40 1402 Q39 1360 44 1318 Q51 1272 43 1210 C28 1074 70 987 145 976 Q165 943 178 875 L201 800 Q206 772 210 744 H928 Q938 820 953 870 Q960 917 983 970 Q1098 993 1073 1255 Q1079 1315 1078 1402Z'
const flyaways='M328 214C232 325 184 459 210 559 C202 599 167 691 161 782 C132 874 124 929 133 974 M265 308 C212 512 226 530 197 649 C165 782 142 838 156 940 M235 591 C190 743 167 848 158 919 M879 438 C938 578 980 693 948 855 M893 535 C932 678 1003 856 981 990 M889 588 C949 722 1008 832 953 908'
// Coordinates follow the left eye of the portrait. Reflect the lids, but keep
// the highlights lit from the same direction and the gaze in screen space.
function Eyes({id}:{id:string}){
  return <>
    <defs>
      <linearGradient id={id+'lid'} gradientUnits="userSpaceOnUse" x1="373" y1="515" x2="513" y2="515">
        <stop stopColor="#a85d56"/><stop offset=".06" stopColor="#e59e92"/>
        <stop offset=".16" stopColor="#f8c4b6"/><stop offset=".4" stopColor="#fbc7b8"/>
        <stop offset="1" stopColor="#fddbcc"/>
      </linearGradient>
      <linearGradient id={id+'fringeLight'} gradientUnits="userSpaceOnUse" x1="0" y1="414" x2="0" y2="465">
        <stop stopColor="#dda28f" stopOpacity="0"/>
        <stop offset=".31" stopColor="#d39382"/><stop offset=".61" stopColor="#dc9884"/>
        <stop offset="1" stopColor="#edb5a4" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id={id+'fold'} gradientUnits="userSpaceOnUse" x1="0" y1="478" x2="0" y2="561">
        <stop stopColor="#782c2d" stopOpacity=".49"/><stop offset=".51" stopColor="#a74c43" stopOpacity=".12"/>
        <stop offset="1" stopColor="#ffceb9" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id={id+'lashFade'}>
        <stop stopColor="#793634"/><stop offset=".6" stopColor="#80443d"/>
        <stop offset="1" stopColor="#cc7e67" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id={id+'ink'} x2="1" y2=".26">
        <stop stopColor="#2a1c22"/><stop offset=".54" stopColor="#301d22"/><stop offset=".81" stopColor="#472928"/>
        <stop offset="1" stopColor="#713933"/>
      </linearGradient>
      <linearGradient id={id+'iris'} x2="0" y2="1">
        <stop stopColor="#231821"/><stop offset=".5" stopColor="#422c30"/>
        <stop offset=".83" stopColor="#8f6058"/><stop offset="1" stopColor="#eaa994"/>
      </linearGradient>
      <radialGradient id={id+'gleam'}>
        <stop stopColor="#ffcab1"/><stop offset=".71" stopColor="#e79c86" stopOpacity=".8"/><stop offset="1" stopColor="#eaac97" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'sclera'} x2=".12" y2="1">
        <stop stopColor="#a37676"/><stop offset=".56" stopColor="#ebd2ce"/><stop offset="1" stopColor="#fff4ed"/>
      </linearGradient>
    </defs>
    {[0,1].map(i=>{
      const mirror=i?'translate(1144 0) scale(-1 1)':undefined
      const aperture=id+'opening'+i
      const shade=id+'hairline'+i
      return <g key={i} transform={mirror}>
        <g data-brow="" opacity="0">
          {/* The original brow crosses the fringe. Cover only the slivers of
              visible skin, preserving the outlines and texture of every lock. */}
          <path fill={'url(#'+id+'fringeLight)'} d={i
            ? 'M426 418L428 418L419 461L413 461Z M455 416H460Q459 442 456 465H440Z M505 417H511L509 465L496 465Z'
            : 'M390 419L390 418V463H384Z M416 415H424Q424 445 428 465H410Z M459 416H461L465 465H459Z M482 415H490L496 465H482Z'}/>
          <path data-arch="" fill="#21161b" opacity=".71"/>
        </g>

        <defs>
          <path id={shade} d="M374 502Q394 482 435 480C478 476 505 507 514 536L510 546Q495 560 462 563Q400 572 376 529Z"/>
          <mask id={shade+'blend'} maskUnits="userSpaceOnUse" x="350" y="456" width="189" height="132">
            <g fill="#fff" stroke="#fff" strokeLinejoin="round">
              <use href={'#'+shade} strokeWidth="14" opacity=".16"/>
              <use href={'#'+shade} strokeWidth="9" opacity=".32"/>
              <use href={'#'+shade} strokeWidth="5" opacity=".5"/>
              <use href={'#'+shade}/>
            </g>
          </mask>
        </defs>
        <g mask={'url(#'+shade+'blend)'}>
          <rect x="351" y="457" width="188" height="130" fill={'url(#'+id+'lid)'}/>
          <rect x="351" y="457" width="188" height="130" fill={'url(#'+id+'fold)'}/>
        </g>
        <clipPath id={id+'fringe'+i}>
          <path d={i
            ? 'M377 459H420Q392 501 378 501Z M423 452H442Q433 479 421 495L422 489Q414 495 406 495Z M456 448L461 447Q458 481 450 494L449 490L435 496Z M464 450H495Q484 483 474 491L475 486Q467 493 459 495Z'
            : 'M373 459H387Q384 494 381 503L377 494Z M392 452L408 452Q409 478 414 494L401 488L399 498Z M425 448L430 447Q436 480 441 492L435 486Z M434 458L457 458L462 494Q448 492 443 486Z M465 460L482 460L488 493L475 480L476 494Z'}/>
        </clipPath>
        <g clipPath={'url(#'+id+'fringe'+i+')'}><use href={'#'+id} transform={mirror}/></g>
        <path data-crease="" fill="#853e37" opacity=".52"/>
        <clipPath id={aperture}><path data-aperture=""/></clipPath>
        <g clipPath={'url(#'+aperture+')'}>
          <path fill={'url(#'+id+'sclera)'} d="M377 466H520V565H377Z"/>
          <g data-pupil="">
            <ellipse rx="37.5" ry="41" fill={'url(#'+id+'iris)'} stroke="#311f25" strokeWidth="3"/>
            <ellipse cy="35" rx="24" ry="19" fill={'url(#'+id+'gleam)'}/>
            <path d="M-21 4Q-19 14-13 18M20 4Q19 12 14 17" fill="none" stroke="#49272b" strokeWidth="1.8" opacity=".65"/>
            <path d="M-31-6Q-23-22-6-17Q-14-2-31-6M6-16Q23-21 32-7Q17-5 6-16" fill="#b7adce" opacity=".1"/>
            <ellipse cy="-3" rx="10.5" ry="15" fill="#2a1b20"/>
            <ellipse cx="-29" cy="17" rx="7.5" ry="2.6" fill="#fff4ec" transform="rotate(-21 -29 17)"/>
            <path d="M16 17l4-6" stroke="#ffd3b2" strokeWidth="2" opacity=".65"/>
          </g>
          <path data-shadow="" fill="none" stroke="#40232e" strokeWidth="35" opacity=".19"/>
          <g data-highlight="" fill="#fffdfb" opacity=".92">
            <circle r="5.35"/><circle cy="8.5" r="1.7" opacity=".6"/>
            <path data-glint="" d="M-18 2q1 6 6 7q-5 1-6 7q-1-6-6-7q5-1 6-7" opacity="0"/>
          </g>
        </g>
        <g data-rim="">
          <path data-waterline="" stroke={'url(#'+id+'lashFade)'} strokeWidth="2.5" fill="none"/>
          <path data-fine="" fill="#713230" opacity=".67"/>
        </g>
        <path data-lash="" fill={'url(#'+id+'ink)'}/>
        <path data-wing="" fill="#311d23"/>
        <g data-tear="" opacity="0">
          <path d="M398 540Q433 558 479 550Q445 563 417 554C410 571 420 581 412 599Q406 605 404 597Q411 573 405 548Z" fill="#fffbfa" opacity=".55"/>
          <path d="M406 545Q417 551 444 554M408 587l-1 8" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none"/>
        </g>
      </g>
    })}
  </>
}

function Expression({id}:{id:string}){
  return <>
    <defs>
      <radialGradient id={id+'rose'}>
        <stop stopColor="#ff716b" stopOpacity=".53"/><stop offset="1" stopColor="#f68b83" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'lipBase'}>
        <stop offset=".68" stopColor="#fddece"/><stop offset="1" stopColor="#fddece" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'lip'} cx=".5" cy=".5" r=".49">
        <stop stopColor="#db6e65"/><stop offset=".54" stopColor="#ed8c7f" stopOpacity=".84"/>
        <stop offset=".78" stopColor="#f5aa9a" stopOpacity=".41"/><stop offset="1" stopColor="#f2998a" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+'mouthPaint'} x2="0" y2="1">
        <stop stopColor="#572026"/><stop offset="1" stopColor="#c95b5a"/>
      </linearGradient>
    </defs>
    <g data-blush="" fill={'url(#'+id+'rose)'} opacity="0">
      <ellipse cx="451" cy="603" rx="85" ry="46"/>
      <ellipse cx="696" cy="603" rx="85" ry="46"/>
    </g>
    <g data-smile="" opacity="0">
      <ellipse cx="575" cy="715" rx="84" ry="50" fill={'url(#'+id+'lipBase)'}/>
      <path data-lip="" opacity=".91" fill={'url(#'+id+'lip)'}/>
      <path data-mouth="" strokeLinecap="round" fill={'url(#'+id+'mouthPaint)'} stroke="#78342f" strokeWidth="3.3" strokeLinejoin="round"/>
      <path data-tongue="" fill="#f59c93" opacity=".77"/>
      <path data-gloss="" fill="#fff8ea" opacity=".64" d="M-12 0q5-3 9 0q-3 3-9 0m13 0q8-3 15-1q-6 5-15 1"/>
    </g>
  </>
}

// Ink silhouettes stay legible over both the hair and a bright desktop.
function Accents(){
  const star='M0-86 Q7-8 61 0 Q7 8 0 86 Q-7 8-61 0 Q-7-8 0-86Z'
  return <g stroke="#422535" strokeWidth="12" strokeLinejoin="round" paintOrder="stroke" opacity="0" data-accent="">
    <g data-effect="sparkle" fill="#ffde8b">
      <path d={star}/><path d={star} fill="#fffcda" transform="translate(75 57) scale(.48)"/>
      <path d={star} transform="translate(-714 135) scale(.69)"/>
    </g>
    <path data-effect="anger" fill="#ff817c" d="M-65-23Q-18-15-24-67L-6-70Q2 3-67-4ZM9-66L27-64Q20-22 66-24L68-7Q1-1 9-66ZM69 9L68 27Q22 20 25 66L7 69Q0 0 69 9ZM-8 68L-27 67Q-19 21-66 24L-68 7Q1 0-8 68Z"/>
    <path data-effect="question" fill="#dbc8ff" d="M-46-36C-43-96 50-98 50-40C50 3 8-12 10 24H-15C-19-16 20-15 20-40C20-67-18-66-19-34ZM-18 56a16 16 0 1 0 32 0a16 16 0 1 0-32 0"/>
    <path data-effect="surprise" fill="#ffda85" d="M-22-82Q0-94 22-82L10 22H-10ZM-17 56a17 17 0 1 0 34 0a17 17 0 1 0-34 0"/>
    <path data-effect="heart" fill="#ff9da6" d="M0 59C-120-9-39-91 0-43C39-91 120-9 0 59"/>
    <path data-effect="sweat" fill="#a6deff" d="M0-58C-98 91 98 91 0-58"/>
  </g>
}

function Portrait({id}:{id:string}){
  return <>
    <defs>
      <image id={id} width="1122" height="1402" href={portrait}/>
      <clipPath id={id+'body'}><path d={shoulders}/></clipPath>
      <clipPath id={id+'hair'}><path d={hair}/></clipPath>
      <linearGradient id={id+'fade'} x2="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 830) scale(78)">
        <stop stopColor="#fff"/><stop offset="1" stopColor="#fff" stopOpacity="0"/>
      </linearGradient>
      <mask id={id+'nape'} maskUnits="userSpaceOnUse" x="0" y="0" width="1122" height="980">
        <rect width="1122" height="980" fill={'url(#'+id+'fade)'}/>
      </mask>
      <linearGradient id={id+'neck'} x2="0" y2="1">
        <stop stopColor="#b97c71"/><stop offset="1" stopColor="#d99787"/>
      </linearGradient>
    </defs>
    <g data-breathe="">
      <path d="M22 1402 Q26 1345 47 1246 Q31 1358 28 1402 M1070 1250 Q1090 1335 1095 1402 L1090 1402Z" fill="#4c373e"/>
      <g data-locks="">
        <path d={flyaways} fill="none" stroke="#4b333b" strokeWidth="3.2" opacity=".8"/>
        <path d="M163 949 Q141 851 213 623 Q148 897 172 922 M898 530 C961 705 992 869 953 933 Q961 791 898 530" fill="#4c373e"/>
      </g>
      <path d={shoulders} fill="none" stroke="#693c3a" strokeWidth="5" opacity=".92"/>
      <g clipPath={'url(#'+id+'body)'}><use href={'#'+id}/></g>
      <path fill={'url(#'+id+'neck)'} d="M475 744H680L676 783Q631 823 568 830Q523 819 481 784Z"/>
      <g data-tips="">
        <path fill="none" stroke="#442e33" strokeWidth="3.1" d="M362 715C395 907 480 1022 341 1185 M406 839Q445 1061 305 1275 M804 746C739 946 713 1082 860 1240"/>
      </g>
      <g data-head="">
        <g mask={'url(#'+id+'nape)'}>
          <path d={hair} fill="none" stroke="#2e2028" strokeWidth="5"/>
          <use href={'#'+id} clipPath={'url(#'+id+'hair)'}/>
        </g>
        <Eyes id={id}/><Expression id={id}/><Accents/>
      </g>
    </g>
  </>
}

// Keep the layers mounted. An interrupted gesture can lower its own prop
// before the next hand comes up, without replacing the portrait.
function Gestures({id}:{id:string}){
  const cutouts={
    wrist:'M154 0H469V345H154Z',
    arm:'M230 334H355V612H230Z',
    book:'M13 833L40 726L108 694Q236 714 309 768Q391 715 525 694L588 733L615 948L589 1239H25Z',
    palm:'M783 146H1189V285L1001 318H907V611H782Z',
    pillow:'M650 740L932 789L1224 738L1235 1128H642Z'
  }
  const crop=(key:keyof typeof cutouts)=><use href={'#'+id+'atlas'} clipPath={'url(#'+id+key+')'}/>
  return <>
    <defs>
      <image id={id+'atlas'} width="1254" height="1254" href={gestures}/>
      {Object.entries(cutouts).map(([key,d])=><clipPath key={key} id={id+key}><path d={d}/></clipPath>)}
      <linearGradient id={id+'paper'} x2="0" y2="1">
        <stop stopColor="#fff3dc"/><stop offset="1" stopColor="#b7998a"/>
      </linearGradient>
    </defs>
    <g data-prop="Wave" display="none">
      <g transform="translate(177 1057) scale(1.38) translate(-303 -340)">
        {crop('arm')}
        <g data-wave="">{crop('wrist')}</g>
      </g>
    </g>
    <g data-prop="Reading" display="none">
      <g transform="translate(564 900) scale(1.54) translate(-314 -706)">
        <path data-leaf="" fill={'url(#'+id+'paper)'} stroke="#ac8274" strokeWidth="1.3"/>
        {crop('book')}
      </g>
    </g>
    <g data-prop="Playing" display="none">
      <g transform="translate(838 1061) scale(1.095) translate(-849 -298)">{crop('palm')}</g>
      <g transform="translate(985 757) scale(1.5) translate(-530 -462)">
        <DeskProps activity="Playing"/>
      </g>
    </g>
    <g data-prop="Resting" display="none">
      <g transform="translate(561 920) scale(1.94) translate(-939 -793)">{crop('pillow')}</g>
    </g>
  </>
}

type Props = {
  activity?: Soul['activity']
  wave?: boolean
  think?: boolean
  attentive?: boolean
  speaking?: boolean
  still?: boolean
  icon?: boolean
  visible?: boolean
  paused?: boolean
  expression?: string
  emotions?: Record<string,Trait>
  connected?: boolean
  playSeconds?: () => number
}

export default function DeskFriend({activity='Listening',wave=false,think=false,attentive=false,speaking=false,still=false,icon=false,visible=true,paused=false,expression='',emotions,connected=true,playSeconds}:Props){
  const id='portrait-'+useId().replace(/[^a-zA-Z0-9]/g,'')
  const root=useRef<SVGSVGElement>(null),motion=useRef<ReturnType<typeof attachMotion>|null>(null)
  const {pose,intensity,known}=resolveExpression(expression,emotions)
  useLayoutEffect(()=>{
    if(!root.current)return
    const rig=attachMotion(root.current,icon)
    motion.current=rig
    return ()=>{rig.dispose();motion.current=null}
  },[icon])
  useLayoutEffect(()=>{
    motion.current?.set({activity,wave,think,attentive,speaking,still,visible,paused,playSeconds,pose,intensity,known,connected})
  },[icon,activity,wave,think,attentive,speaking,still,visible,paused,playSeconds,pose,intensity,known,connected])
  return <svg ref={root} viewBox={icon?'216 188 712 712':'-106 -36 1334 1428'} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <Portrait id={id}/>
    <Gestures id={id}/>
  </svg>
}
