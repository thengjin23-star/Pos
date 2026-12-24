# Firebase 設定說明（給店主）

照順序做就好，全程用電腦瀏覽器，不用安裝任何東西，也不用付費。
Firebase 的畫面偶爾會改版，按鈕位置或文字可能略有不同；卡住時截圖給 Claude 看。

> **金鑰和密碼不要貼到聊天室，也不要放進 GitHub 的檔案裡。** 只有第 5 步指定的地方可以貼金鑰。

---

## 第 1 步：建立兩個專案

1. 開啟 <https://console.firebase.google.com>，用你的 Google 帳號登入。
2. 按「建立專案」（Create a project）。
3. 名稱輸入 **`c3-pos-test`**。
   - 名稱下方會顯示「專案 ID」，要是 `c3-pos-test` 或 `c3-pos-test-xxxxx` 這種樣子，**一定要有 `-test`**。
   - 部署程式只認得有 `-test` 的專案，這樣才不會動到你其他專案。
4. Google Analytics 選**不要啟用**，建立專案。
5. 重複一次，建立正式專案，名稱 **`c3-pos-prod`**。

正式專案**先建立就好**，下面的步驟都只在 `c3-pos-test` 做。正式專案等開幕前再一起設定。

## 第 2 步：開啟登入功能（在 c3-pos-test）

1. 左邊選單找到 **Authentication**，按「開始使用」。
2. 「登入方式」（Sign-in method）選「**電子郵件/密碼**」，打開第一個開關，儲存。
   第二個「電子郵件連結」不用開。

## 第 3 步：建立資料庫（在 c3-pos-test）

1. 左邊選單找到 **Firestore**，按「建立資料庫」。
2. 如果問版本，選 **Standard**。
3. 資料庫 ID 保留 `(default)`。
4. 位置選 **`asia-east1`（Taiwan）**。**這個之後不能改，請確認選對。**
5. 模式選「**正式版模式**」（Production mode），不要選測試模式。
6. 建立。

## 第 4 步：建立你自己的店主帳號（在 c3-pos-test）

先建立登入帳號：

1. 到 **Authentication** 的「使用者」（Users）分頁，按「新增使用者」。
2. 輸入你的 Email 和一組密碼（至少 8 個字，不要用你其他網站的密碼）。
3. 建立後，清單上會有一欄「**使用者 UID**」，是一長串英文和數字，按旁邊的複製圖示。

再把它設成店主：

4. 到 **Firestore** 的「資料」分頁，按「新增集合」（Start collection）。
5. 集合 ID 輸入 `users`，下一步。
6. 文件 ID **貼上剛才複製的 UID**（不要用自動產生的）。
7. 新增下面四個欄位，大小寫要一模一樣：

| 欄位 | 類型 | 值 |
|---|---|---|
| `name` | string | 你的稱呼，例如 `店主` |
| `loginName` | string | 你的 Email（小寫） |
| `role` | string | `owner` |
| `active` | **boolean** | `true` |

8. 儲存。這個動作只需要做一次，之後 iPad 和 2 樓手機的帳號都在 POS 裡新增。

## 第 5 步：讓 GitHub 可以自動部署到測試專案

這把金鑰只能用在 `c3-pos-test`，碰不到你其他專案。

建立服務帳戶：

1. 開啟 <https://console.cloud.google.com/iam-admin/serviceaccounts>。
2. **先確認畫面最上方選的專案是 `c3-pos-test`**。
3. 按「建立服務帳戶」，名稱輸入 `github-deploy`，按「建立並繼續」。
4. 角色加兩個（按「新增其他角色」加第二個）：
   - **Firebase Admin**（Firebase 管理員）
   - **Service Usage Consumer**（服務使用情形消費者）
5. 按「繼續」，再按「完成」。

下載金鑰：

6. 在清單點剛建立的 `github-deploy`，到「金鑰」（Keys）分頁。
7. 「新增金鑰」、「建立新的金鑰」、選 **JSON**、建立。瀏覽器會下載一個檔案。

放進 GitHub：

8. 開啟 <https://github.com/thengjin23-star/Pos/settings/secrets/actions>。
9. 按「New repository secret」。
10. Name 輸入 **`FIREBASE_TEST_SERVICE_ACCOUNT`**。
11. 用記事本（Mac 用「文字編輯」）打開剛才下載的檔案，**全選複製，貼到 Secret 欄位**。
12. 按「Add secret」。
13. **把電腦上下載的那個金鑰檔刪掉**，並清空垃圾桶。

完成後跟 Claude 說「Firebase 設定好了」，就會開始部署。

## 第 6 步：在 iPad 上安裝

部署完成後，網址是 `https://你的專案ID.web.app`。

1. iPad 用 **Safari** 開啟網址。
2. 按分享圖示，選「**加入主畫面**」。
3. **從主畫面的圖示打開**再登入。Safari 裡和主畫面的 App 資料是分開的，要用主畫面那個。

---

## 常見問題

**登入後顯示「這個帳號還不能使用」**
第 4 步的文件 ID 和畫面上的 UID 不一樣，或 `active` 選成 string 而不是 boolean。

**店主忘記密碼**
Firebase 的 Authentication、使用者，在該帳號右邊選單選「重設密碼」，會寄信到你的 Email。

**iPad 或 2 樓手機忘記密碼**
這類帳號沒有真的 Email。在 POS 的「設定、登入帳號」停用舊的，再新增一個不同登入名稱的帳號。

**建立金鑰時被擋**
畫面若出現「組織政策」之類的訊息，截圖給 Claude 看。
