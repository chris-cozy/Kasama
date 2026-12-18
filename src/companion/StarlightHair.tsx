// Each lock contains its own light, shadow and flyaway contours. The rig
// pivots the groups at their roots so highlights travel with the hair.
const sides=[false,true]
const mirror=(right:boolean)=>right?'translate(320 0) scale(-1 1)':undefined

export function HairPaint({id}:{id:string}){
  return <>
    <linearGradient id={id+'mane'} x2="0" y2="1">
      <stop stopColor="#493c44"/><stop offset=".43" stopColor="#413039"/>
      <stop offset=".75" stopColor="#43333a"/><stop offset="1" stopColor="#50373f"/>
    </linearGradient>
    <radialGradient id={id+'crown'} cx=".48" cy=".28" r=".7">
      <stop stopColor="#503f48"/><stop offset=".49" stopColor="#453740"/>
      <stop offset=".87" stopColor="#382a32"/><stop offset="1" stopColor="#31242a"/>
    </radialGradient>
    <linearGradient id={id+'fringe'} gradientUnits="userSpaceOnUse" x1="0" y1="34" x2="0" y2="131">
      <stop stopColor="#40333c"/><stop offset=".42" stopColor="#4b3b45"/>
      <stop offset=".66" stopColor="#44353c"/><stop offset=".87" stopColor="#60464b"/>
      <stop offset="1" stopColor="#7a5253"/>
    </linearGradient>
    <linearGradient id={id+'lock'} gradientUnits="userSpaceOnUse" x1="73" y1="110" x2="121" y2="118">
      <stop stopColor="#534147"/><stop offset=".22" stopColor="#45343d"/><stop offset=".5" stopColor="#392a32"/>
      <stop offset=".71" stopColor="#56434c"/><stop offset="1" stopColor="#31252b"/>
    </linearGradient>
    <linearGradient id={id+'shine'} x2=".24" y2="1">
      <stop stopColor="#946d7c" stopOpacity=".46"/><stop offset=".49" stopColor="#bc95a4"/><stop offset="1" stopColor="#866471" stopOpacity=".52"/>
    </linearGradient>
  </>
}

export function BackHair({id}:{id:string}){
  return <g className="sl-mane">
    <path fill={'url(#'+id+'mane)'} stroke="#402d34" strokeWidth="1.2"
      d="M18 390C42 324 39 240 57 147C64 79 89 34 128 21Q160 11 188 30C234 58 238 119 246 167Q262 292 282 390Z"/>
    {sides.map(right=><g key={+right} transform={mirror(right)}>
      <g className="sl-back">
        <path fill="#35272f" d="M109 79Q91 158 82 225Q123 219 161 232L161 112Z"/>
        <path fill="#594348" opacity=".78" d="M90 121Q84 202 57 352Q66 332 78 262L68 320Q81 257 88 176ZM94 121Q92 201 84 222L85 184L83 203Z"/>
        <path fill="none" stroke="#49363d" strokeWidth="1.1" d={right?
          'M110 62C87 126 51 196 50 249Q51 322 29 389M112 82C77 146 57 195 49 254Q42 304 18 385M110 105Q85 240 55 330':
          'M87 63C53 143 25 219 36 301Q42 327 17 370M82 82C47 205 44 270 11 382M89 119Q53 236 37 335'}/>
        <path fill="#2a1c24" opacity=".4" d="M61 180Q55 269 41 336Q54 293 61 180M71 154Q62 266 51 311Q65 267 71 154"/>
        <path fill="none" stroke="#a78189" strokeWidth=".65" d="M83 147Q69 196 65 226M82 133C78 206 58 251 56 295Q53 321 44 354M70 208L61 262M76 174C64 236 35 317 32 378"/>
      </g>
    </g>)}
  </g>
}

