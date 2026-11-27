<?php
require_once __DIR__ . '/bootstrap.php';
require_admin();
require_once __DIR__ . '/uploads.php';
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    abort_page(405, 'Please use the food form.');
}
$editing = $_SERVER['REQUEST_METHOD'] === 'POST' ? array_key_exists('id', $_POST) : array_key_exists('id', $_GET);
$id = $editing ? food_id() : null;
$food = ['name' => '', 'description' => '', 'category' => '', 'price' => '', 'image_path' => '', 'note' => ''];
$errors = [];
try {
    if ($editing) {
        $food = find_food($id);
    }
    $categories = database()->query('SELECT DISTINCT category FROM foods WHERE deleted_at IS NULL ORDER BY category')->fetchAll(PDO::FETCH_COLUMN);
} catch (OutOfBoundsException $error) {
    abort_page(404, $error->getMessage());
} catch (Throwable $error) {
    error_log('Tide admin food form: ' . $error->getMessage());
    abort_page(503, 'The food item is temporarily unavailable. Please try again later.');
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    foreach (['name', 'description', 'category', 'price', 'note'] as $key) {
        $food[$key] = field($key);
    }
    foreach (['name' => 200, 'description' => 10000, 'category' => 100, 'note' => 5000] as $key => $limit) {
        if (($key !== 'note' && $food[$key] === '') || mb_strlen($food[$key]) > $limit) {
            $errors[] = ucfirst($key) . ($key === 'note' ? " must be at most {$limit} characters." : " is required and must be at most {$limit} characters.");
        }
    }
    if (strcasecmp($food['category'], 'All') === 0) {
        $errors[] = 'Please choose a category other than All.';
    }
    if (!preg_match('/^\d{1,8}(?:\.\d{1,2})?$/D', $food['price']) || (float) $food['price'] > 99999999.99) {
        $errors[] = 'Price must be a non-negative amount with at most two decimal places.';
    }
    if (!$errors) {
        $newImage = null;
        try {
            $newImage = store_food_image(!$editing);
            $pdo = database();
            $pdo->beginTransaction();
            $existing = $editing ? find_food($id, true) : null;
            $imagePath = $newImage ?? $existing['image_path'];
            $values = [$food['name'], $food['description'], $food['category'], $food['price'], $imagePath, $food['note']];
            if ($editing) {
                $values[] = $id;
                $pdo->prepare('UPDATE foods SET name=?, description=?, category=?, price=?, image_path=?, note=? WHERE id=? AND deleted_at IS NULL')->execute($values);
            } else {
                $pdo->prepare('INSERT INTO foods (name, description, category, price, image_path, note) VALUES (?, ?, ?, ?, ?, ?)')->execute($values);
            }
            $pdo->commit();
            $_SESSION['flash'] = $editing ? 'Food item updated. Reload the website to see your changes.' : 'Food item added. Reload the website to see your new dish.';
            redirect('index.php');
        } catch (Throwable $error) {
            if (database()->inTransaction()) {
                database()->rollBack();
            }
            remove_new_upload($newImage);
            if ($error instanceof InvalidArgumentException) {
                $errors[] = $error->getMessage();
            } elseif ($error instanceof OutOfBoundsException) {
                abort_page(404, $error->getMessage());
            } else {
                error_log('Tide admin save food: ' . $error->getMessage());
                $errors[] = 'The food item could not be saved. Please try again later.';
                http_response_code(503);
            }
        }
    }
    if ($errors && http_response_code() !== 503) {
        http_response_code(422);
    }
}
page_header($editing ? 'Edit food' : 'Add new food');
?>
<div class="page-heading"><div><span class="eyebrow">A FRESH FIND FOR YOUR MENU</span><h1><?= $editing ? 'Edit food' : 'Add new food' ?></h1><p class="muted">Every detail makes a delicious difference.</p></div><a class="back-link" href="index.php">← Back to dashboard</a></div>
<?php if ($errors): ?><div class="notice error" role="alert"><ul><?php foreach ($errors as $message): ?><li><?= e($message) ?></li><?php endforeach; ?></ul></div><?php endif; ?>
<form class="panel food-form" method="post" action="food.php" enctype="multipart/form-data"><?php csrf_input(); ?>
<?php if ($editing): ?><input type="hidden" name="id" value="<?= (int) $id ?>"><?php endif; ?>
<div class="food-form-fields"><label for="food-name">Food Name<input id="food-name" name="name" maxlength="200" value="<?= e($food['name']) ?>" required></label>
<div class="form-row"><label for="category">Category<input id="category" name="category" list="category-options" maxlength="100" value="<?= e($food['category']) ?>" required><small>Choose an existing category or type a new one.</small></label>
<label for="price">Price (NT$)<input id="price" name="price" type="number" min="0" max="99999999.99" step="0.01" value="<?= e($food['price']) ?>" required></label></div>
<datalist id="category-options"><?php foreach ($categories as $category): ?><option value="<?= e($category) ?>"></option><?php endforeach; ?></datalist>
<label for="description">Description<textarea id="description" name="description" rows="6" maxlength="10000" required><?= e($food['description']) ?></textarea></label>
<label for="note">Note <span class="muted">(optional)</span><textarea id="note" name="note" rows="3" maxlength="5000"><?= e($food['note']) ?></textarea></label></div>
<div class="food-form-photo"><label for="image"><?= $editing ? 'Replace Photo (optional)' : 'Upload Photo' ?><input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp" <?= $editing ? '' : 'required' ?>><small>JPEG, PNG, or WebP · Up to 8 MB.<?= $editing ? ' Leave blank to keep the current photo.' : '' ?></small></label>
<img id="image-preview" class="image-preview" src="<?= $food['image_path'] ? '../' . e($food['image_path']) : '../images/tide-mark.svg' ?>" alt="Food photo preview" width="600" height="450">
<label for="image-path">Image Path<input id="image-path" readonly value="<?= e($food['image_path']) ?>" placeholder="Assigned automatically after saving"><small>The photo is saved and its path is updated automatically.</small></label></div>
<div class="form-actions"><button class="button primary" type="submit">Save food ↗</button><a class="button secondary" href="index.php">Cancel</a></div></form>
<?php page_footer(); ?>
