Tide & Table — Phase II
目前階段：20 道動態餐點、管理員管理、訪客訂餐與 Ocean Reviews

1. 本機執行環境
   Apache: MAMP, Port 8890
   PHP: 8.3.36
   PHP 執行檔: /Applications/MAMP/bin/php/php8.3.36/bin/php
   MySQL Server: 8.0.46, Port 8891
   MySQL Client: /Applications/MAMP/Library/bin/mysql80/bin/mysql
   Database Host: 127.0.0.1
   Database Name: tide_and_table
   Database Username: root
   Database Password: root（已確認；專題本機測試用途）
   Document Root: /Users/zhangrongxi/Desktop/Tide-and-Table-2
   不需另外安裝 PHP / MySQL，也不需更動目前的 Port。

2. 啟動與資料庫匯入
   本機已完成資料庫及管理員遷移，不需再次匯入。
   啟動 MAMP 的 Apache 與 MySQL 後即可使用網站。
   全新環境：在 phpMyAdmin 匯入 database.sql，建立完整結構、目前完整的 20 道餐點
   與測試管理員。phpMyAdmin: http://localhost:8890/phpMyAdmin/
   若只需升級上一階段現有 foods 資料表，可匯入 database-admin.sql。
   此遷移建立 admins 與 foods.deleted_at，不會刪除任何既有餐點。
   升級餐點管理階段至訂餐階段：匯入 database-orders.sql（本機已完成）。
   升級至評價系統：先備份，再匯入 review_system_migration.sql（本機已完成）。
   全新安裝只需完整 database.sql，已包含三張評價資料表，不含假評論。
   重複匯入不覆寫既有管理員密碼或相同 ID 的餐點內容。
   調整連線：config/database.php，或設定 TIDE_DB_HOST、TIDE_DB_PORT、
   TIDE_DB_NAME、TIDE_DB_USER、TIDE_DB_PASSWORD 環境變數。
   images/uploads/ 必須允許 Apache 執行使用者寫入，並保留其中的 .htaccess。
   本機 Apache 使用目前使用者執行，且支援此目錄的 .htaccess。

3. 網址與管理員帳號
   首頁: http://localhost:8890/index.html
   購物車與結帳: http://localhost:8890/cart.html
   訂單管理: http://localhost:8890/admin/orders.php
   評論管理: http://localhost:8890/admin/reviews.php
   評價頁: http://localhost:8890/review.html（需使用訂單專屬連結中的 Token）
   公開餐點 API: http://localhost:8890/api/foods.php
   管理員登入: http://localhost:8890/admin/login.php
   管理員後台: http://localhost:8890/admin/index.php
   Username: president
   Password: dsz524
   此為專題測試帳密；MySQL root 帳密與網站管理員帳密是不同用途。
   所有網站功能需透過 Apache；不可只用 Finder 雙擊 index.html。

4. 管理員操作
   a. 在登入頁輸入上述測試帳密，按 Log in。
   b. Dashboard 顯示目前餐點總數，以及所有未刪除餐點的完整內容與照片。
   c. Add new food：填寫 Food Name、Description、Category、Price、Note。
      Note 可留白。Category 可選取既有分類，或直接輸入新分類（不可使用 All）。
      選擇 Upload Photo，支援 JPEG、PNG、WebP，上限 8 MB、40MP、單邊 12000px。
      按 Save food 後圖片自動儲存，image_path 自動寫入 MySQL。
      表單的 Image Path 為唯讀顯示，不需也不能手動填寫。
   d. Edit：先帶出原有所有欄位，包含 note 與目前圖片路徑。
      未選新圖片則保留舊圖；選擇 Replace Photo 後自動使用新路徑。
      修改照片不會刪除原始照片。
   e. Delete：先進入確認頁；Cancel 不會刪除，Yes, delete food 才會執行。
      刪除以 deleted_at 封存，餐點會從後台、公開 API、首頁與寶箱中排除。
      資料及照片保留，日後訂單可繼續引用原本餐點 ID。
      後台目前沒有還原操作；重複匯入 SQL 也不會取消封存。
   f. 每次新增、修改、刪除後，重新整理首頁即可看到最新資料、分類與分頁。
      每頁最多 6 道，20 道時為 6 / 6 / 6 / 2，不需修改 HTML 或 JavaScript。
   g. Log out 會以 POST 登出並清除管理員 Session。
      閒置超過 30 分鐘或登入超過 8 小時，需重新登入。
      連續登入失敗 5 次會暫停登入約 1 分鐘。

