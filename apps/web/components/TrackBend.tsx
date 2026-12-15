/** A cropped bend of an eight-lane athletics track with staggered starts. */
export default function TrackBend() {
  return (
    <svg aria-hidden="true" viewBox="0 0 540 600" preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full bg-accent-soft">
      <g transform="rotate(-33 270 300)">
        <path d="M -420 130 H 235 a 170 170 0 0 1 0 340 H -420"
          fill="none" className="stroke-accent" strokeWidth="224" />
        {Array.from({ length: 9 }, (_, i) => {
          const radius = 58 + i * 28
          return (
            <path key={radius} fill="none" className="stroke-on-accent" strokeWidth="1.6"
              d={`M -420 ${300 - radius} H 235 a ${radius} ${radius} 0 0 1 0 ${2 * radius} H -420`} />
          )
        })}
        {[12, 27, 42, 57, 72, 87, 102, 117].map((angle, i) => (
          <path key={angle} className="stroke-on-accent" strokeWidth="4"
            transform={`rotate(${angle} 235 300)`} d={`M 235 ${242 - i * 28} v -28`} />
        ))}
        <path d="M 75 358 v224" className="stroke-on-accent" strokeWidth="5" />
      </g>
    </svg>
  )
}
