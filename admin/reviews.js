'use strict';
const reviewDeleteDialog=document.getElementById('review-delete-dialog');
document.querySelectorAll('[data-delete-review]').forEach(button=>button.addEventListener('click',()=>{
  document.getElementById('delete-review-id').value=button.dataset.deleteReview;
  document.getElementById('delete-review-food').textContent=button.dataset.foodName;
  reviewDeleteDialog.showModal();
}));
document.getElementById('cancel-delete-review').addEventListener('click',()=>reviewDeleteDialog.close());
