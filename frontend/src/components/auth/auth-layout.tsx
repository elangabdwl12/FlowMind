import { LanguageMenu } from '@/components/language-menu';
import { t, type TextKey } from '@/lib/i18n';
import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Logo, LogoMark } from '@/components/logo';
import { Glow } from '@/components/glow';
import { prefersReducedMotion } from '@/components/motion';
import { StepIcon } from '@/features/workflows/step-icons';
import type { NodeType } from '@/lib/types';

/** Alur contoh di panel kanan. Posisi dalam koordinat kanvas 540 x 480. */
const STEPS: { type: NodeType; name: TextKey; detail: TextKey; x: number; y: number }[] = [
  { type: 'trigger.webhook', name: 'Form submitted', detail: 'A customer writes to you', x: 155, y: 0 },
  { type: 'ai.classify', name: 'Read and classify', detail: 'Complaint, high urgency', x: 155, y: 132 },
  { type: 'logic.condition', name: 'Is it urgent?', detail: 'Yes', x: 155, y: 264 },
  { type: 'action.discord', name: 'Alert the team', detail: 'Sent to #urgent', x: 10, y: 396 },
  { type: 'action.notify', name: 'Add to inbox', detail: 'For everything else', x: 300, y: 396 },
];
const PATHS = ['M270 76V132', 'M270 208V264', 'M270 340C270 375 125 360 125 396'];

/**
 * Kerangka halaman login dan daftar: form di kiri, panel cobalt di kanan.
 * Di HP panel kanan disembunyikan dan diganti pita judul di atas form.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from('.auth-in', { y: 18, opacity: 0, duration: 0.55, stagger: 0.07 })
        .from('.panel-title', { y: 28, opacity: 0, duration: 0.8 }, 0.1)
        .from('.flow-step', { y: 34, scale: 0.9, opacity: 0, duration: 0.7, stagger: 0.12 }, 0.25);

      // Pesan "berjalan" menyusuri alur: garis mengalir, lalu langkah berikutnya memantul.
      const run = gsap.timeline({ delay: 1.6, repeat: -1, repeatDelay: 1.4 });
      gsap.set('.flow-line', { opacity: 0 });
      gsap.utils.toArray<SVGPathElement>('.flow-line').forEach((line, i) => {
        run
          .to(line, { opacity: 1, duration: 0.25 })
          .to(
            `.flow-step-${i + 1}`,
            { scale: 1.07, duration: 0.28, yoyo: true, repeat: 1, ease: 'power2.out' },
            '+=0.45',
          );
      });
      run.to('.flow-line', { opacity: 0, duration: 0.4 }, '+=1.2');
    },
    { scope },
  );

  return (
    <div ref={scope} className="grid min-h-screen bg-background lg:grid-cols-[1fr_1.15fr]">
      <div className="relative flex flex-col">
        <LanguageMenu className="absolute right-4 top-4 z-10 max-lg:text-white max-lg:hover:bg-white/15 max-lg:hover:text-white max-lg:[&_svg]:text-white" />
        <div className="auth-in relative overflow-hidden bg-[#2b45e0] px-6 pb-7 pt-6 text-white lg:hidden">
          <Glow tone="vivid" />
          <div className="relative flex items-center gap-2.5">
            <LogoMark className="rounded-[10px] ring-1 ring-white/40" />
            <span className="text-lg font-extrabold tracking-tight">FlowMind</span>
          </div>
          <p className="relative mt-4 text-xl font-extrabold leading-tight tracking-tight">
            {t('Let AI read the message. You decide what happens next.')}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-[400px]">
            <div className="auth-in mb-8 hidden lg:block">
              <Logo />
            </div>
            {children}
          </div>
        </div>
      </div>

      <aside className="relative hidden flex-col items-center justify-center gap-10 overflow-hidden bg-[#2b45e0] p-10 text-white lg:flex">
        <Glow tone="vivid" />
        <h2 className="panel-title relative max-w-[540px] text-balance text-center text-[38px] font-extrabold leading-[1.12] tracking-tight">
          {t('Let AI read the message. You decide what happens next.')}
        </h2>
        {/* Kartu selalu terang (theme-light) agar kontras dengan panel cobalt, juga saat mode gelap. */}
        <div
          aria-hidden="true"
          className="theme-light relative h-[472px] w-[540px] shrink-0 origin-center max-xl:scale-[0.85]"
        >
          <svg viewBox="0 0 540 472" className="absolute inset-0 size-full" fill="none" stroke="#fff" strokeWidth="2.5">
            <g strokeOpacity="0.4">
              {[...PATHS, 'M270 340C270 375 415 360 415 396'].map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
            {PATHS.map((d) => (
              <path
                key={d}
                d={d}
                strokeDasharray="7 6"
                className="flow-line motion-safe:animate-[flow-dash_0.5s_linear_infinite]"
              />
            ))}
          </svg>
          {STEPS.map(({ type, name, detail, x, y }, i) => (
            <div
              key={name}
              style={{ left: x, top: y }}
              className={`flow-step flow-step-${i} absolute flex h-[76px] w-[230px] items-center gap-3 rounded-[14px] bg-white px-3 text-[#14171f] shadow-[0_14px_34px_rgb(8_16_80/0.28)]`}
            >
              <StepIcon type={type} className="size-10" />
              <span className="leading-snug">
                <span className="block text-sm font-bold">{t(name)}</span>
                <span className="block text-[12.5px] text-[#585f6d]">{t(detail)}</span>
              </span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

/** Kotak pesan error dari server di atas form. */
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-3 text-sm text-danger">
      {message}
    </div>
  );
}
