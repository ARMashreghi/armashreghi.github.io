/* Projects page: levee time steps and the reservoir-level error chart. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);

  /* ---------- levee: four time steps ---------- */
  const steps = [
    [0, 'Water reaches the notch cut in the crest.'],
    [40, 'A thin stream runs down the slope and starts to cut into it.'],
    [80, 'The cut deepens to a channel. Outflow is near its peak.'],
    [120, 'The sides slump, the gap widens and the channel drains to the floodplain.']
  ];
  const frames = [...document.querySelectorAll('#levee-frames img')];
  const range = $('levee-time'), leveeText = $('levee-text'), leveeOut = $('levee-out'), leveePlay = $('levee-play');
  let timer = 0;
  const showStep = i => {
    frames.forEach((f, n) => f.classList.toggle('on', n === i));
    range.value = i;
    range.setAttribute('aria-valuetext', steps[i][0] + ' seconds');
    leveeOut.textContent = steps[i][0] + ' s';
    leveeText.textContent = steps[i][1];
  };
  const stopLevee = () => { clearInterval(timer); timer = 0; leveePlay.textContent = 'Play'; };
  range.addEventListener('input', () => { stopLevee(); showStep(+range.value); });
  leveePlay.addEventListener('click', () => {
    if (timer) return stopLevee();
    if (+range.value === steps.length - 1) showStep(0);
    leveePlay.textContent = 'Pause';
    timer = setInterval(() => {
      const n = +range.value + 1;
      showStep(n);
      if (n === steps.length - 1) stopLevee();
    }, 1300);
  });
  showStep(2);

  /* ---------- reservoir level error, as a share of dam height ----------
     RMSE in metres as presented at EWRI 2025 (reservoir water level). */
  const dams = [[1.8, 0.24, 0.11], [0.9, 0.18, 0.07], [0.2, 0.041, 0.012]];
  const MAX = 24;
  $('dam-chart').innerHTML = dams.map(([h, two, three]) => {
    const bar = (cls, name, v) => {
      const p = v / h * 100;
      return `<div class="bar ${cls}" tabindex="0" title="${name} model, ${h} m dam: ${v} m error, ${p.toFixed(1)}% of dam height">
        <span class="who">${name}</span><span class="track"><i style="width:${(p / MAX * 100).toFixed(1)}%"></i><b>${p.toFixed(0)}%</b></span></div>`;
    };
    return `<div class="dam"><h4>${h} m dam</h4>${bar('two', '2D', two)}${bar('three', '3D', three)}</div>`;
  }).join('');
})();
