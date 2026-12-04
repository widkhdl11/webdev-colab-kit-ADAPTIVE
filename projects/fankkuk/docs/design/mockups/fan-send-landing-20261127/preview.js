const zoom = document.querySelector('#zoom');
const zoomArt = document.querySelector('#zoom-art');
const zoomTitle = document.querySelector('#zoom-title');
const labels = { first: '선물함 만들기 버튼의 위치', second: '팬이 주소를 입력하는 신청 모달', third: '마감 후 상자 선택 페이지' };
document.querySelectorAll('[data-scene]').forEach((button) => {
  button.addEventListener('click', () => {
    const scene = button.dataset.scene;
    zoomArt.className = `screen-art ${scene}`;
    zoomTitle.textContent = labels[scene];
    zoomArt.querySelector('img').alt = labels[scene];
    zoom.showModal();
  });
});
document.querySelectorAll('[data-create]').forEach((button) => button.addEventListener('click', () => document.querySelector('#create').showModal()));
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => document.getElementById(button.dataset.close).close()));
document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } }));
