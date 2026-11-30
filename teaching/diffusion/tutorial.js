(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const format = (value, digits) => {
    const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
    return rounded.toFixed(digits).replace('-', '−');
  };
  const signed = (value, digits) => (value > 0 ? '+' : '') + format(value, digits);

  const meanButton = byId('mean');
  meanButton.hidden = false;
  meanButton.addEventListener('click', () => {
    const visible = meanButton.getAttribute('aria-pressed') !== 'true';
    meanButton.setAttribute('aria-pressed', String(visible));
    meanButton.textContent = visible ? 'Hide average' : 'Show average';
    byId('map-picture').src = visible ? 'figures/routes-mean.webp' : 'figures/routes.webp';
    byId('map-picture').alt = visible
      ? 'The dashed average goes straight through the central obstacle, between the upper and lower routes.'
      : 'Upper and lower training routes pass on opposite sides of the obstacle.';
    byId('map-caption').textContent = visible
      ? 'The average goes through the centre of the circle.'
      : 'Would their average clear the obstacle?';
  });

  const waypoint = byId('forward-level');
  const levels = [0, 0.125, 0.25, 0.5, 0.75, 1, 1.5];
  waypoint.disabled = false;
  function updateWaypoint() {
    const level = levels[Number(waypoint.value)];
    const value = 0.89849 + level * -0.80;
    byId('forward-value').value = String(level);
    waypoint.setAttribute('aria-valuetext', 'sigma ' + level);
    const result = document.createElement('strong');
    result.textContent = format(value, 4);
    byId('forward-math').replaceChildren('0.8985 + ' + level + ' × (−0.80) ≈ ', result);
  }
  waypoint.addEventListener('input', updateWaypoint);
  updateWaypoint();

  const observed = byId('observed');
  const canvas = byId('density-chart');
  const ctx = canvas.getContext('2d');
  const gaussianWeight = residual => Math.exp(-0.5 * residual ** 2);
  function noisyDensity(y) {
    return (gaussianWeight((y + 1) / 2) + gaussianWeight((y - 1) / 2)) / (4 * Math.sqrt(2 * Math.PI));
  }
  function drawDensity(y, score) {
    if (!ctx) return;
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    const left = 39, right = width - 17, top = 24, bottom = height - 33;
    const x = v => left + (v + 5) * (right - left) / 10;
    const h = v => bottom - v * (bottom - top) / 0.22;
    ctx.fillStyle = '#f3f5ee';
    ctx.fillRect(0, 0, width, height);
    ctx.font = '12px system-ui, sans-serif';
    for (const v of [0, 0.1, 0.2]) {
      ctx.strokeStyle = '#d4ded3';
      ctx.beginPath(); ctx.moveTo(left, h(v)); ctx.lineTo(right, h(v)); ctx.stroke();
      ctx.fillStyle = '#4d635e'; ctx.textAlign = 'right'; ctx.fillText(v.toFixed(1), left - 6, h(v) + 3);
    }
    ctx.beginPath(); ctx.moveTo(x(-5), bottom);
    for (let n = 0; n <= 220; n++) {
      const v = -5 + 10 * n / 220;
      ctx.lineTo(x(v), h(noisyDensity(v)));
    }
    ctx.lineTo(x(5), bottom); ctx.closePath(); ctx.fillStyle = '#deebe0'; ctx.fill();
    ctx.beginPath();
    for (let n = 0; n <= 220; n++) {
      const v = -5 + 10 * n / 220;
      if (n === 0) ctx.moveTo(x(v), h(noisyDensity(v)));
      else ctx.lineTo(x(v), h(noisyDensity(v)));
    }
    ctx.strokeStyle = '#20383e'; ctx.lineWidth = 2.8; ctx.stroke();
    for (const [center, color] of [[-1, '#a44b2c'], [1, '#587c9c']]) {
      ctx.beginPath();
      for (let n=0;n<=220;n++) {
        const v=-5+10*n/220;
        const density=gaussianWeight((v-center)/2)/(2*Math.sqrt(2*Math.PI));
        if (n===0) ctx.moveTo(x(v),h(density)); else ctx.lineTo(x(v),h(density));
      }
      ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.stroke();
      const density=gaussianWeight((y-center)/2)/(2*Math.sqrt(2*Math.PI));
      ctx.beginPath();ctx.arc(x(y),h(density),3.6,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
    }

    ctx.fillStyle = '#435954'; ctx.textAlign = 'center';
    for (const mark of [-4, -2, 0, 2, 4]) ctx.fillText(String(mark).replace('-', '−'), x(mark), bottom + 15);
    ctx.fillText('Noisy height y', (left + right) / 2, height - 3);
    ctx.textAlign = 'left'; ctx.fillText('Density', left, 15);
    const x0 = x(y), y0 = h(noisyDensity(y));
    if (Math.abs(score) > 1e-9) {
      const target = y + Math.sign(score) * Math.min(0.85, Math.abs(y));
      const x1 = x(target), y1 = h(noisyDensity(target));
      const angle = Math.atan2(y1 - y0, x1 - x0);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.strokeStyle = '#aa4b28'; ctx.lineWidth = 2.7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - 8 * Math.cos(angle - .55), y1 - 8 * Math.sin(angle - .55));
      ctx.lineTo(x1 - 8 * Math.cos(angle + .55), y1 - 8 * Math.sin(angle + .55));
      ctx.closePath(); ctx.fillStyle = '#aa4b28'; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(x0, y0, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#aa4b28'; ctx.fill(); ctx.strokeStyle = '#fffef9'; ctx.lineWidth = 1.5; ctx.stroke();
    canvas.setAttribute('aria-label', 'Noisy density at y ' + y + '. ' + (score > 0 ? 'Rises to the right.' : score < 0 ? 'Rises to the left.' : 'Zero slope at the centre.'));
  }
  function updateScore() {
    const y = Number(observed.value);
    const epsLow = (y + 1) / 2, epsHigh = (y - 1) / 2;
    const a = gaussianWeight(epsLow), b = gaussianWeight(epsHigh);
    const weight = a / (a + b);
    const averageNoise = weight * epsLow + (1 - weight) * epsHigh;
    const score = -averageNoise / 2;
    byId('y-out').value = format(y, 2);
    observed.setAttribute('aria-valuetext', 'observed height ' + y);
    const densityLow=a/(2*Math.sqrt(2*Math.PI)), densityHigh=b/(2*Math.sqrt(2*Math.PI));
    byId('density-low').textContent=format(densityLow,4);
    byId('density-high').textContent=format(densityHigh,4);
    byId('weight-calculation').textContent='For −1, weight = '+format(densityLow,4)+' / ('+format(densityLow,4)+' + '+format(densityHigh,4)+') ≈ '+(100*weight).toFixed(1)+'%.';
    const cleanMean=1-2*weight;
    byId('half-step').textContent='Weighted clean height '+format(cleanMean,3)+'. Halving σ gives ('+format(y,2)+' + ('+format(cleanMean,3)+')) / 2 ≈ '+format((y+cleanMean)/2,3)+'.';
    byId('eps-low').textContent = format(epsLow, 2);
    byId('eps-high').textContent = format(epsHigh, 2);
    byId('weight-low').textContent = (100 * weight).toFixed(1) + '%';
    byId('weight-high').textContent = (100 * (1 - weight)).toFixed(1) + '%';
    const direction = score > 0 ? 'uphill to the right' : score < 0 ? 'uphill to the left' : 'zero slope at the centre';
    byId('score-explanation').textContent = 'Estimated noise ' + format(averageNoise, 3)
      + ' · score ' + signed(score, 3) + ' · ' + direction + '.';
    const height = String(y).replace('-', '−');
    byId('next-explanation').textContent = 'At y = ' + height + ', lowering σ from 2 to 1 gives '
      + height + ' − (2 − 1) × (' + format(averageNoise, 3) + ') ≈ ' + format(y - averageNoise, 3) + '.';
    drawDensity(y, score);
  }
  if (ctx) {
    byId('score-poster').hidden = true;
    canvas.hidden = false;
  }
  observed.disabled = false;
  observed.addEventListener('input', updateScore);
  updateScore();
  if ('ResizeObserver' in window) new ResizeObserver(updateScore).observe(canvas);
  else window.addEventListener('resize', updateScore);

  const neighbor=byId('neighbor');
  function updateNeighbor() {
    const value=Number(neighbor.value);
    const upper=1/(1+Math.exp(-2*value));
    const next=(2*upper-1)/2;
    byId('neighbor-value').value=signed(value,1);
    byId('neighbor-weights').textContent='U gets '+(upper*100).toFixed(1)+'% weight and L gets '+((1-upper)*100).toFixed(1)+'%.';
    byId('neighbor-step').textContent='Waypoint 4 moves from 0 to '+signed(next,3)+' when σ falls to 0.5.';
  }
  neighbor.addEventListener('input',updateNeighbor);updateNeighbor();

  document.querySelector('.embed-controls').hidden = false;
  byId('load-lab').addEventListener('click', () => {
    const select = byId('lab-start');
    const frame = document.createElement('iframe');
    frame.title = 'Interactive diffusion lab — ' + select.selectedOptions[0].textContent;
    frame.src = 'lab.html?slide=' + encodeURIComponent(select.value);
    frame.allowFullscreen = true;
    byId('embed-frame').replaceChildren(frame);
  });

  if ('IntersectionObserver' in window) {
    const links = Array.from(document.querySelectorAll('.contents a')).filter(a => a.hash && document.getElementById(a.hash.slice(1)));
    const active = new Map();
    const tracker = new IntersectionObserver(entries => {
      for (const entry of entries) active.set(entry.target.id, entry.isIntersecting);
      const first = links.find(a => active.get(a.hash.slice(1)));
      if (!first) return;
      for (const a of links) {
        if (a === first) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      }
    }, {rootMargin: '-8% 0px -50% 0px'});
    for (const a of links) tracker.observe(document.getElementById(a.hash.slice(1)));
  }
})();
