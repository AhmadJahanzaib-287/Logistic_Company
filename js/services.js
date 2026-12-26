(() => {
  'use strict';
  const pageRows = document.querySelectorAll('.service-row');
  pageRows.forEach((row, index) => row.style.setProperty('--reveal-delay', `${index * 80}ms`));
})();
