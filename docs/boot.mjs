import {bindLanguage} from './locale.mjs';

const screen = document.getElementById('boot');
const bar = document.getElementById('bootProgress');
const log = document.getElementById('bootLog');
const launch = document.getElementById('bootLaunch');
let refreshLanguage;
bindLanguage(document, () => refreshLanguage?.());

async function progress(percent) {
  bar.value = percent;
  log.querySelector('[hidden]').hidden = false;
  if (percent === 100) launch.hidden = false;
  // Let the browser paint each completed stage before the next synchronous catalog pass.
  if (!document.hidden) {
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }
}

try {
  const { installAudio } = await import('./audio.mjs');
  const audio = installAudio(document);
  const app = await import('./app.mjs?v=ad1b61e1');
  refreshLanguage = app.refreshLanguage;
  const { init } = app;
  const startClock = await init(audio, progress);
  await Promise.all([audio.startupReady, document.fonts.ready]);
  launch.addEventListener('click', () => {
    document.querySelector('header.top').inert = false;
    document.querySelector('.workspace').inert = false;
    screen.remove();
    startClock();
    audio.openTerminal();
  }, { once: true });
  await progress(100);
} catch (error) {
  console.error(error);
  const failure = document.getElementById('bootError');
  failure.hidden = false;
  failure.querySelector('button').onclick = () => location.reload();
}
