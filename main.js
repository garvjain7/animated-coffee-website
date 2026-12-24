import '@fontsource/shrikhand/latin-400.css';
import '@fontsource/bricolage-grotesque/latin-400.css';
import '@fontsource/bricolage-grotesque/latin-600.css';
import '@fontsource/bricolage-grotesque/latin-800.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';
import './cup.js';
const saveData = navigator.connection?.saveData;
const fallback = () => {
  document.body.classList.remove('scene-ready');
  document.body.classList.add('scene-fallback');
};
window.sloshFallback = fallback;
const boot = () => import('./app.js').then(() => {
  window.sloshBoot.ready = true;
  window.sloshBoot.finish();
  performance.mark('slosh-menu-ready');
  document.getElementById('bootError').hidden = true;
  if (saveData) { fallback(); return; }
  const enhance = () => import('./scene.js').then(m => m.startScene()).catch(error => {
    console.warn('SLOSH 3D unavailable', error);
    fallback();
  });
  if ('requestIdleCallback' in window) requestIdleCallback(enhance, {timeout:800});
  else setTimeout(enhance, 0);
}).catch(window.sloshBootFail);
requestAnimationFrame(() => requestAnimationFrame(boot));
