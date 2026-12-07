Tide & Table — Phase II
======================
海洋主題虛擬餐廳網站，提供動態菜單、免登入訂餐、隨機餐點推薦、顧客評價與管理員後台。
使用 PHP / MySQL 儲存餐點、訂單與評論，介面支援桌面、平板及手機。
本專案為模擬訂餐系統，不提供實際付款或外送服務。

主要功能
--------
- 動態菜單：20 道種子餐點，支援分類、評分排序、分頁及照片放大。
- 購物車與結帳：調整數量、套用優惠碼、確認訂單與查看明細。
- Ocean Mystery Box：隨機推薦餐點，並有機會取得隱藏優惠碼。
- Ocean Reviews：完成訂單後可評分及留言，提供評論統計與人氣排行榜。
- 管理員後台：管理餐點、更新訂單狀態，以及搜尋與管理評論。

使用技術
--------
- 前端：HTML、CSS、JavaScript
- 後端：PHP、MySQL
- 執行環境：Docker Compose、PHP 8.3 / Apache、MySQL 8.0

安裝與啟動
----------
需求：Docker Engine 與 Docker Compose v2。
在專案根目錄執行以下步驟：

1. 若尚未建立 .env，先複製環境設定範本：
   cp .env.example .env

2. 編輯 .env，為以下欄位設定不同的本機密碼：
   TIDE_DB_PASSWORD
   TIDE_MYSQL_ROOT_PASSWORD
   請勿將 .env 提交到版本控制。

3. 建置並啟動服務：
   docker compose up --build -d

4. 確認服務狀態：
   docker compose ps
   等待 db 顯示 healthy 後，開啟 http://localhost:8080/。

首次建立資料庫時會自動匯入 database.sql，包含資料表、20 道餐點與測試管理員。
如需更換網站連接埠，可修改 .env 的 WEB_PORT，預設為 8080。

常用命令：
  查看紀錄    docker compose logs -f web db
  停止服務    docker compose down
  重新啟動    docker compose up -d
  更新程式    docker compose up --build -d

資料庫與上傳圖片保存在 Docker volumes，停止服務後仍會保留。
docker compose down -v 會永久刪除這些資料，僅在確定重置時使用。

使用方式
--------
網站入口：
  首頁／菜單    http://localhost:8080/index.html
  購物車        http://localhost:8080/cart.html
  管理員後台    http://localhost:8080/admin/center.php

本機測試管理員：
  帳號：president
  密碼：dsz524
  若資料庫已變更帳密，請使用變更後的帳密。

顧客可從菜單加入餐點，進入購物車填寫聯絡資料，確認摘要後送出訂單。
優惠碼 OCEAN10 可享餐點小計九折；運費 NT$40，折扣前餐點小計超過 NT$500 免運。
下單後請保存 View order & review 私密連結，待管理員將訂單設為 Completed 後即可評價。

管理員登入後，可使用 Dashboard 管理餐點、Orders 管理訂單，
以及 Reviews 搜尋、隱藏、恢復或刪除評論。

專案結構
--------
  index.html          首頁與菜單
  script.js           首頁互動
  style.css           共用樣式
  cart.html / cart.js  購物車與結帳
  review.html         私人評價頁
  reviews.js          評論與排行榜
  mystery-box.js      隨機餐點推薦
  admin/              管理員後台
  api/                PHP API
  config/             資料庫連線與訂餐規則
  images/             網站圖片與餐點照片
  tests/              自動測試
  database.sql        資料庫結構與種子資料
  .env.example        環境變數範本
  compose.yaml        Docker Compose 設定
  Dockerfile          PHP / Apache 容器設定
