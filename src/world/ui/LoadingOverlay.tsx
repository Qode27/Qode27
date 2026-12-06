import { BrandGlyph } from '../../components/ui/BrandMark'

/** Shown while the 3D chunk downloads and the island is assembled. */
export default function LoadingOverlay({ progress, visible }: { progress: number; visible: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      className={`absolute inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-[#050506] transition-opacity duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <BrandGlyph className="h-12 w-12" />
      <div className="w-56">
        <div className="h-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-[#d6b56a] transition-[width] duration-300" style={{ width: `${Math.max(4, progress)}%` }} />
        </div>
        <p className="mono mt-3 text-center text-xs tracking-wide text-white/60">
          {progress < 100 ? `Building the world · ${progress}%` : 'Ready'}
        </p>
      </div>
    </div>
  )
}
