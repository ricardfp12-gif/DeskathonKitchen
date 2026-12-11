// FogónAI — capa de movimiento compartida.
// motion 11.18.2 se sirve local (/vendor/motion.js, window.Motion): sin esperar a una CDN.
// Si no está disponible, todo queda visible y funcional (sin animación).
const motion = window.Motion && window.Motion.animate ? window.Motion : null;

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function revelar(root = document) {
  root.querySelectorAll('[data-stagger]').forEach((grupo) => {
    if (grupo.dataset.revelado) return;
    grupo.dataset.revelado = '1';
    const hijos = Array.from(grupo.children);
    if (!motion || reduce) return;
    motion.inView(grupo, () => {
      const paso = Math.min(0.06, 0.6 / Math.max(hijos.length, 1));
      const ctl = motion.animate(
        hijos,
        { opacity: [0, 1], y: [18, 0] },
        { delay: motion.stagger(paso), duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }
      );
      // Estado final garantizado aunque el navegador pause la animación (pestaña oculta, ahorro de energía).
      setTimeout(() => { try { ctl.complete(); } catch (e) {} }, 1400);
    }, { amount: 0.1 });
  });
}

function presionar(el) {
  if (!motion || reduce || !el) return;
  motion.animate(el, { scale: [1, 0.92, 1.04, 1] }, { duration: 0.35 });
}

function parallax() {
  const capas = document.querySelectorAll('[data-parallax]');
  if (!capas.length || reduce) return;
  let ticking = false;
  const mover = () => {
    const y = window.scrollY;
    capas.forEach((c) => {
      const f = Number(c.dataset.parallax) || 0.2;
      c.style.translate = `0 ${y * f}px`;
    });
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { requestAnimationFrame(mover); ticking = true; }
  }, { passive: true });
}

// Feedback táctil global en botones marcados
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-press], .fx-btn, .add-btn');
  if (b) presionar(b);
});

window.fxMotion = {
  lib: motion,
  revelar,
  presionar,
  // Toda animación se da por terminada a los 1.5 s: nada queda a medio camino si el navegador la pausa.
  animate: (...a) => {
    if (!motion || reduce) return null;
    const ctl = motion.animate(...a);
    setTimeout(() => { try { ctl.complete(); } catch (e) {} }, 1500);
    return ctl;
  },
};
revelar();
parallax();
window.dispatchEvent(new Event('fx-motion-ready'));
