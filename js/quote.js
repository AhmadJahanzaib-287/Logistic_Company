(() => {
  'use strict';
  const weight = document.querySelector('#q-weight');
  if (weight) weight.addEventListener('input', () => {
    if (weight.value && Number(weight.value) <= 0) weight.setCustomValidity('Weight must be greater than zero');
    else weight.setCustomValidity('');
  });
})();
