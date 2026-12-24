# C3 咖啡廳 POS

- [開發計畫（定案）](docs/PLAN.md)
- [Firebase 設定說明（給店主）](docs/FIREBASE-SETUP.md)

目前進度：第 1 階段（資料結構、登入權限、菜單管理）。

## 開發

需要 Node.js 22.12 以上、Java 21（Firebase Emulator 使用）。

```bash
npm install
npm run emulators   # 終端機 1：啟動 Emulator
npm run dev         # 終端機 2：啟動開發版
```

開發版只連 Emulator（專案 ID `demo-c3-pos`），不會碰到任何真的 Firebase 專案。

## 測試

```bash
npm test            # 金額、換日、代號等計算
npm run test:rules  # Firestore 權限規則
npm run test:e2e    # 用瀏覽器實際操作，包含斷網和更新
npm run test:all    # 全部
```

## 目錄

| 位置 | 內容 |
|---|---|
| `src/domain` | 計算和檢查，不碰畫面也不碰 Firebase |
| `src/firebase` | Firebase 連線 |
| `src/data` | 登入狀態、資料讀取、寫入 |
| `src/features` | 各畫面 |
| `src/ui` | 共用元件 |
| `src/sw/sw.js` | 離線開啟、版本固定 |
| `firestore.rules` | 權限規則 |

## 部署

推送後由 GitHub Actions 執行測試，全部通過才部署到**測試專案**。部署腳本會拒絕 ID 沒有 `-test` 的專案。
正式專案的部署方式尚未建立，部署前一定先問店主。
