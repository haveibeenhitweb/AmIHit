import { useEffect, useRef } from 'preact/hooks';

/** Big lettering that stretches around the pointer. Each letter uses the font's own width axis, so nothing is distorted. */
export function Word({ text, live = true }: { text: string; live?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = box.current!;
    const letters = [...el.querySelectorAll<HTMLElement>('i')];
    if (!live || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let x = -1;
    let force = 0;
    let want = 0;
    let seen = true;
    let gone = false;
    const now = letters.map(() => 0);
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      x = e.clientX;
      want = e.clientY > b.top - 160 && e.clientY < b.bottom + 160 ? 1 : 0;
    };
    const out = () => { want = 0; };
    const tick = (t: number) => {
      force += (want - force) * 0.08;
      const b = el.getBoundingClientRect();
      const at = (x - b.left) / b.width;
      const drift = ((t / 5200) % 1.6) - 0.3;
      letters.forEach((l, n) => {
        const p = (n + 0.5) / letters.length;
        const wave = Math.exp(-((p - drift) ** 2) * 40) * 0.55 * (1 - force);
        const near = Math.exp(-((p - at) ** 2) * 26) * force;
        now[n]! += (wave + near - now[n]!) * 0.14;
        l.style.fontVariationSettings = `"wdth" ${(96 - force * 14 + now[n]! * 43).toFixed(1)}, "wght" ${Math.round(760 + now[n]! * 140)}`;
      });
      raf = seen && !gone ? requestAnimationFrame(tick) : 0;
    };
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; if (seen && !raf && !gone) raf = requestAnimationFrame(tick); });
    io.observe(el);
    addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', out);
    return () => { gone = true; cancelAnimationFrame(raf); io.disconnect(); removeEventListener('pointermove', move); document.removeEventListener('pointerleave', out); };
  }, [text, live]);
  return <><span class="sr">{text}</span><span class="word" ref={box} aria-hidden="true">{text.split(' ').map((w, n) => <span class="part-word" key={n}>{[...w].map((c, k) => <i key={k}>{c}</i>)}</span>)}</span></>;
}