5. 安全措施
   密碼使用 password_hash / password_verify；登入成功重新產生 Session ID。
   Session Cookie 使用 HttpOnly、SameSite=Strict；HTTPS 時另啟用 Secure。
   每個管理操作均由 PHP 重新確認登入狀態，所有寫入操作都驗證 CSRF。
   餐點新增、修改、刪除都使用 prepared statements 與伺服器端驗證。
   上傳檢查實際 MIME、檔案大小與圖片尺寸，並以 GD 重新編碼及產生隨機檔名。
   不接受用表單指定 image_path，照片資料夾亦禁止執行腳本。
   文字輸出跳脫 HTML，後台使用 CSP 與禁止嵌入 iframe 標頭。

6. 驗收與自動測試
   目前為 20 道完整餐點，分頁為 6 / 6 / 6 / 2；分類依資料庫內容產生。
   不會自動增加或替換使用者已完成的餐點。
   請再檢查圖片放大、寶箱推薦、Add to Cart / Try Again、OCEAN10 彩蛋與複製。
   使用 Chrome DevTools 確認 375、1024、1366px 的前台與後台畫面。
   Node.js 18+（只供自動測試；網站本身不需要 Node.js）：
   node --check script.js
   node --check admin/admin.js
   node --test --test-concurrency=1 tests/*.test.cjs
   管理員與訂單測試會建立臨時餐點／訂單，結束後清除測試資料與照片。
   清理程式只允許 CLI 執行，只針對該次隨機測試標記與無引用的測試照片。
   若調整測試帳密，請設定 TIDE_ADMIN_USER、TIDE_ADMIN_PASSWORD。
   其他環境可設定 TIDE_TEST_URL、TIDE_PHP。

7. 實際測試結果（2026/11/24）
   自動測試 11 / 11 通過（HTTP 整合、購物車狀態與模擬 DOM 操作）。
   - 原有餐點管理、登入登出、權限、CSRF、照片上傳與安全文字顯示通過。
   - 公開 API 與目前 20 道餐點照片正常；快取設定與程式版本正常。
   - 購物車跨頁保存數量、數量限制、移除與完成訂單後清空通過。
   - 模擬 DOM：結帳摘要、送單失敗保留購物車、重試使用相同識別碼通過。
   - 訪客無須管理員帳號；PHP 核算價格、折扣、運費，忽略客戶端偽造金額。
   - 數量、優惠碼、聯絡資料、缺少餐點與 CSRF 驗證通過。
   - 訂單與明細確實寫入 MySQL；重試不重複建立；不同訪客無法讀取他人訂單。
   - 管理員 Orders 頁可查看訂單與明細，未登入者不能存取。
   - 測試完成後，測試訂單／餐點／照片清除，20 道正式餐點保留。
   PHP 與 JavaScript 語法檢查通過。
   Browser 工具連線仍有環境錯誤，真實瀏覽器視覺、動畫與 375/1024/1366px
   尚未實測；模擬 DOM 不代表已完成視覺驗收。

8. 購物車與免登入訂餐操作
   a. 首頁每道餐點按 Add to Cart，右下角 Cart 顯示總份數。
   b. 開啟 Cart，使用 + / − 調整數量，Remove 移除；每道最多 99 份。
   c. 填寫 Full Name、Phone Number、Delivery Address，可填 Order Notes。
   d. 可選填 OCEAN10，享餐點小計 10% OFF，由 PHP 驗證。
   e. 按 Review order，伺服器讀取目前價格並顯示完整摘要；確認後按 Place order。
   f. 成功後顯示 TT- 開頭訂單編號、訂單明細與總金額，才扣除已下單購物車項目。
      送單失敗不會清空，可重試相同訂單識別碼，避免網路問題導致重複訂單。
      若餐點或價格在確認期間改變，必須重新 Review order。
   g. 運費為 NT$40；折扣前餐點小計超過 NT$500 免運（恰好 NT$500 仍收運費）。
      可在 config/ordering.php 調整規則；若調整也需更新首頁運費說明。
   h. 管理員登入後，按 Orders 查看訂單。這是虛擬餐廳，不收款或派送真實外送。
   i. 購物車只在 localStorage 儲存餐點 ID／數量，不儲存姓名、電話、地址。
      瀏覽器禁止儲存時會顯示限制提示，無法跨頁保留購物車。
   j. api/checkout.php 提供訪客 Session、CSRF 與金額摘要；api/orders.php 建立訂單。
      訂單使用交易一併寫入 orders／order_items，明細保存下單當時名稱與單價。
      request_key 的唯一鍵避免重複訂單；訂單資料只提供原訪客重試與登入管理員。

9. 首頁資料更新與快取
   index.html 使用帶版本的 script.js URL，避免沿用 Phase I 的靜態餐點程式。
   專案根目錄 .htaccess 讓 HTML / JavaScript / CSS 每次使用前重新驗證快取。
   複製或壓縮專案時請保留根目錄及 images/uploads/ 的 .htaccess。
   All 的數量載入前顯示 …，之後以 API 的真實餐點總數更新。
   若舊分頁仍顯示 10，可直接開啟：
   http://localhost:8890/index.html?v=20261124-menu-sync-1#menu
   目前 20 道餐點都會保留，測試不會移除任何正式餐點。

10. 最終驗收仍需進行
   Chrome 實際畫面與三種尺寸、動畫、剪貼簿複製、實際操作結帳的人工確認。
   整理來源 ZIP、英文簡報 PDF（4:3）、示範影片及小組資料。

11. Ocean Reviews 評價系統（2026/11/26）
   八項功能：SVG 海星 1–5 分、文字評論、快速標籤、平均評分與數量、
   Ocean Favorites、Top Rated / Most Reviewed 排序、Verified Order 與評論管理。
   所有公開文字為英文，資料實際存入 PHP / MySQL。

   顧客流程：
   a. 正常下單後，在確認畫面保存 View order & review 的私密連結，或按 Copy private link。
   b. 連結使用 review.html#token=...，原始 Token 不硬編碼、不放公開餐點 API，
      不儲存在 localStorage，也不隨頁面路徑傳入一般 HTTP 存取紀錄。
   c. 訂單還是 Received 時只顯示狀態，不提供表單；Cancelled 訂單不可評價。
   d. 管理員將訂單設為 Completed 後，重新開啟連結，才可評價已購買的餐點。
   e. 星級必填；暱稱可留白（Anonymous Ocean Guest）；文字可留白，最多 500 字元；
      快速標籤可選 0–5 個。選取海星可用滑鼠、觸控或原生單選按鈕鍵盤操作。
   f. 一筆訂單的每種餐點限一則評價，買多份仍限一則；不同訂單可分別評價。
      隱藏、刪除或更換 Token 都不會讓同一訂單重新評價相同餐點。
   g. 失敗時保留輸入，成功後顯示 Thank you for sharing a little wave of feedback!
      請保存連結；沒有會員帳號，無法只靠訂單編號取回私人評價權限。

   管理員流程：
   a. Orders → View details → Status 選 Completed / Cancelled / Received → Update status。
      原本兩筆訂單保持 Received，系統不會自動視為已完成。
   b. 若是舊訂單或顧客遺失連結，先核對顧客，再在該筆訂單按
      Create / replace private link。此動作會使舊連結失效。
      新連結只在明確操作後顯示一次，不會列在一般訂單／評論管理列表。
   c. Reviews 提供 Total / Published / Hidden / Overall Average、搜尋及餐點／星級／狀態篩選。
   d. View 查看完整評論；Hide 隱藏；Restore 恢復 Hidden；Delete 先開確認視窗。
      Deleted 是軟刪除，保留原始文字、評分及唯一限制；管理員不能修改顧客內容。
   e. 訂單改為 Cancelled，該訂單的評論不再公開或計入評分；改回 Completed 後，
      只有 Published 狀態的評論會恢復計入。Hidden / Deleted 不會自動恢復。

   顯示規則：
   - 沒有評價時顯示 No reviews yet，average_rating=null、review_count=0。
   - 顯示平均值至 1 位小數；排序使用未四捨五入的評分總和／數量比例。
   - 排行榜至少 3 則有效公開評論才入選，取前 3 名；不足時不補造資料。
   - 同分依評價數量，再依餐點 ID；下架餐點不會出現在公開菜單或排行榜。
   - 菜單先分類與排序再每頁 6 道；切換分類或排序回第 1 頁。
   - 評論視窗每頁 5 則，支援最新／最高／最低排序與 1–5 分分布。
   - 從後台回到首頁分頁會重新取得統計，保留原本寶箱本次推薦結果。

   資料表與安全性：
   - reviews：UNIQUE(order_id,food_id)、評分 CHECK、Published / Hidden / Deleted。
   - review_tags：PRIMARY KEY(review_id,tag)，防止重複標籤。
   - order_review_tokens：安全隨機 Token 的 SHA-256 雜湊，每訂單一組；不改既有 orders 欄位。
   - 提交時重新驗證 Token、Completed 狀態及購買紀錄，並使用交易與資料庫唯一限制。
   - 公開平均評分與數量以聚合查詢一次載入，沒有逐張餐點卡片的 N+1 請求。
   - 評分、暱稱、字數、標籤均由 PHP 驗證；HTML 跳脫，CSRF 防護沿用訪客／管理員 Session。
   - 每個有效 Token 每分鐘最多 20 次提交嘗試，換瀏覽器 Session 也不能繞過。
   - 評價頁與評價回應不公開下單姓名、電話、地址或管理員／資料庫密碼。

   備份與更新：
   - 修改前已使用 MAMP mysqldump 備份完整資料庫，另備份全部專案檔案。
   - 本次私人備份位於 /private/tmp/tide-table-before-reviews-20261126-8f12o9ht/。
     這是系統暫存位置；需要長期保留時請複製至自己的備份位置，不要放進繳交 ZIP。
   - 遷移只新增三張表，不 DROP、不清空資料；可重複匯入。
   - database.sql 包含完整結構與原本 20 道餐點、測試管理員，不夾帶顧客私人訂單或假評論。

12. Ocean Reviews 驗收
   執行 node --test --test-concurrency=1 tests/*.test.cjs。
   評價測試只建立隨機標記的臨時餐點／訂單／評論，finally 會清除相關資料。
   tests/review-fixture.php 僅允許 CLI 操作，限制精確測試標記，不可經網頁執行。
   HTTP 測試涵蓋：未下單、未完成、取消、未購買、重複提交、同時提交、
   無效 Token、Token 雜湊、補發撤銷舊連結、字數、標籤、公開隱私、請求限制、
   平均／數量／分布／排行榜門檻／排序分頁，以及隱藏／恢復／刪除與原有功能。
   模擬 DOM 測試涵蓋：海星預覽／選取、必填、標籤上限、字數、失敗保留輸入、
   排行榜按鈕、評論視窗、分類＋排序＋分頁及寶箱結果跳頁。
   模擬 DOM 不是真實瀏覽器，不代表已通過視覺與原生鍵盤行為驗收。
   Browser 工具連線仍發生環境錯誤，375 / 1024 / 1366px 真實畫面、
   原生方向鍵選星、觸控、動畫、剪貼簿與跨瀏覽器視覺仍待實測。

13. 本次完成與測試結果（2026/11/26）
   完整測試：26 / 26 通過，0 失敗。
   包含 PHP / HTTP 整合、資料庫驗證與模擬 DOM 操作；所有 PHP / JavaScript 語法檢查通過。
   已實測：評價資格、無效 Token、雜湊儲存、匿名預設值、500 字元、標籤驗證、
   同時提交、每單每餐唯一限制、分布／平均／排行門檻、評論排序分頁、
   隱藏／恢復／軟刪除、取消訂單後排除統計、下架餐點排除排行、
   管理員補發連結與撤銷舊 Token、持續性限流、隱私及原有下單／管理功能。
   模擬操作已驗證：必填評分、海星預覽、標籤上限、字數、失敗保留輸入、
   評論視窗、排行榜按鈕，以及分類＋排序＋分頁與寶箱結果卡片。
   正式資料校驗：20 道餐點、1 個管理員、2 筆訂單及 4 筆明細逐列與備份一致。
   原有兩筆訂單仍為 Received；未自動完成，也未替顧客建立評論。
   測試後 reviews / review_tags / order_review_tokens 都為 0 筆，沒有殘留假評論或測試連結。
   完整 database.sql 與 review_system_migration.sql 已測試可重複匯入。
   全新獨立環境匯入，以及第 12 節列出的真實瀏覽器視覺／操作項目尚未實測。

14. Service Center 統一入口
   網站首頁維持 http://localhost:8890/index.html。
   其他四個功能現在可從同一個頁面使用：
   http://localhost:8890/admin/center.php
   - Cart：免登入購物車與結帳。
   - Admin Login：使用原有 president / dsz524 登入。
     登入後此分頁顯示 Admin，可繼續使用餐點管理。
   - Orders：訂單查看、狀態管理及私人評價連結；需登入。
   - Reviews：評論搜尋、篩選、隱藏、恢復與刪除；需登入。
   點選尚未授權的分頁會先前往登入，成功後回到原本選擇的分頁。
   Log out 後管理分頁立即恢復保護，Cart 仍可繼續使用。
   四個分頁沿用原有 PHP 功能與 Session，不使用 iframe，也不更動資料庫結構。
   原本網址保留相容性，首頁與評價頁的 Cart 已連到新的統一入口。
   管理員 CSRF、圖片上傳、訂單狀態及評論管理表單均留在功能中心內操作。
   新增 tests/center.test.cjs 與整合購物車路徑測試，可用第 12 節命令一併執行。
   本次程式備份：/private/tmp/tide-table-before-center-2v44__6d/source.tar.gz。

15. 管理員登入頁簡化
   admin/center.php 預設顯示登入表單。未登入時不顯示 Cart / Admin / Orders / Reviews 分頁。
   成功登入後才顯示功能分頁，登出後回到只有登入表單的介面。
   顧客仍可從首頁的 Cart 或 admin/center.php?tab=cart 免登入結帳。

16. Ocean Mystery Box（2026/11/27）
   入口：http://localhost:8890/index.html#ocean-mystery-box
   原 Meal wheel 已替換為 Ocean Mystery Box；其他首頁區塊與頁面設計保留。
   點擊寶箱或 Open Mystery Box，會搖晃、開啟、顯示光芒與氣泡，再顯示餐點卡片。
   卡片包含照片、名稱、價格、介紹、Add to Cart 與 Try Again。
   Try Again 先關閉寶箱，再發起下一次抽選。動畫及網路請求期間禁止重複操作。

   PHP 與資料同步：
   api/mystery-box.php 使用現有訪客 Session / CSRF；GET 提供數量與啟動資訊，POST 抽選。
   config/mystery.php 每次開啟都查詢 MySQL foods.deleted_at IS NULL 的可供應餐點。
   以一致的讀取快照、random_int(0,N-1) 與排序後的資料列索引確保每道等機率。
   沒有 10 / 20 道上限，也不使用前端固定餐點或餐點標籤清單。
   管理員新增、修改、下架餐點後，下一次開啟會自動讀取最新內容。
   空菜單會顯示英文提示並停用開啟按鈕；Refresh availability 可重新檢查。
   讀取失敗可重試；同一 Session 最後一次開啟的 request_key 重試會回傳同一結果。
   不新增或修改資料庫結構，也不修改任何正式餐點或訂單。

   隱藏獎勵：
   伺服器另外以 random_int(1,100) <= 5 判定，剛好 5% 機率。
   中獎時顯示金色光芒、特殊光束動畫、You Found a Hidden Treasure!、優惠碼及 Copy Code。
   使用既有 OCEAN10，餐點小計九折，由 PHP 結帳驗證；不疊加折扣，免運規則維持原設定。
   config/ordering.php 的共享優惠碼常數同時供抽選與結帳使用。
   原本貝殼彩蛋及複製功能完整保留。

   新增檔案：mystery-box.js、mystery-box.css、api/mystery-box.php、config/mystery.php。
   修改：index.html、script.js、style.css、config/ordering.php、readme.txt。
   原轉盤繪製、固定標籤、瀏覽器選餐、旋轉狀態、結果對話框及相關 CSS 已移除。
   滑鼠滾輪的 wheel 事件是原有導覽功能，仍保留。
   已逐條比對：style.css 中非轉盤的選擇器、宣告及套用順序均與備份一致。

   測試：node --test --test-concurrency=1 tests/*.test.cjs
   tests/mystery-service.php 使用連線專屬 TEMPORARY TABLE 隔離測試，不會變更正式 foods。
   驗證 0 / 1 / 41 道餐點、每一個可選索引、動態新增修改下架、100 個獎勵邊界中的 5 次中獎、
   資料庫讀取錯誤的交易回復、CSRF、重試結果一致與實際結帳折扣。
   模擬 DOM 驗證開箱順序、鎖定重複點擊、加購物車、再抽一次、金色獎勵、複製、空菜單及錯誤重試。
   響應式針對 375 / 1024 / 1366px 設定版面，提供 prefers-reduced-motion 無動畫模式。
   Browser 工具仍無法連線，因此真實瀏覽器三種尺寸的畫面、動畫流暢度、觸控與剪貼簿尚未實測。
   不會將模擬 DOM 測試視為實際瀏覽器視覺驗收。
   本次原始程式備份：/private/tmp/tide-table-before-mystery-eqgaorj9/source.tar.gz。

   本次完整回歸測試：35 / 35 通過（HTTP、PHP 服務與模擬 DOM）。
   PHP / JavaScript 語法檢查通過；正式資料表逐列校驗與開發前一致。
   視覺與真實裝置驗收仍依本節所列限制，尚未標示完成。