// The uneven ends follow the straight fringe. Adjacent pieces overlap
// at the crown but have separate tips, including the thin gaps of skin.
const bangs=[
  {root:132,d:'M142 45Q103 58 102 131L110 127Q114 115 120 94Q119 114 123 122L126 124Q121 84 144 55Z',
    shade:'M133 60Q110 95 115 120Q115 94 133 60M131 67Q119 96 124 126Q121 91 137 67',
    light:'M111 80Q115 68 122 66L121 73L124 70Q121 83 118 79L118 76Z'},
  {root:143,d:'M148 43Q119 72 127 123L129 124L128 116L131 123L139 124Q132 93 151 54Z',
    shade:'M143 54Q127 75 130 116Q132 77 143 54M139 127Q131 108 137 88Q134 110 139 127',
    light:'M127 83L130 72L130 76L136 72Q136 82 132 80L128 84Z'},
  {root:151,d:'M158 34Q128 72 141 125L144 127L143 117L148 126L158 126Q151 93 158 34Z',
    shade:'M150 54Q137 87 147 127Q138 91 150 54M153 82Q151 107 155 126L151 118Z',
    light:'M142 76L144 74Q147 79 152 76L151 84L149 82Q144 87 142 76'},
  {root:159,d:'M158 39Q152 93 157 126L166 126Q162 113 164 90L166 113L168 125L166 57Z',
    shade:'M159 126Q155 101 157 78L157 102L161 128Z',
    light:'M158 75Q161 80 164 76L163 85L161 82L159 85Z'},
  {root:164,d:'M161 37Q168 65 167 96L169 126L177 125L174 118L178 125Q183 78 161 37Z',
    shade:'M168 59Q176 82 175 118Q179 86 168 59',
    light:'M168 74Q172 79 174 75L176 84L173 82L170 84Z'},
  {root:170,d:'M166 39Q177 72 178 124L182 124L181 112L184 124L191 122Q190 79 166 39Z',
    shade:'M174 59Q183 82 185 118Q181 72 174 59M188 100L191 123L193 124Z',
    light:'M178 75L182 79L183 75L188 85L185 83L183 86Z'},
  {root:180,d:'M171 42Q189 71 192 122L199 123L196 112L202 122L209 124Q196 65 178 47Z',
    shade:'M186 69Q192 100 203 124Q195 100 186 69',
    light:'M187 70L192 75L193 72L199 83L196 81L197 85L190 81Z'},
  {root:189,d:'M181 45Q201 72 206 108Q209 123 219 132L221 109Q217 66 181 45Z',
    shade:'M197 70Q211 90 210 117Q214 96 197 70',
    light:'M201 66L208 72L211 83L204 78L205 82Z'}
]

