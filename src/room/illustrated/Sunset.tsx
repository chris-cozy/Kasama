import  {memo, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {DeskProps} from '../../shared/DeskProps'
import type {Soul} from '../../shared/client'
import {Bedside,bed} from './Bedside'
import {animateCompanion} from './sunsetMotion'
import './sunset.css'

const companion='/art/companion.webp'
const portraits={Listening:companion,Reading:'/art/read.webp',Playing:'/art/play.webp'}
export const sunset='/art/sunset.webp'

export function SunsetPortrait({className=''}) {
  return <svg className={'sunset-icon '+className} viewBox="555 26 496 496" aria-hidden="true">
    <image href={companion} width="1586" height="992"/>
  </svg>
}

// Cut at natural seams. The cuff and the desk anchor the two arms.
const shapes={
  shoulders:'M588 378 Q567 420 550 444 Q516 463 505 512 C471 549 468 596 480 607 Q438 673 437 710 Q438 728 452 748 C422 773 402 805 406 862 L515 864 558 849 615 885 919 897 1161 872 Q1190 870 1190 822 L1184 782 1171 739 C1183 701 1151 621 1129 594 Q1108 462 1059 450 L1029 443 999 389 903 349 705 346Z',
  head:'M755 52 Q766 51 768 57 C811 22 901 63 949 170 Q971 225 990 308 L1000 396 1027 445 C989 449 951 428 946 371 C938 446 952 524 982 568 Q938 512 924 417 L911 383 Q893 429 843 466 Q832 476 804 460 L792 529 Q770 520 747 518 L755 479 692 452 664 403 651 388 Q663 437 697 505 C676 487 659 447 644 421 Q605 444 568 437 L547 446 585 377 Q571 391 563 359 C547 301 568 227 609 171 Q668 65 755 52Z',
  cuff:'M745 518 Q769 514 802 532 L826 573 807 642 691 599 711 544 Q717 519 745 518Z',
  arms:'M622 891 Q554 879 552 798 Q567 715 659 655 Q655 608 702 594 L756 600 Q809 608 819 693 L792 804 835 777 Q862 759 898 777 Q952 731 994 759 C1036 709 1144 709 1180 771 Q1197 856 1153 885 Q980 916 830 908 L741 915 736 904 701 902 Q681 921 657 910 Q624 908 622 891Z',
  lock:'M921 400 Q914 488 940 541 C1008 651 987 710 959 753 Q977 691 969 662 Q959 724 896 751 L918 713 Q881 738 858 703 C881 731 923 702 930 645 Q898 587 921 400Z',
}
// Separate the prop and the hands as a single grip, rotating at the elbow.
// The edges of each cut follow the hairline, collar, and knit cuffs.
const upright={
  head:'M754 54 Q764 47 771 53 C841 23 926 100 948 171 Q979 255 992 341 Q999 404 1028 442 C1001 443 972 457 953 412 L935 375 Q933 398 909 411 L898 434 Q852 493 837 488 Q777 477 742 447 L693 412 673 372 Q667 445 706 501 Q665 450 655 425 Q626 452 564 462 L564 431 581 386 Q554 378 566 319 Q548 297 580 224 Q654 60 754 54Z',
  lock:'M927 410 C925 520 950 535 981 594 Q997 639 972 712 Q979 680 975 647 Q954 710 916 742 L933 700 Q888 737 862 703 Q924 735 924 608 Q907 550 927 410Z'
}
const reading={
  ...upright,
  shoulders:'M601 373 L570 418 543 462 Q501 474 481 565 Q409 640 446 726 Q381 809 414 866 L457 870 Q480 907 626 892 L669 874 H950 Q969 909 1152 889 L1171 866 1222 866 Q1210 799 1163 742 Q1199 691 1132 592 Q1108 468 1044 465 L991 404 906 358 683 339Z',
  grip:'M615 513 L638 510 664 498 669 489 Q781 492 816 554 Q850 501 966 487 L991 501 1019 509 1010 616 Q1050 640 1038 683 L1031 704 Q1077 762 1035 814 Q994 866 925 789 L933 729 837 761 835 768 792 765 793 756 690 733 Q711 777 641 821 Q554 807 562 734 L588 688 Q582 654 599 631 L625 601Z',
}
const playing={
  ...upright,
  shoulders:'M607 372 L548 449 Q510 503 493 557 L508 562 568 568 614 624 552 655 520 685 488 674 480 663 452 699 Q430 729 446 764 Q389 800 406 866 L576 869 605 888 923 899 1167 883 Q1197 850 1183 771 Q1189 681 1144 612 Q1122 466 1053 443 L1015 439 961 365 769 349Z',
  arm:'M510 693 L515 661 568 588 Q587 576 601 582 Q687 598 709 680 C732 787 680 840 612 858 Q535 850 510 693Z',
  palm:'M431 619 Q430 615 434 614 Q447 600 473 620 L499 624 Q508 620 515 613 L523 605 Q512 596 489 595 Q465 591 452 581 Q446 573 458 568 Q476 559 509 570 Q563 569 584 579 Q607 592 625 599 Q653 613 644 645 Q636 681 604 687 L559 677 Q548 680 527 682 L513 673 490 673 467 650 Q447 640 452 632 L431 619Z',
  arms:'M616 888 L667 835 720 839 Q731 813 805 807 Q851 761 900 777 Q946 744 987 758 Q1032 708 1148 711 Q1222 759 1168 874 Q1124 905 840 909 L739 916 699 903 Q634 931 616 888Z',
}
type Seated = keyof typeof portraits
const poses={Listening:shapes,Reading:reading,Playing:playing}

function Layer({part}:{part:string}) {
  return <use href="#sun-paint" clipPath={'url(#sun-'+part+')'}/>
}

// Local eye coordinates run from the outer to inner corner, mirrored on the right.
function Eye({right=false,activity}:{right?:boolean;activity:Seated}) {
  const id=right?'r':'l'
  const transforms={
    Reading:['translate(718 365) rotate(-10) scale(.99 .81)','translate(903 333) rotate(-10) scale(-.99 .81)'],
    Playing:['translate(707 349) rotate(-11) scale(1.02 .96)','translate(903 307) rotate(-11) scale(-1.08 .96)'],
    Listening:['translate(712 344) rotate(-11)','translate(902 305) rotate(-11) scale(-1.02 1)']
  }
  return <g className="sun-eye" transform={transforms[activity][right?1:0]}>
    <clipPath id={'eye-'+id}><path data-window=""/></clipPath>
    <path fill="url(#sun-skin)" d={activity==='Reading'?'M-12 -8 Q17 -28 54 -16 Q72 -3 63 19 Q26 40 -2 10Z':'M-11 -7 Q17 -27 54 -14 Q71 -3 63 16 Q26 33 -2 10Z'}/>
    <g clipPath={'url(#eye-'+id+')'}>
      <rect x="-3" y="-21" width="72" height="47" fill="url(#sun-white)"/>
      <g data-iris="">
        <ellipse rx="17.4" ry="18" fill="url(#sun-wine)" stroke="#200e1d" strokeWidth="2.3"/>
        <path fill="#f06084" d="M-12 7 Q0 19 12 7 Q2 23 -12 7" opacity=".68"/>
        <ellipse cy="-2" rx="5.7" ry="9.5" fill="#160a17"/>
        <circle cx={right?5:-5} cy="-8" r="4.4" fill="#fff7db"/>
        <circle cx={right?-5:5} cy="-10" r="1.4" fill="#ffaeb0"/>
        <path d="M-18 6l6 -2 M14 3l4 1" stroke="#ffe9d7" strokeWidth="3.5" strokeLinecap="round"/>
        <circle cy="12" r="1.7" fill="#ffac84"/>
      </g>
      <path data-shade="" stroke="#510f2f" strokeOpacity=".33" strokeWidth="20" fill="none"/>
    </g>
    <path data-bottom="" d="M4 5 Q20 21 56 10 Q45 16 28 16 L27 18 L24 16 Q10 14 4 5" fill="#371226"/>
    <path data-lash="" fill="#160c19"/>
  </g>
}
function HeldNovel(){
  return <g data-part="grip">
    <Layer part="grip"/>
    {/* The paper bends over the spine and stays behind both covers. */}
    <linearGradient id="leaf-light"><stop stopColor="#ffa773"/><stop offset=".58" stopColor="#ffeac1"/><stop offset="1" stopColor="#ffbb89"/></linearGradient>
    <path data-part="leaf" fill="url(#leaf-light)" stroke="#ffdbad" strokeWidth="1.8" strokeLinejoin="round"/>
  </g>
}
const Puppet=memo(function Puppet({activity}:{activity:Seated}){
  const read=activity==='Reading', play=activity==='Playing'
  const mouth=read?'translate(830 431) rotate(-11)':play?'translate(827 410) rotate(-11)':'translate(827 407) rotate(-11)'
  return <>
    <defs>
      <image id="sun-paint" href={portraits[activity]} preserveAspectRatio="none" width="1586" height="992"/>
      {Object.entries(poses[activity]).map(([name,d])=><clipPath id={'sun-'+name} key={name}><path d={d}/></clipPath>)}
      <linearGradient id="sun-skin" x2="0%" y2="100%">
        <stop stopColor="#ed896e"/><stop offset=".53" stopColor="#f99679"/><stop offset="1" stopColor="#f99679"/>
      </linearGradient>
      <linearGradient id="sun-white" x2="0%" y2="100%">
        <stop stopColor="#b4676f"/><stop offset=".68" stopColor="#ffded0"/>
      </linearGradient>
      <radialGradient id="sun-wine" cy=".96" r="1">
        <stop stopColor="#ff8c65"/><stop offset=".42" stopColor="#9f184f"/><stop offset=".72" stopColor="#4d122d"/><stop offset="1" stopColor="#150b17"/>
      </radialGradient>
      <radialGradient id="sun-blush">
        <stop stopColor="#f43754" stopOpacity=".38"/><stop offset="1" stopColor="#f43754" stopOpacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="817" cy={read?875:883} rx="401" ry="30" fill="#581b2c" opacity=".35"/>
    <g data-part="body">
      {play&&<>
        {/* Hair behind the moving fingers. The highlights follow the adjacent locks. */}
        <path fill="#361321" d="M497 551Q472 594 475 636L467 683Q483 681 484 707L547 694 621 619 588 558Q521 553 497 551Z"/>
        <path fill="#80332d" d="M492 552 Q460 614 480 657 Q487 607 522 558 Q493 588 481 630 Q479 591 492 552Z"/>
        <path fill="#ff9a50" d="M503 536 Q466 597 479 638 Q470 589 503 536M458 688 Q489 609 516 579 Q485 632 458 688"/>
        <path fill="#632331" d="M473 684 Q515 637 534 664 L501 694 Q519 664 473 684"/>
        <path fill="#db7047" d="M479 697 Q501 660 538 650 Q502 667 479 697"/>
      </>}
      <Layer part="shoulders"/>
      <g data-part="lock"><Layer part="lock"/></g>
      {play&&<path fill="#762a2e" d="M785 425H890V432L856 469Q836 485 790 456Z"/>}
      <g data-part="head">
        <Layer part="head"/>
        <path data-part="strand" d="M638 135 Q528 262 568 381 Q521 264 638 135" fill="#ffb457"/>
        <path d="M910 111Q976 196 994 356Q969 186 910 111" fill="#4c1d27"/>
        <g data-part="blush" transform={read?'translate(0 20)':undefined} opacity="0" fill="url(#sun-blush)">
          <ellipse cx="750" cy="374" rx="46" ry="21"/><ellipse cx="879" cy="349" rx="46" ry="21"/>
        </g>
        <Eye activity={activity}/><Eye activity={activity} right/>
        <g data-part="smile" opacity="0" transform={mouth}>
          <path fill="#f99a7d" d="M-31 -6H31V12Q2 28 -31 11Z"/>
          <path data-part="lips" fill="#731432" stroke="#4f1123" strokeWidth="1.7"/>
          <path data-part="tongue" fill="#ff8f87"/>
        </g>
      </g>
    </g>
    {read?<HeldNovel/>:<>
      {play?<g data-part="arm">
        <Layer part="arm"/>
        <Layer part="palm"/>
      </g>:<g data-part="cuff"><Layer part="cuff"/></g>}
      <Layer part="arms"/>
    </>}
  </>
})

export function Sunset({s, composing, profile, visible}:{s:Soul; composing:boolean; profile:boolean; visible:boolean}) {
  const stage=useRef<HTMLDivElement>(null)
  const {activity,work,expression,replySeq,still}=s
  // Read the current play clock from the same loop without restarting the rig on polls.
  const elapsed=useRef(s.playSeconds)
  useLayoutEffect(()=>{elapsed.current=s.playSeconds},[s.playSeconds])
  const resting=activity==='Resting'
  // Prime the next pose while the user interacts with the current one.
  useEffect(()=>{
    for(const src of [portraits.Reading,portraits.Playing,bed]) {
      const image=new Image()
      image.src=src
    }
  },[])
  const [reaction,react]=useState<string|null>(null)
  const last=useRef(replySeq)
  useEffect(()=>{
    if(last.current===replySeq) return
    last.current=replySeq
    if(resting||still||!visible){react(null);return}
    react(expression.toLowerCase()==='curious'?'curious':'happy')
    const id=setTimeout(()=>react(null),1950)
    return ()=>clearTimeout(id)
  },[replySeq])
  const frozen=still||!visible
  const idle=activity==='Listening'?'idle':activity.toLowerCase()
  const cue=work==='conversation'?'replying':work==='thinking'?'curious':composing?'composing':reaction||idle
  useLayoutEffect(()=>animateCompanion(stage.current!,frozen,activity,()=>elapsed.current()),[frozen,activity])
  const description=resting?'asleep on her side under the quilt with Miso beside her':
    activity==='Playing'?'watching a cube float above her open hand':
    activity==='Reading'?'holding an open book and reading at the desk':'sitting at the desk at sunset'
  return <div ref={stage} className="sunset-scene" data-cue={cue} data-profile={profile} data-paused={s.room?.paused} data-still={frozen}
    role="img" aria-label={s.name+' is '+description+'.'}>
    {resting?<Bedside/>:<>
    <div className="sun-decor">
      <img className="sun-room" src={sunset} alt="" draggable="false"/>
      <div className="sun-light"/>
      <svg viewBox="0 0 1586 992" preserveAspectRatio="none" aria-hidden="true">
        <path className="sun-steam" fill="none" stroke="#ffebbc" strokeWidth="9" d="M314 738Q334 712 301 690T292 641"/>
      </svg>
    </div>
    <svg className="desk-pose" key={activity} viewBox="0 0 1586 992" aria-hidden="true">
      <g className="sun-figure">
        <Puppet activity={activity}/>
        {activity==='Playing'&&<DeskProps activity={activity}/>}
      </g>
      {activity!=='Playing'&&<DeskProps activity={activity}/>}
    </svg>
    </>}
  </div>
}
