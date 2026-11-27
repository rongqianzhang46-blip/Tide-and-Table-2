<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    abort_page(405, 'Please use the delete confirmation form.');
}
$id = food_id();
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    try {
        $query = database()->prepare('UPDATE foods SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL');
        $query->execute([$id]);
        if ($query->rowCount() !== 1) {
            abort_page(404, 'This food item is no longer available.');
        }
        $_SESSION['flash'] = 'Food item deleted from the menu. Reload the website to see your changes.';
        redirect('index.php');
    } catch (Throwable $error) {
        error_log('Tide admin delete food: ' . $error->getMessage());
        abort_page(503, 'The food item could not be deleted. Please try again later.');
    }
}
try {
    $food = find_food($id);
} catch (OutOfBoundsException $error) {
    abort_page(404, $error->getMessage());
} catch (Throwable $error) {
    error_log('Tide admin delete confirmation: ' . $error->getMessage());
    abort_page(503, 'The food item is temporarily unavailable. Please try again later.');
}
page_header('Delete food');
?>
<section class="panel confirmation-panel"><span class="eyebrow">ONE LAST CHECK</span><h1>Delete this food item?</h1><img class="confirmation-photo" src="../<?= e($food['image_path']) ?>" alt="<?= e($food['name']) ?>" width="400" height="250"><h2><?= e($food['name']) ?></h2><p>This item will be removed from the menu and meal wheel.</p><form action="delete.php" method="post"><?php csrf_input(); ?><input type="hidden" name="id" value="<?= $id ?>"><div class="form-actions"><button class="button danger" type="submit">Yes, delete food</button><a class="button secondary" href="index.php">Cancel</a></div></form></section>
<?php page_footer(); ?>
