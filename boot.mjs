const screen = document.getElementById('boot');
const bar = document.getElementById('bootProgress');
const log = document.getElementById('bootLog');

async function progress(percent) {
  bar.value = percent;
  log.querySelector('[hidden]').hidden = false;
  // Let the browser paint each completed stage before the next synchronous catalog pass.
  if (!document.hidden) {
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }
}

try {
  const { installAudio } = await import('./audio.mjs');
  const audio = installAudio(document);
  const { init } = await import('./app.mjs');
  const startClock = await init(audio, progress);
  await Promise.all([audio.startupReady, document.fonts.ready]);
  await progress(100);
  if (!document.hidden) await new Promise(resolve => setTimeout(resolve, 350));

  startClock();
  document.querySelector('header.top').inert = false;
  document.querySelector('.workspace').inert = false;
  screen.remove();
  audio.openTerminal();
} catch (error) {
  console.error(error);
  const failure = document.getElementById('bootError');
  failure.hidden = false;
  failure.querySelector('button').onclick = () => location.reload();
}
