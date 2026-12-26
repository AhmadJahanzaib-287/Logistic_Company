(() => {
  'use strict';
  const steps = Array.from(document.querySelectorAll('.process-steps .step'));
  const animation = document.querySelector('#process-animation');
  const statusStep = document.querySelector('#process-status .process-status-step');
  const statusTitle = document.querySelector('#process-status strong');
  let active = 0;
  let timer = 0;

  const activate = (index) => {
    active = index;
    steps.forEach((step, i) => step.classList.toggle('is-active', i === index));
    if (animation) animation.dataset.phase = String(index + 1);
    if (statusStep) statusStep.textContent = `Step ${index + 1}`;
    if (statusTitle) statusTitle.textContent = steps[index]?.querySelector('h3')?.textContent || '';
  };

  steps.forEach((step, index) => {
    step.style.setProperty('--reveal-delay', `${index * 90}ms`);
    const button = step.querySelector('button');
    button?.addEventListener('click', () => {
      activate(index);
      window.clearInterval(timer);
      timer = window.setInterval(() => activate((active + 1) % steps.length), 4200);
    });
  });

  activate(0);
  timer = window.setInterval(() => activate((active + 1) % steps.length), 4200);
})();