export function FrontHair({id}:{id:string}){
  const fill=(name:string)=>'url(#'+id+name+')'
  return <>
    <path fill={fill('crown')} stroke="#392a30" strokeWidth="1.15"
      d="M76 140C75 85 103 18 148 15Q158 14 164 17Q192 8 215 32C245 62 246 108 249 149L232 139Q210 112 184 84Q160 62 128 80L100 148Z"/>
    {sides.map(right=><g key={+right} transform={mirror(right)}>
      <path fill="#342730" opacity=".64" d="M160 24Q145 18 128 31Q149 19 160 31Q154 29 142 31C124 36 99 59 94 108Q105 74 151 59L163 45Q157 32 140 39Q150 31 160 35"/>
      <path opacity=".7" fill="#654956" d="M161 18Q145 12 125 23Q141 17 161 22L152 18ZM155 23Q140 17 120 32Q146 20 155 23"/>
      <path fill="none" strokeWidth=".73" stroke="#aa8490" d="M85 76Q101 33 133 20M125 23C137 14 150 13 158 16"/>
    </g>)}
    <path fill={fill('fringe')} d="M102 111Q112 49 151 33Q159 32 165 35Q202 40 218 114Q158 62 102 111Z"/>
    <path fill={fill('fringe')} d="M108 105Q112 85 121 76L127 100L123 105L130 91L136 108L140 94L142 116L144 98L152 102L157 113L156 94L163 93L165 108L169 88L175 110L181 96L189 104L192 79L204 101Q178 48 147 56Z"/>
    {bangs.map(({root,d,shade,light})=><g key={root} className="sl-fringe" data-root={root}>
      <g transform="translate(0 -2) scale(1 1.07)">
      <path d={d} transform="translate(.4 1.7)" fill="#bb6459" opacity=".24"/>
      <path d={d} fill={fill('fringe')}/>
      <path d={shade} fill="#33252b" opacity=".5"/>
      <path d={light} fill={fill('shine')} opacity=".76" stroke="#936c79" strokeWidth=".78" strokeOpacity=".35"/>
      <path d={light} fill={fill('shine')} transform="translate(-1.4 -1.7)" opacity=".24"/>
      <path d={d} fill="none" stroke={fill('shine')} strokeWidth=".53" opacity=".21"/>
      </g>
    </g>)}
    {sides.map(right=><g key={+right} transform={mirror(right)}>
      <g className="sl-lock">
        <path fill={fill('lock')} stroke="#3b2b33" strokeWidth="1"
          d={right?
            'M86 83C71 137 99 198 104 248C110 284 101 304 142 373L156 381C110 300 121 299 118 223Q114 180 109 166Q103 138 109 89Z':
            'M83 84C71 138 109 197 103 249C98 295 92 309 121 382L135 379C95 291 133 252 115 174Q104 142 107 95Z'}/>
        <path fill="#2f232b" opacity=".56" d="M85 125Q88 200 106 231Q91 161 85 125M103 164Q117 219 113 274Q126 242 103 164"/>
        <path fill="#6b5156" opacity=".54" d="M93 117Q86 184 110 213Q99 176 93 117M106 206Q117 246 108 280Q108 261 106 251Q109 240 106 206"/>
        <path fill={fill('shine')} opacity=".53" d="M91 167L98 179L98 175L105 203L99 190L99 197L94 188ZM104 270L108 263L108 279L105 276L103 290Z"/>
        <path fill="none" stroke="#926d74" strokeWidth=".65" opacity=".64"
          d={right?'M88 147Q97 200 108 226M107 183Q119 242 115 272M136 351C107 304 115 282 108 238':
            'M85 147Q97 200 107 227M109 195Q123 237 109 292M112 335C98 299 108 276 106 240'}/>
        <path d="M99 144Q103 187 120 208Q111 175 107 158Q104 147 108 124Z" fill="#382730"/>
      </g>
      <g className="sl-fine">
        <path fill="#4a323b" opacity=".84" d={right?
          'M102 117Q104 163 124 174Q109 154 109 129M108 173C137 232 131 276 117 296C135 266 138 231 108 173M95 167Q112 221 114 260Q118 224 95 167':
          'M104 117Q104 161 123 181Q109 157 110 131M111 174C130 215 141 252 108 286C144 253 130 210 111 174M87 168Q111 218 96 305Q115 237 87 168'}/>
        <path fill="none" stroke="#533841" strokeWidth=".75" d={right?
          'M105 148Q147 221 124 281M86 129C88 186 108 229 105 289Q102 323 141 372':
          'M107 151Q145 237 118 274M89 137C80 183 110 220 96 286Q94 319 115 368'}/>
      </g>
      <path fill={fill('lock')} d="M76 134Q75 70 112 32Q128 22 151 24C114 42 112 72 109 121Q102 155 114 176Q95 155 91 109L86 151Z"/>
      <path fill="#30232b" opacity=".67" d="M146 25Q98 50 99 136Q93 52 146 25M88 82Q77 137 92 174Q85 130 88 82"/>
      <path fill={fill('shine')} opacity=".74" stroke="#956e7a" strokeWidth=".8" strokeOpacity=".29" d="M83 76Q86 66 91 59L91 65L99 49Q97 57 99 56L103 51Q99 68 94 64L89 72L89 67ZM97 72Q102 60 111 54L108 65L112 61Q111 73 107 72L105 69Q104 76 101 72L101 67Z"/>
      <path fill="none" stroke="#b88b98" strokeWidth=".64" opacity=".58"
        d="M96 63Q89 91 91 129M104 95Q105 62 119 47M81 124Q77 109 84 81M86 83Q90 62 103 47"/>
      <path fill="none" strokeWidth=".85" stroke="#ac818b" d="M78 119Q83 66 104 44M103 64L110 56M88 71L95 56"/>
      <path fill="none" strokeWidth=".92" stroke="#412e39" d="M135 18C87 35 68 106 72 160M115 65Q94 115 108 174"/>
      <path fill={fill('lock')} d="M79 96C71 139 75 165 72 203Q77 191 85 149Q84 181 89 204Q98 179 93 135Z"/>
      <path fill="none" stroke="#6b4b55" strokeWidth=".68" d="M81 105Q84 143 76 194M93 132Q88 166 92 190"/>
      <path fill="none" stroke="#432f39" strokeWidth=".87" d="M81 92Q73 123 68 183Q67 193 66 201M81 114Q81 176 72 195"/>
    </g>)}
  </>
}
