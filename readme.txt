Tide & Table — Phase II
目前階段：20 道動態餐點、管理員管理、訪客訂餐與 Ocean Reviews

1. Docker Compose 本機啟動（不需 MAMP）
   需求：Docker Engine 與 Docker Compose v2。
   若尚未有 .env，執行 cp .env.example .env，再設定 TIDE_DB_PASSWORD 與
   TIDE_MYSQL_ROOT_PASSWORD 兩個不同且自行產生的本機密碼；勿將 .env 提交。
   本工作目錄已有未追蹤的本機 .env，可直接啟動；可自行替換其中的密碼。
   啟動：docker compose up --build -d
   狀態：docker compose ps
   服務紀錄：docker compose logs -f web db（Ctrl+C 只結束紀錄檢視）
   網站預設為 http://localhost:8080/；可在 .env 設定 WEB_PORT 更換主機連接埠。
   MySQL 僅在 Compose 內部網路提供服務，不會公開主機連接埠。

2. 初次資料初始化與資料持久性
   第一次建立 MySQL 資料目錄時，Compose 會自動匯入 database.sql，
   建立完整資料表、20 道種子餐點與原有測試管理員；不需手動匯入 SQL。
   可用 curl -fsS http://localhost:8080/api/foods.php 確認資料庫 API；
   成功時回傳 JSON。也可執行 docker compose ps 確認 web 為 running、db 為 healthy。
   其他網址：/cart.html、/review.html、/admin/center.php。
   專案已提供測試管理員帳號；其登入資料沿用本文件原有的測試帳號設定。
   MySQL 資料與後台上傳圖片分別保存在 mysql_data、uploaded_images Docker volumes；
   docker compose down 停止並移除容器，但會保留這些資料。
   停止：docker compose down。重新啟動：docker compose up -d。
   docker compose down -v 會永久刪除資料庫及上傳圖片，除非要重置資料，否則不要執行。
   若更新 PHP／網站程式，請重新執行 docker compose up --build -d。
   環境變數 TIDE_DB_HOST、TIDE_DB_PORT、TIDE_DB_NAME、TIDE_DB_USER、
   TIDE_DB_PASSWORD 可用於其他部署方式；本機上傳目錄由 Docker 持久化管理。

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

   2026/11/27 寶箱視覺修訂：
   修改 index.html、mystery-box.css、readme.txt。
   改為深海青綠箱身、香檳金邊框、鉚釘、珍珠鎖與貝殼內襯。
   開啟／關閉使用兩個完整 SVG 箱蓋造型與 2D 過場，移除造成箱蓋壓扁的 rotateX。
   插畫保留完整視野，只有粒子容器裁切；開啟及關閉插畫已個別渲染檢查。
   調整區塊留白、細線圓環、餐點卡片比例與標題焦點樣式；按鈕鍵盤焦點仍保留。
   CSS 版本雜湊已更新，避免載入舊樣式。抽選 API、購物車、優惠及資料庫均未修改。
   修訂後完整回歸測試 35 / 35 通過；SVG XML、重複 ID、樣式版本檢查通過。
   Browser 連線仍受環境錯誤阻擋，375 / 1024 / 1366px 整頁視覺及動畫尚未實機驗收。

   箱蓋顯示修正：改成單一、持續可見的 SVG 箱蓋，透過原生路徑切換開啟與關閉輪廓。
   移除兩個箱蓋之間的透明交替；箱緣置於箱蓋後方，避免遮蓋關閉輪廓。
   更新 index.html、mystery-box.css、mystery-box.js、tests/mystery-ui.test.cjs、readme.txt。
   互動測試包含首次開啟、關閉重抽與再次開啟時的實際 SVG 路徑驗證；3 / 3 通過。
   本機 Apache 首頁、資源及餐點 API 檢查 7 / 7 通過；真實瀏覽器視覺驗收仍未完成。

   寶箱分段揭曉：打開後先在箱子上方浮出抽中餐點名稱，停留約 1.7 秒，再顯示照片結果卡片。
   名稱與照片都使用同一份伺服器抽選結果；文字使用 textContent，預先載入照片。
   重抽及錯誤時清除預告；整個揭曉期間鎖定重複操作；減少動態效果設定會直接呈現結果。
   修改 index.html、mystery-box.js、mystery-box.css、tests/mystery-ui.test.cjs、readme.txt。

