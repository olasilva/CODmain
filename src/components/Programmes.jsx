// src/components/Programmes.jsx
import { Link } from 'react-router-dom'
import { TrackIcon } from './Icons'
import { tracks } from '../data/programmes'

const accents = [
  'bg-emerald-500/10 text-emerald-500',
  'bg-cod-blue/10 text-cod-blue',
  'bg-cod-pink/10 text-cod-pink',
  'bg-purple-500/10 text-purple-600',
]

export default function Programmes() {
  return (
    <section id="programmes" className="bg-white py-16 md:py-20">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <h2 className="font-display font-bold text-2xl md:text-3xl text-cod-blue-dark text-center mb-12 animate-slideDown">
          Our Programmes
        </h2>

        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-6">
          {tracks.map((track, i) => (
            <div
              key={track.slug}
              className="rounded-3xl p-8 bg-cod-lavender/60 hover:bg-cod-lavender transition-colors animate-scaleIn"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 ${accents[i]}`}>
                <TrackIcon name={track.icon} className="w-7 h-7" />
              </div>
              <h3 className="font-display font-semibold text-lg text-cod-blue-dark mb-2">
                {track.name}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">{track.tagline}</p>
              <Link
                to={`/programmes/${track.slug}`}
                className="text-sm font-semibold text-cod-blue hover:text-cod-pink transition-colors inline-flex items-center gap-1"
              >
                Learn More
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}