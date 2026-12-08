import { CITY, cityLawns, districtGate, districtLabelPoint, districts, parkSector, polar, sectorBand, sectorPath } from '../city'
import { cityRoads, futurePlots, roadWidth } from '../locations'

const GOLD = '#c9a14a'
const TEAL = '#2ec4b0'
const roads = cityRoads()
const [bandIn, bandOut] = sectorBand()

/**
 * The city plan drawn flat, shared by the minimap and the 2D map: boundary, district sectors,
 * park, ring road, avenues, streets, gates, and future plots. `detail` adds names and gates.
 */
export default function CityGround({ detail = false }: { detail?: boolean }) {
  const parkLabel = polar(CITY.radius - 2.6, (parkSector[0] + parkSector[1]) / 2)
  return (
    <g aria-hidden="true">
      <circle r={CITY.radius} fill="#121214" stroke={GOLD} strokeOpacity="0.7" strokeWidth={detail ? 0.5 : 0.7} />
      {districts.map((district) =>
        district.sector ? (
          <path key={district.id} d={sectorPath(district.sector, bandIn, bandOut)} fill={district.tint} stroke="#1c4a43" strokeWidth="0.5" />
        ) : (
          <circle key={district.id} r={CITY.ringRoad - CITY.ringWidth / 2 - 0.6} fill={district.tint} />
        ),
      )}
      <path d={sectorPath(parkSector, bandIn, bandOut)} fill="#0f2a27" stroke="#1c4a43" strokeWidth="0.5" />
      {cityLawns.map(([x, z, r]) => (
        <circle key={`${x}${z}`} cx={x} cy={z} r={r} fill="#0f2a27" />
      ))}
      <circle r={CITY.welcomePlaza} fill="#2a2a2f" stroke={GOLD} strokeOpacity="0.6" strokeWidth="0.25" />
      <circle r={CITY.ringRoad} fill="none" stroke="#3a3a40" strokeWidth={CITY.ringWidth} />
      {roads.map(({ from, to, kind }, index) => (
        <line
          key={index}
          x1={from[0]}
          y1={from[1]}
          x2={to[0]}
          y2={to[1]}
          stroke="#3a3a40"
          strokeWidth={roadWidth(kind)}
          strokeDasharray={kind === 'lane' ? '1.6 0.9' : undefined}
          strokeLinecap="round"
        />
      ))}
      {futurePlots.map(({ id, position: [x, z], radius }) => (
        <g key={id} transform={`translate(${x} ${z}) rotate(${(Math.atan2(-z, -x) * 180) / Math.PI})`}>
          <rect x={-radius} y={-radius} width={radius * 2} height={radius * 2} fill="#1f1f23" stroke={GOLD} strokeWidth="0.35" strokeDasharray="1.2 0.8" />
        </g>
      ))}
      {detail
        ? districts.map((district) => {
            if (!district.sector) return null
            const { position: [gx, gz], angle } = districtGate(district)
            return <rect key={`gate-${district.id}`} x={-0.5} y={-2.4} width="1" height="4.8" fill={GOLD} transform={`translate(${gx} ${gz}) rotate(${angle})`} />
          })
        : null}
      {detail ? (
        <>
          {districts.map((district) => {
            const [x, z] = districtLabelPoint(district, 2.6)
            return (
              <text key={`label-${district.id}`} x={x} y={z} textAnchor="middle" dominantBaseline="middle" fontSize="2.1" fill={TEAL} fontFamily="Geist Mono, monospace">
                {district.label}
              </text>
            )
          })}
          <text x={parkLabel[0]} y={parkLabel[1]} textAnchor="middle" dominantBaseline="middle" fontSize="2.1" fill="#5f9e93" fontFamily="Geist Mono, monospace">
            City park
          </text>
          {futurePlots.map(({ id, position: [x, z], radius }) => (
            <text key={`plot-${id}`} x={x} y={z + radius + 2.6} textAnchor="middle" fontSize="1.8" fill="#8a7a55" fontFamily="Geist Mono, monospace">
              Future plot
            </text>
          ))}
        </>
      ) : null}
    </g>
  )
}