17. 餐點整頁分頁（2026/11/27）
   入口保留 index.html，例如：http://localhost:8890/index.html?page=2
   網址參數：page、category、q（亦接受 search）、sort。
   sort 支援 default / top_rated / most_reviewed；搜尋比對名稱、介紹、分類、note。
   現有餐點區沒有搜尋輸入框，本次不更改版面；搜尋條件可由網址帶入並保留。
   PHP 讀取 MySQL 可供應餐點後，先分類／搜尋／排序，再切分每頁最多 6 筆。
   現有正式可供應餐點 20 道，共 4 頁，最後一頁 2 道；不需要資料庫結構變更或匯入。
   超出末頁自動夾至最後有效頁，非法／負數頁碼回第 1 頁，沒有符合餐點時顯示空狀態。
   頁碼、Previous、Next 都使用完整文件導航；URL 保留分類、搜尋與排序，移除錨點。
   菜單換頁連結帶 #menu，載入後直接定位菜單；重新整理帶 page / #menu 的網址時回到頁首，
   並清除 #menu 錨點但保留頁碼與篩選。定位即時完成，沒有分頁滑動動畫。
   分類、排序切換沿用原本局部更新，改由 PHP 回傳第 1 頁，並同步網址供重新整理使用。
   過期的同時發出請求不會覆蓋最新選擇；評論更新也重新取得伺服器分頁順序。
   api/foods.php 沒有 page 參數時仍提供完整餐點清單，供既有購物車與其他功能使用。

   購物車：原有 localStorage 餐點 ID／數量保存不變，補上 tide-table-coupon-v1 優惠碼保存。
   前台換頁、重新整理與回到購物車可保留優惠碼；結帳仍由 PHP 驗證折扣，成功送出才清除。
   不將顧客姓名、電話、地址或私密評論連結存入 localStorage。
   瀏覽器封鎖儲存空間時沿用記憶體備援，跨文件保存仍需要瀏覽器允許 localStorage。
   分頁按鈕原有色系、大小與樣式保留，只允許頁碼過多時換行，避免窄螢幕溢出。

   新增：config/menu.php、tests/menu-pagination.test.cjs、tests/menu-ui.test.cjs。
   修改：api/foods.php、script.js、index.html、cart.js、style.css、cart.html、review.html、
         tests/cart-store.test.cjs、tests/review-ui.test.cjs、readme.txt。
   cart.html / review.html 只更新 cart.js 資源版本；原首頁分頁模擬測試移至 menu-ui.test.cjs。
   檢查 PHP／JavaScript 語法、部署資源版本；完整測試 40 / 40 通過：
     /usr/local/bin/node --test --test-concurrency=1 tests/*.test.cjs
   PHP 測試覆蓋 41 筆及動態增減、空結果、頁碼上下界、分類搜尋、未四捨五入的評分排序。
   HTTP 測試遍歷正式菜單全部分頁，確認無重複或遺漏，完整餐點 API 仍正常。
   模擬 DOM 驗證整頁導航網址、目前頁碼、箭頭停用、頁首 instant 行為、分類排序切換、
   購物車數量與優惠碼跨文件保存。既有後台、訂單、評論、寶箱回歸測試全部通過。
   Browser 連線仍受環境錯誤阻擋，375 / 1024 / 1366px 的實際瀏覽器視覺尚未驗收。

   手動驗收：
   1. 開啟 index.html?page=2，確認第 2 頁呈現第 7–12 筆。
   2. 在餐點區點任意頁碼或箭頭，確認整頁重新載入並定位到菜單；重新整理後應回到頁首。
   3. 選分類及排序後切頁，再重新整理，確認同一設定保留。
   4. 購物車加入餐點並輸入 OCEAN10，返回首頁切頁，再回購物車確認數量及優惠碼保留。
   5. 以 375 / 1024 / 1366px 分別操作，檢查分頁換行與畫面無水平溢出。

18. 加入購物車通知與浮動圖示（2026/11/27）
   首頁右下角入口改成海軍藍購物車 SVG 圖示，珊瑚色徽章顯示總份數。
   無障礙名稱與 title 也會同步數量，仍連到 admin/center.php?tab=cart。
   餐點列表、Ocean Favorites、Ocean Mystery Box 都由 TideCart.add(id,name) 顯示共用通知。
   通知固定在圖示上方，顯示餐點名稱及加入成功訊息；4 秒自動關閉，也可手動關閉。
   連續加入會更新訊息並重新計時；達 99 份上限時顯示警告，不顯示成功或增加數量。
   所有動態餐點文字均使用 textContent，保留既有購物車、優惠碼及結帳行為。
   通知在窄螢幕限制寬度並換行，考慮底部安全區域，支援減少動態效果設定。
   修改 index.html、cart.js、cart.css、script.js、reviews.js、mystery-box.js、readme.txt。
   cart.html / review.html 同步更新 JS / CSS 資源版本；新增 tests/cart-feedback.test.cjs。
   完整回歸 42 / 42 通過，JavaScript 語法及所有變更資源版本檢查通過。
   通知測試涵蓋成功、文字安全、重複加入、計時重設、自動／手動關閉、徽章與失敗提示。
   Browser 環境連線問題仍未解除，因此尚未執行真實瀏覽器視覺驗收。

19. 後台訂單狀態色彩標籤（2026/11/27）
   Completed：綠色；Cancelled：紅色；Received：藍色。
   訂單列表、明細頁的目前狀態及配送資訊使用相同標籤，保留英文文字與色點。
   修改 admin/orders.php、admin/admin.css、admin/bootstrap.php（樣式資源版本）。
   狀態更新、權限與 CSRF 邏輯不變；PHP 語法檢查通過。
   後台中心與訂單測試以 --test-concurrency=1 依序執行，避免暫存測試資料互相干擾。

20. 前台餐點卡片可讀性（2026/11/27）
   文案實際來源：MySQL foods.description 與 foods.note，經 api/foods.php 提供前台。
   已逐道精簡現有 20 道餐點：介紹 17–20 個英文單字，學生情境文案 5–8 個字。
   沒有省略號、截斷、line-clamp 或固定文字高度裁切；名稱、照片、價格與分類保留。
   已直接更新本機資料庫，不需要再次手動匯入。
   更新前完整 foods 資料備份：/private/tmp/tide-menu-copy-before.json。
   修改前程式備份：/private/tmp/tide-cards-before/。

   database.sql 的二十道餐點文案及更新區段已同步；重新匯入亦會更新既有餐點文案，並將第 20 道更名為 Egg Donburi。
   menu_copy_update.sql 提供更新文案的獨立版本，按 ID 加名稱比對；第 20 道餐點改名為 Egg Donburi，其餘欄位及其他餐點保留。
   其他組員已有資料庫時：phpMyAdmin 選 tide_and_table → Import → 選 menu_copy_update.sql → Go。
   初次建立可匯入更新後 database.sql；餐點圖片仍須與專案 images 資料夾一起交付。

   適用首頁餐點列表、Ocean Favorites 與寶箱結果卡片：
   名稱 28px；價格 22px；介紹 18px / 1.6 行高；學生文案 18px / 1.6、粗體、保留紅色。
   評論數量與 View Reviews 16px；分類 14px；介紹灰色加深至 #4b6066。
   手機不再覆寫成小字，介紹與學生文案同樣維持 18px。
   卡片內容使用直向 flex 與可伸展空間，學生文案預留兩行的最小高度並自然增高。
   同列 Grid 卡片等高，分隔線、學生文案及 Add to Cart 盡可能對齊；按鈕至少 48px 高。
   長名稱、介紹與學生文案可自然換行；標題／價格不足寬度時分行，不裁切文字。
   人氣餐點也呈現相同資料的分類、短介紹與學生文案；寶箱同步呈現學生文案。
   優先修改既有 CSS 規則，清除原本針對卡片的小字覆寫，沒有追加一套重複的卡片覆蓋樣式。
   比對備份確認非卡片 CSS 規則、宣告值及套用順序保留。

   修改檔案：database.sql、menu_copy_update.sql、style.css、reviews.css、mystery-box.css、
   cart.css、script.js、reviews.js、mystery-box.js、index.html、cart.html、review.html、readme.txt。
   cart.html / review.html 只有共用資源版本更新。
   新增測試：tests/menu-copy.test.cjs、tests/menu-copy-service.php。
   文案測試核對字數、完整 API / SQL 內容，並以連線專屬 TEMPORARY TABLE 測試重複更新、
   其他欄位保留、非目標餐點保留、相同 ID 已改名的餐點不被覆寫；測試不修改正式 foods。
   寫入本機 MySQL 使用交易，並驗證除 description / note / 自動 updated_at 外的所有欄位不變。
   Browser 連線仍受環境錯誤阻擋，375 / 1024 / 1366px 整頁視覺與不同瀏覽器尚未實際驗收。
   本次完整回歸 44 / 44 通過（PHP/MySQL、HTTP 與模擬 DOM）；JavaScript / PHP 語法檢查通過。
   已驗證購物車與通知、優惠碼、結帳訂單、評論、排序篩選分頁、管理員及寶箱既有功能。

21. 前後台導覽分離（2026/11/27；取代先前混合 Service Center 的導覽方式）
   前台首頁：http://localhost:8890/index.html
   顧客購物車：http://localhost:8890/cart.html
   管理員入口：http://localhost:8890/admin/center.php
   管理員登入沿用 president / dsz524。
   登入後三個管理分頁：Dashboard、Orders、Reviews；頁首另有 View Website、Log out。
   Logo 下方統一 ADMIN CENTER，直接 PHP 頁面及 center.php 分頁均共用 admin/navigation.php。
   登入前只顯示登入介面及 View Website，不顯示管理分頁。

   所有後台頁面移除 Cart、購物車數量、購物車 JS、顧客結帳表單。
   舊 admin/center.php?tab=cart 只以 303 導向 ../cart.html，不在管理端渲染購物車。
   首頁浮動購物車、購物車頁及評論頁的顧客連結改為前台 cart.html。
   cart.js 移除舊的後台內嵌路徑處理；API、圖片與私人評論網址直接使用前台路徑。
   localStorage 的購物車、數量及優惠碼儲存鍵不變，也沒有執行任何清除操作。
   管理員登出只銷毀 tide_admin Session 及其 cookie，顧客 tide_guest Session 與購物車保留。
   Dashboard、餐點管理、Orders、Reviews 及所有管理寫入操作沿用 PHP require_admin() 驗證。
   登出後直接存取後台網址會導回登入頁；登出及管理寫入仍需要 POST 與 CSRF。

   共用 center.css：三個管理分頁等寬，手機版亦維持三欄；頁首可換行。
   保留海洋漸層、字型、色系與原有管理頁內容，沒有用 CSS 隱藏顧客功能。
   Browser 環境連線問題仍未解除，375 / 1024 / 1366px 的真實瀏覽器視覺尚未驗收。

   新增 admin/navigation.php。
   修改 admin/bootstrap.php、admin/center.php、admin/center.css、cart.js、index.html、cart.html、
   review.html、tests/center.test.cjs、tests/cart-ui.test.cjs、tests/cart-feedback.test.cjs、readme.txt。
   tests/center.test.cjs 檢查登入／登出、原始及統一後台網址、唯一共用頁首、三個管理分頁、
   正確當前頁、移除購物車載入與表單、舊網址轉向前台、評論篩選及管理 CSRF。
   訂單明細測試從現有訂單列表取得編號，不假設舊訂單 1 仍存在。
   變更前後台程式備份：/private/tmp/tide-admin-navigation-before/。
   本次完整回歸 44 / 44 通過（HTTP、PHP/MySQL、模擬 DOM）。PHP / JavaScript 語法及前台資源版本檢查通過。

22. 卡片比例再平衡（2026/11/27，依最新畫面回饋調整第 20 節字級）
   名稱 24px、價格 18px、介紹及學生文案 16px、評論 14px、分類 12px。
   照片高度依尺寸調整為 180–200px，縮小內距及按鈕高度，保留文字自然換行與底部對齊。
   首頁列表、人氣餐點及寶箱結果同步調整；精簡文案、資料庫、分頁及配送說明保持原設定。
   修改 style.css、reviews.css、mystery-box.css、cart.css；index.html、cart.html、review.html 更新資源版本。
   菜單、評論及寶箱模擬互動回歸 11 / 11 通過；CSS 解析通過，真實瀏覽器視覺仍未驗收。

23. 已確認示意圖的餐點卡片實作（2026/11/27）
   名稱改成完整寬度，價格獨立在下方，以海軍藍文字取代大型價格膠囊。
   標題 22px、價格 18px、內文維持 16px，學生文案及底部按鈕維持同列對齊。
   評論以小型海星、4.0 (1 review) 或 No reviews yet、View Reviews 緊湊排列。
   正常卡片寬度可排成一列，空間不足仍自然換行，沒有裁切或省略文字。
   海星的精確評分及評論按鈕互動保留，詳細評論視窗的海星尺寸不變。
   原本實際餐點照片改為內縮 10px 的圓角照片，桌面 170px、手機 185px 高。
   首頁列表與人氣餐點統一比例；不使用生成示意圖的照片、不改文案或 MySQL 資料。
   修改 style.css、reviews.css、cart.css、reviews.js、index.html、cart.html、review.html、
   tests/review-ui.test.cjs（配合顯示格式更新既有評分斷言）、readme.txt。
   index.html / cart.html / review.html 僅同步變更資源版本。
   CSS 解析、JavaScript 語法與所有資源版本檢查通過。
   Browser 環境連線問題仍存在，三種尺寸的真實瀏覽器視覺尚未驗收。
   變更前卡片樣式備份：/private/tmp/tide-approved-card-layout-before/。

24. 菜單區與全站比例統一（2026/11/27，依最新回饋調整）
   桌面卡片照片 150px、名稱 20px、紅底價格 16px、介紹及學生文案 14px。
   縮減卡片內距、評論及按鈕比例，保留名稱／價格分行、文案自然換行與底部對齊。
   手機照片 180px、名稱 22px，介紹及學生文案仍為 16px，按鈕至少 44px 高。
   同步首頁列表及人氣餐點；照片、文案、資料庫、導覽、配送提示與分頁不變。
   修改 style.css、reviews.css、cart.css；index.html、cart.html、review.html 更新資源版本。
   既有菜單／評論模擬互動測試 8 / 8 通過；真實瀏覽器視覺仍未驗收。

25. 餐點卡片文字 1.25 倍（2026/11/27，依最新指定倍率）
   在第 24 節緊湊比例上，將菜單／人氣卡片字級乘 1.25；評分海星同步依文字比例調整。
   桌面：名稱 25px、價格 20px、介紹與學生文案 17.5px；手機原有字級同樣乘 1.25。
   照片高度、卡片內距、間距、價格紅底、資料及互動不變，內容自然換行、卡片高度隨內容增長。
   修改 style.css、reviews.css、cart.css、index.html、cart.html、review.html、readme.txt。

26. 全站內容對齊與菜單資訊重排（2026/11/27，取代先前逐次等比例調字級設定）
   依目前收到的完整規格實作；第 4 點原訊息在「字體大小、粗細」處結束，尚無後續補充。
   沿用原字型、照片、海洋配色、餐點資料及管理功能，不修改 MySQL 或 SQL。

   版面：--content-width:1200px；左右內距以主內容區剩餘空間計算，考慮固定側欄。
   --section-inset 統一 Hero、各 section、topline 及頁尾的左右對齊，區塊背景仍滿版。
   區塊一般上下留白 64px，手機 48px。Filter 與 Sort by 放入同一個可換行的工具列。
   寶箱移除原本 1000px / 880px 的獨立內容限制，與菜單使用相同內容邊界。
   桌面三欄、平板兩欄、手機單欄；CSS 斷點核對 375px 單欄、1024px / 1366px 三欄。

   菜單與 Ocean Favorites 卡片資訊：
   1) 原照片與放大按鈕；統一 16:9、object-fit:cover，保留放大查看。
   2) 分類與星級在同一列；星級可點擊開啟評論。
   3) 名稱 22px Georgia，保留完整名稱並自然換行。
   4) 介紹桌面 15px、手機 16px，行高 1.65；收合最多三行。
   5) View Reviews。
   6) 較小的柔和灰綠標語，取消橘色粗體。
   7) 底部同列紅底價格與 Add to Cart，空間不足時自然換行。
   卡片間距 22px、內距 18px、細邊框、柔和圓角與輕陰影。
   card-bottom 使用可伸展空間對齊，同列卡片隨內容等高；不設定會裁切文字的固定卡片高度。

   Read More：完整介紹文字保留在 DOM；CSS 只限制收合顯示行數，沒有截短或覆寫資料。
   實際溢出三行才顯示 Read More；展開後可 Read Less，aria-expanded / aria-controls 同步。
   視窗縮放會重新檢查收合內容；不同區域採獨立描述 ID，避免同餐點同頁重複 ID。
   分類、評分、介紹、評論連結與價格均使用 HTML 跳脫，沒有把資料庫文字當作程式執行。
   人氣卡片也可點照片放大，名次標籤改為照片內的小型浮層。

   修改 style.css、reviews.css、cart.css、mystery-box.css、script.js、reviews.js、index.html、
   cart.html、review.html、tests/review-ui.test.cjs、readme.txt。
   cart.html / review.html 僅更新共用資源版本；index.html 新增工具列容器並更新版本。
   新增互動驗證：Read More / Read Less 保留完整文字與字元安全，短文隱藏多餘按鈕、
   人氣照片放大、評分及 View Reviews 開啟評論。
   完整回歸 45 / 45 通過（HTTP、PHP/MySQL、模擬 DOM）；追加評論／菜單互動檢查通過。
   CSS 規則及宣告解析、JavaScript 語法、375 / 1024 / 1366px 欄數套用順序已檢查。
   Browser 環境連線仍失敗，三種尺寸實際畫面與不同瀏覽器視覺一致性尚未驗收。
   修改前程式備份：/private/tmp/tide-ui-unification-before/。

27. 全站正文層級統一（2026/11/27）
   CSS 共用變數：--body-copy-size、--lead-copy-size、--support-copy-size、--body-copy-leading、--copy-width。
   桌面正文 17px / 引言 18px；平板與手機正文 16px / 引言 17px；輔助說明 14px。
   同層級正文 weight 400、行高 1.65；輔助資訊行高 1.6。原字型家族與品牌配色保留。
   首頁 Hero、About、Contact、Ocean Favorites 引言、Ocean Mystery Box 正文／規則／獎勵、
   購物車與評論頁介紹、評論內容、照片放大說明、彩蛋及訊息對話框均依層級同步調整。
   字級變數以現有 1199px 與 600px 斷點切換；移除原本 9–14px 的競爭性正文覆寫。
   文字區塊最大 56ch 並受可用寬度限制，移除 Hero 平板 300px／寶箱 380px 的窄幅限制。
   聯絡介紹移除強制 br，讓放大後的正文依裝置自然換行。
   主標題 h1/h2/h3 的所有既有 CSS 宣告均逐條比對保留。
   餐點描述字級與三行展開規則完全保留：桌面仍 15px、手機仍 16px，沒有透過縮小描述統一比例。
   修改 style.css、mystery-box.css、reviews.css、cart.css、index.html、cart.html、review.html、readme.txt。
   PHP、JavaScript、資料庫、購物車儲存及後台權限邏輯未修改。
   互動回歸 12 / 12 通過；部署與 API 檢查 7 / 7 通過。
   375 / 1024 / 1366px CSS 變數套用檢查：正文 16 / 16 / 17px，引言 17 / 17 / 18px。
   主標題及餐點描述原樣保留比對通過；真實瀏覽器視覺仍受 Browser 環境連線問題限制。
   修改前備份：/private/tmp/tide-body-type-before/。

28. 左側導覽字級（2026/11/27）
   導覽項目由 13px 放大至 17px、字重 600；圖示 23px，點擊高度至少 52px。
   微調項目內距與間距，長標籤自然換行；側欄寬度、主內容及導覽互動不變。
   修改 style.css、index.html（資源版本）、readme.txt；既有菜單互動測試 3 / 3 通過。

   第 28 節的導覽放大已依使用者要求撤回：恢復原 13px 字級、21px 圖示及原有粗細／間距。

29. 全站雙向視覺比例調整與實際 WebKit 驗收（2026/11/27，取代先前漸進式字級設定）
   本次只調整前台 CSS 與 HTML 資源版本，PHP／MySQL／JavaScript 功能邏輯及餐點資料不變。
   Hero h1 的所有原有宣告逐條比對保留；沒有新增 zoom 或整個區塊的 transform:scale。

   共用規格：功能區標題桌面 40px、平板 38px、手機 36px；餐點名稱 22px。
   Hero 介紹 20px；餐點描述及各區主要介紹 18px；一般說明 16px；次要資訊 14px。
   側欄導覽 15px / weight 500；主要按鈕 16px、至少 48px 高、8px 圓角。
   正文行高 1.6；餐點描述 1.55。表單標籤／輸入框 16px，輸入框至少 48px 高。
   保留 Logo 字樣與插畫字樣的原有品牌設計，不將整個區塊等比例放大或縮小。

   Our Menu：仍是桌面三欄、每頁六道；照片 2:1、object-fit:cover、可放大查看。
   卡片間距 20px、內距 16px，收緊描述、評論及底部間距，保留完整內容及 Read More。
   一般桌面價格／按鈕同列；993–1199px 三欄較窄，統一將底部價格與按鈕上下排列，
   保留 16px 按鈕字並避免部分卡片換行、部分卡片同列造成高度不一致。
   此窄幅斷點以一個海星搭配實際評分／數量呈現，保留完整可存取評分與評論操作。
   手機分頁 44px，避免 Next 被擠至單獨下一行；頁尾預留浮動購物車空間，避免遮住連結。
   各功能區沿用一致內容寬度及左右對齊，垂直留白桌面 64px、手機 56px。
   首頁、人氣餐點、寶箱、故事及聯絡區同步調整文字／控制項與容器，沒有新增裝飾。

   本次修改：style.css、reviews.css、mystery-box.css、cart.css、index.html、cart.html、review.html、readme.txt。
   新增驗收附件：output/ui-review/375-overview.png、1024-overview.png、1366-overview.png、report.json、README.txt。
   內建 Browser 仍有連線環境問題；改以獨立、非持久化系統 WebKit 視窗進行實際版面檢查。
   三種寬度從首頁逐段捲至頁尾，共 25 張互相重疊的視窗截圖，整合成三張檢查圖。
   三尺寸皆無水平溢出；三欄每列的卡片高度、價格與按鈕位置的誤差小於 1px。
   實際點擊照片放大、加購物車通知、Read More / Read Less，三尺寸檢查全部成功。
   測試只在隔離瀏覽器中加入並還原暫時購物車項目，沒有動到使用者購物車、訂單或正式餐點。
   測試視窗關閉動畫以便穩定比對版面；沒有把模擬 DOM 檢查充當瀏覽器畫面驗收。
   目前人氣餐點為空的正式狀態已檢查；有餐點的排行卡片由既有回歸測試驗證。
   全站功能回歸 45 / 45 通過；Hero 主標題、功能 JavaScript 雜湊與最終資源版本檢查通過。
   這是 WebKit 的實際尺寸檢查，未宣稱已完成所有瀏覽器及所有實體裝置驗收。
   變更前備份：/private/tmp/tide-design-system-before/。

30. 後台側欄、篩選、手機欄位與帳單顯示（2026/11/27）
   依使用者確認：只將折扣與運費計算完成後的最終應付總額四捨五入成整數。
   例如 NT$98.50 顯示 NT$99，NT$98.49 顯示 NT$98。
   單價、小計、折扣、API 原始金額、資料庫及訂單重送指紋仍保留原本的分計算。
   前台確認訂單／成功帳單與後台訂單列表／明細的最終總額採相同顯示規則。

   後台：桌面固定左側導覽；992px 以下收合為手機選單，支援關閉遮罩與 Escape。
   Dashboard、Orders、Reviews、View Website、Log out 保留，沒有顧客購物車操作。
   View Website 改為明確外框按鈕；後台正文 18px、標籤／輸入／按鈕 16px。
   頁尾沿用前台的海浪、珊瑚、品牌及配色，文案配合 ADMIN CENTER。
   Orders 增加搜尋訂單編號／姓名／電話與狀態篩選；以預備陳述查詢，分頁保留條件。
   移除列表頁重複的 Menu dashboard 連結；訂單明細仍可回 All orders。
   Reviews 使用 Search reviews 短提示，完整搜尋範圍寫在可換行的欄位說明中。
   下拉選單統一尺寸與本機 SVG 箭頭，沿用原有 CSP，沒有放寬安全設定。
   登入、登出、Session 與 CSRF 後端權限檢查沿用原本實作。

   首頁：菜單分頁按鈕帶 #menu，換頁後定位到菜單；重新整理帶 page / #menu 的網址回到整頁頂端，
   並清除錨點但保留頁碼與篩選。首次純首頁維持由 Home 開始。
   既有分類、搜尋、排序、每頁六道、購物車及優惠碼保留。

   修改檔案：
   admin/navigation.php — 共用側欄與手機導覽 HTML。
   admin/center.css — 桌面側欄、手機面板、View Website 按鈕。
   admin/admin.js — 手機開關、遮罩、Escape、鍵盤焦點控制。
   admin/admin.css — 正文字級、表單、側欄內容對齊、手機排版及頁尾。
   admin/bootstrap.php — 登入後側欄版型、共用頁尾及自動更新資源版本。
   admin/footer.php（新增）— 與前台一致的海洋主題頁尾。
   admin/orders.php — 篩選、搜尋、條件分頁與整數總額顯示，移除冗餘返回連結。
   admin/reviews.php — 手機短提示與可換行搜尋說明。
   config/ordering.php — 新增 whole_bill_amount，僅供顯示，原始金額計算不變。
   cart.js — 最終帳單總額整數顯示。
   index.html — 菜單定位與購物車腳本版本。
   cart.html、review.html — 購物車腳本版本。
   images/select-chevron.svg（新增）— 相同來源的下拉箭頭。
   tests/cart-ui.test.cjs、tests/orders.test.cjs — 前後台金額邊界與原金額保留測試。
   tests/menu-ui.test.cjs — 分頁／重新整理即時菜單定位測試。
   tests/center.test.cjs — 搜尋、狀態篩選、SQL 輸入、權限與共用導覽檢查。
   readme.txt；output/admin-ui-review/ — 修改與實際尺寸驗收紀錄。

   驗證：完整原有及新增功能回歸 46/46 通過；新增 PHP 四捨五入邊界測試通過。
   最後針對本次邏輯的 11/11 項測試通過（包含上述 PHP 邊界測試）。
   實際 WebKit 驗證後台兩頁 × 375/1024/1366px，無水平溢出、JS 或 CSP 錯誤。
   手機導覽可開／關，搜尋完整說明可見，後台無 Cart；實際檢查頁尾。
   前台三種寬度皆正確載入第 2 頁的六道餐點、標記第 2 頁並定位到菜單開頭。
   整合測試使用獨立暫存資料並自動清理；沒有清除正式購物車、資料或修改連接埠。

   手動驗證：
   1. 開啟 http://localhost:8890/index.html?page=2，確認第 2 頁被選取；按頁碼應定位菜單，重新整理應回頁首。
   2. 在購物車 Review Order 查看套用折扣後的 Order total，確認無小數點。
   3. 開啟 http://localhost:8890/admin/center.php，登入後選 Orders，測試狀態及搜尋。
   4. 在手機寬度按右上角選單，確認 View Website 與 Log out 為明確按鈕。
   5. 選 Reviews，確認搜尋欄提示與 Food name or review text 完整說明。
   備份：/private/tmp/tide-admin-polish-before/。

31. 前後台餐點卡片一致性（2026/11/27）
   後台以目前前台卡片為視覺基準：相同內容左右邊界、卡片欄寬與 20px 間距、
   相同 2:1 圖片、10px 圖片內縮／8px 圓角、16px 內容內距、22px 名稱與 18px 描述。
   分類使用同一 card-category；描述灰色 #536970、行高 1.55。
   價格共用 food-price 淡紅底標籤，移至卡片底部，與 Edit / Delete 操作同區。
   宣傳標語前後台統一灰色 #657874、14px、粗體 700。
   後台保留完整描述、資料與操作；圖片路徑保留在可展開的 Image details 中。
   桌面 993px 起三欄、601–992px 兩欄、600px 以下一欄；較窄卡片底部可換行。
   後台管理卡片不使用進場動畫，避免大量項目延遲出現。

   修改：style.css、admin/admin.css、admin/index.php、index.html／cart.html／review.html（CSS 版本）、readme.txt。
   驗證：PHP 語法檢查與原有餐點 CRUD、權限、分頁 6/6 項測試通過。
   隔離 WebKit 實際量測前後台 × 375/1024/1366px：欄寬、照片比例、
   名稱／描述／標語／價格字級與顏色一致，無水平溢出、JS 或 CSP 錯誤。
   詳細量測：output/card-consistency/report.json。
   隔離視窗截圖的部分卡片未完成繪製，因此本次不將該截圖列為完整外觀驗收附件。
   備份：/private/tmp/tide-card-consistency-before/。

32. 手機與平板響應式排版修正（2026/11/29）
   手機／平板導覽斷點統一為 1199px 以下，1200px 起保留桌面側欄。
   CSS 與前後台 JavaScript 使用相同斷點，避免平板已收合但權限焦點狀態仍按桌面處理。
   平板餐點與 Ocean Favorites 改為雙欄，手機仍單欄，桌面仍三欄。
   移除不再需要的 993–1199px 三欄壓縮處理，保留目前可讀字級與灰色粗體標語。
   手機分類改為兩欄按鈕、Filter 標籤放上方，排序欄完整使用一行。
   手機餐點價格與加購按鈕使用可收縮的兩欄；後台 Edit / Delete 可換行。
   900px 以下故事／聯絡區及後台編輯表單上下排列，700px 以下首頁圖文上下排列。
   表單與圖文 grid 採 minmax(0,...)，補齊子項 min-width，避免內容撐開欄位。
   後台小螢幕導覽補齊安全區及短寬度品牌配置；保留使用者目前的選單在左側設計。
   寶箱裝飾外框取消負側距，消除 3–4px 的區域溢出。

   修改：style.css、reviews.css、mystery-box.css、admin/admin.css、admin/center.css、
   script.js、admin/admin.js、index.html、cart.html、review.html（資源版本）、readme.txt。
   紀錄：output/responsive-20261129/report.json、README.txt。
   備份：/private/tmp/tide-responsive-20261129-before/。

   驗證：16/16 項前台互動測試通過（購物車、分頁、評論、寶箱）。
   隔離 WebKit 實際量測 320/375/600/601/768/820/1024/1366px，共 40 個頁面案例；
   無頁面或可見控制項水平溢出，前後台收合導覽可開關，無 JS 錯誤。
   本機 api/foods.php 目前回傳 503，後台登入亦無法連線資料庫。
   因此卡片使用 SQL 既有資料的隔離測試，後台用原 PHP 模板的離線排版預覽；
   沒有繞過正式權限、改帳密、變更資料庫設定、連接埠或寫入正式餐點／訂單。
   實際資料載入、結帳寫入與登入後管理操作，需資料庫連線恢復後再驗證。

33. 首頁導覽斷點調整（2026/11/29）
   993–1199px 顯示固定左側選單（218px），餐點卡片維持雙欄。
   992px 以下收起左側選單並顯示行動選單；601–1199px 餐點雙欄，
   600px 以下餐點單欄；1200px 起固定 236px 側欄及三欄餐點卡片。
   CSS 與 JavaScript 導覽狀態統一使用 992px 斷點，讓 1024px 顯示左側選單。

34. 後台同步響應式導覽（2026/11/29）
   管理中心與餐點管理頁同步使用 992px 導覽斷點：
   993–1199px 顯示固定 218px 左側選單，餐點卡片雙欄；
   992px 以下顯示行動選單，600px 以下餐點卡片單欄；
   1200px 起固定 236px 左側選單及三欄餐點卡片。
   管理中心、後台頁面 CSS 與 admin.js 的選單焦點／遮罩狀態皆依此斷點處理。
