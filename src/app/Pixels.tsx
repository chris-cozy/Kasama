// Icons share a twenty-unit grid so the HUD remains sharp at handheld sizes.
const pixels = {
  heart: <>
    <path d="M3 2h5v2h4V2h5v2h2v2h1v5h-2v2h-2v2h-2v2h-2v2H8v-2H6v-2H4v-2H2v-2H0V6h1V4h2Z"/>
    <path fill="#ff6487" d="M3 6h2V4h3v2h4V4h3v2h2v5h-2v2h-2v2h-2v2H9v-2H7v-2H5v-2H3Z"/>
    <path fill="#bd386d" d="M15 6h2v5h-2v2h-2v2h-2v2H9v-2h2v-2h2v-2h2Z"/>
    <path fill="#fff4df" d="M5 6h3v2H5v2H3V8h2Z"/>
  </>,
  journal: <>
    <path d="M4 1h14v18H3v-1H1V3h2V2h1Z"/>
    <path fill="#b399f9" d="M3 4h2v9H3zm4-1h9v10H7Z"/>
    <path fill="#ffe1a4" d="M11 4h1v2h2v2h1v1h-2v2h-1v1h-1v-2H9V9H8V7h2V6h1Z"/>
    <path fill="#fff4d8" d="M3 15h13v2H3Z"/>
    <path fill="#ef665d" d="M11 14h3v6h-1v-1h-1v1h-1Z"/>
  </>,
  library: <>
    <path d="M0 3h6V1h6v4h3V4h2v5h1v4h1v4h1v2H0Z"/>
    <path fill="#fe7976" d="M2 5h3v12H2Z"/>
    <path fill="#8bdfbe" d="M7 3h3v14H7Z"/>
    <path fill="#fdb45e" d="M12 7h3v4h1v4h1v2h-3v-4h-1V9h-1Z"/>
    <path fill="#fff2b9" d="M2 6h3v2H2Zm5 6h3v2H7Zm6-4h2v2h-2Z"/>
  </>,
  room: <>
    <path d="M8 0h4v1h2v1h2v1h2v1h2v12h-2v1h-2v1h-2v1h-2v1H8v-1H6v-1H4v-1H2v-1H0V4h2V3h2V2h2V1h2Z"/>
    <path fill="#ffe49d" d="M8 2h4v1h2v1h2v2h-2v1h-2v1H8V7H6V6H4V4h2V3h2Z"/>
    <path fill="#ff9375" d="M2 7h2v1h2v1h2v1h1v8H8v-1H6v-1H4v-1H2Z"/>
    <path fill="#c084db" d="M18 7h-2v1h-2v1h-2v1h-1v8h1v-1h2v-1h2v-1h2Z"/>
  </>,
  home: <>
    <path d="M8 1h4v2h3v2h2v2h3v4h-2v8H2v-8H0V7h3V5h2V3h3Z"/>
    <path fill="#ff9c76" d="M8 4h4v2h3v2h2v1H3V8h2V6h3Z"/>
    <path fill="#ffd77a" d="M4 11h12v6h-4v-5H8v5H4Z"/>
    <path fill="#a18bd4" d="M9 14h2v3H9Z"/>
  </>,
  star: <>
    <path d="M8 0h4v3h1v3h7v4h-2v2h-2v3h1v4h-4v-1h-2v-1H9v1H7v1H3v-4h1v-3H2v-2H0V6h7V3h1Z"/>
    <path fill="var(--arc-star, #ffce53)" d="M9 4h2v2h1v2h5v1h-2v2h-1v4h1v2h-2v-1h-2v-1H9v1H7v1H5v-2h1v-4H5V9H3V8h5V6h1Z"/>
  </>,
  chat: <>
    <path d="M2 1h16v2h2v11h-2v2h-8v1H8v1H6v2H3v-4H2v-2H0V3h2Z"/>
    <path fill="#fef1cf" d="M2 4h1V3h14v1h1v9h-1v1H9v1H7v1H5v-2H3v-1H2Z"/>
    <path d="M5 7h2v3H5zm4 0h2v3H9zm4 0h2v3h-2Z"/>
  </>,
  send: <path d="M2 2h3v1h2v1h2v1h2v1h2v1h2v1h2v1h2v2h-2v1h-2v1h-2v1h-2v1H9v1H7v1H5v1H2v-3h1v-2h1v-2h7V9H4V7H3V5H2Z"/>,
  spark: <path d="M9 0h2v5h1v2h1v1h2v1h5v2h-5v1h-2v1h-1v2h-1v5H9v-5H8v-2H7v-1H5v-1H0V9h5V8h2V7h1V5h1Z"/>,
  replies: <path d="M7 3h2v4h1v2h2v1h4v2h-4v1h-2v2H9v4H7v-4H6v-2H4v-1H0v-2h4V9h2V7h1Zm8-3h2v3h3v2h-3v3h-2V5h-3V3h3Z"/>
}
export function Pixel({icon,size=24}: {icon:keyof typeof pixels; size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" shapeRendering="crispEdges">{pixels[icon]}</svg>
}
