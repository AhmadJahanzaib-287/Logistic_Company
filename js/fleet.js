(() => {
  'use strict';
  document.querySelectorAll('.fleet-card').forEach((card, index) => {
    card.style.setProperty('--reveal-delay', `${index * 90}ms`);
  });
})();
