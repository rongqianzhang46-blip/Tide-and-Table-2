<?php
declare(strict_types=1);
require __DIR__ . '/../config/database.php';
$fixtures=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);
$pdo=database();
// Only this connection sees this table. Production foods is never written by this test.
$pdo->exec('CREATE TEMPORARY TABLE foods (id INT PRIMARY KEY,name VARCHAR(200),description TEXT,note TEXT,price DECIMAL(10,2),category VARCHAR(100),image_path VARCHAR(255))');
$insert=$pdo->prepare('INSERT INTO foods VALUES (?,?,?,?,?,?,?)');
foreach($fixtures as $row)$insert->execute([$row['id'],$row['name'],'Old introduction','Old student note','13.00','Fixture','images/fixture.jpg']);
$insert->execute([999999,'Unrelated dish','Keep description','Keep note','17.00','Other','images/other.jpg']);
$statements=explode(';',file_get_contents(__DIR__.'/../menu_copy_update.sql'));
for($pass=0;$pass<2;$pass++)foreach($statements as $sql)if(trim($sql)!=='')$pdo->exec($sql);
$rows=$pdo->query('SELECT * FROM foods ORDER BY id')->fetchAll();
$pdo->exec("UPDATE foods SET name='Different user dish',description='Keep renamed description',note='Keep renamed note' WHERE id=1");
foreach($statements as $sql)if(trim($sql)!=='')$pdo->exec($sql);
$renamed=$pdo->query('SELECT description,note FROM foods WHERE id=1')->fetch();
echo json_encode(['rows'=>$rows,'renamed'=>$renamed],JSON_THROW_ON_ERROR);
