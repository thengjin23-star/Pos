/**
 * 全系統的資料結構。說明見 docs/PLAN.md 第 14 節。
 *
 * 約定：
 * - 金額一律是整數新台幣（型別 Money）。
 * - 集合裡的文件不刪除，只停用（active: false）或作廢。
 * - 第 1 階段用到的是設定、帳號、桌位、菜單；訂單以後的型別先定義好，供之後階段使用。
 */

/** 整數新台幣 */
export type Money = number;
/** 營業日，格式 YYYY-MM-DD */
export type BusinessDate = string;
/** 時間以毫秒表示（裝置時間） */
export type Millis = number;

export type Role = 'owner' | 'staff' | 'kitchen';
/** 製作區 */
export type Station = 'bar' | 'floor2';

export const STATIONS: { id: Station; label: string }[] = [
  { id: 'bar', label: '吧台' },
  { id: 'floor2', label: '2 樓' },
];

export const ROLE_LABELS: Record<Role, string> = {
  owner: '店主',
  staff: '員工（點餐主機）',
  kitchen: '2 樓製作',
};

/* ---------- 第 1 階段：設定、帳號、桌位、菜單 ---------- */

export interface StoreSettings {
  storeName: string;
  /** 換日時間，從午夜起算的分鐘數。300 = 凌晨 5 點 */
  dayCutoffMinutes: number;
  /** 店主選擇「先不設桌位，只用外帶」 */
  skipTables: boolean;
}

export interface UserAccount {
  name: string;
  /** 登入時輸入的名稱，方便店主辨認 */
  loginName: string;
  role: Role;
  active: boolean;
}

export interface StaffMember {
  name: string;
  /** PIN 只用來記錄是誰操作，不是安全機制 */
  pinSalt: string;
  pinHash: string;
  active: boolean;
  sort: number;
}

export type DevicePurpose = 'pos' | 'takeover';

/** 文件 ID 就是裝置代號，例如 "A" */
export interface Device {
  name: string;
  purpose: DevicePurpose;
  createdBy: string;
}

export interface Area {
  name: string;
  sort: number;
  active: boolean;
  isSample: boolean;
}

export interface Table {
  name: string;
  /** null = 未分區 */
  areaId: string | null;
  sort: number;
  active: boolean;
  isSample: boolean;
}

export interface Category {
  name: string;
  sort: number;
  active: boolean;
  isSample: boolean;
}

export interface OptionChoice {
  id: string;
  name: string;
  /** 加價，可以是負數（例如自備杯折 5 元） */
  priceDelta: Money;
}

export interface OptionGroup {
  name: string;
  /** single = 只能選一個；multi = 可選多個 */
  mode: 'single' | 'multi';
  required: boolean;
  choices: OptionChoice[];
  /** 點餐時預先選好的選項 */
  defaultChoiceIds: string[];
  /** 售完的選項，員工可以改 */
  soldOutChoiceIds: string[];
  sort: number;
  active: boolean;
  isSample: boolean;
}

export interface MenuItem {
  name: string;
  price: Money;
  categoryId: string;
  station: Station;
  optionGroupIds: string[];
  /** 售完，員工可以改 */
  soldOut: boolean;
  sort: number;
  active: boolean;
  isSample: boolean;
}

/* ---------- 第 2 階段以後 ---------- */

export type PaymentMethod = 'cash' | 'linepay' | 'jkopay' | 'card';

export const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'cash', label: '現金' },
  { id: 'linepay', label: 'LINE Pay' },
  { id: 'jkopay', label: '街口' },
  { id: 'card', label: '刷卡' },
];

/** 誰、何時、為什麼 */
export interface ActionRecord {
  staffId: string;
  staffName: string;
  at: Millis;
  reason: string;
  deviceCode: string;
}

/** 訂單佔用的座位。存下當時的名稱，之後改名不影響舊訂單 */
export interface OrderSeat {
  /** null = 臨時桌 */
  tableId: string | null;
  name: string;
  areaName: string;
}

export interface Discount {
  kind: 'percent' | 'amount';
  /** percent：折掉的百分比，10 = 打 9 折；amount：折掉的元 */
  value: number;
  record: ActionRecord;
}

export type OrderStatus = 'open' | 'closed' | 'voided' | 'merged';

export interface Order {
  orderNo: string;
  type: 'dineIn' | 'takeout';
  status: OrderStatus;
  seats: OrderSeat[];
  /** seats 裡的 tableId（不含臨時桌），供查詢用 */
  tableIds: string[];
  discount: Discount | null;
  note: string;
  openedAt: Millis;
  businessDate: BusinessDate;
  deviceCode: string;
  mergedIntoOrderId: string | null;
  void: ActionRecord | null;
}

export interface OrderItemOption {
  groupName: string;
  choiceName: string;
  priceDelta: Money;
}

export interface OrderItem {
  orderId: string;
  menuItemId: string;
  /** 以下是送出當時的內容，之後改菜單不影響 */
  name: string;
  categoryName: string;
  basePrice: Money;
  options: OrderItemOption[];
  unitPrice: Money;
  qty: number;
  note: string;
  station: Station;
  discount: Discount | null;
  sentAt: Millis;
  /** 送出時是否離線，2 樓會標示「補送」 */
  sentOffline: boolean;
  receivedAt: Millis | null;
  doneAt: Millis | null;
  voidedQty: number;
  voids: (ActionRecord & { qty: number })[];
}

export interface CheckLine {
  orderItemId: string;
  name: string;
  categoryName: string;
  qty: number;
  amount: Money;
  sentAt: Millis;
}

/** 同一種付款方式可以出現多筆 */
export interface Payment {
  method: PaymentMethod;
  amount: Money;
}

export interface PaymentCorrection {
  before: Payment[];
  after: Payment[];
  record: ActionRecord;
  /** 是否在日結之後才更正 */
  afterClose: boolean;
}

export interface InvoiceFields {
  number: string | null;
  taxId: string | null;
  carrier: string | null;
  status: 'none' | 'pending' | 'issued' | 'voided';
}

/** 結帳單。type = reversal 是沖銷單，金額為負數 */
export interface Check {
  checkNo: string;
  orderId: string;
  type: 'sale' | 'reversal';
  reversesCheckId: string | null;
  lines: CheckLine[];
  subtotal: Money;
  discountAmount: Money;
  /** 先不收服務費，保留欄位 */
  serviceCharge: Money;
  total: Money;
  payments: Payment[];
  /** 每種付款方式都要有值，沒有就是 0，否則 sum() 會略過這張單 */
  paidByMethod: Record<PaymentMethod, Money>;
  cashReceived: Money;
  change: Money;
  paidAt: Millis;
  businessDate: BusinessDate;
  corrections: PaymentCorrection[];
  refundStatus: 'none' | 'pending' | 'done';
  void: ActionRecord | null;
  invoice: InvoiceFields;
}

export interface CashSession {
  businessDate: BusinessDate;
  openingFloat: Money;
  expectedCash: Money;
  countedCash: Money;
  difference: Money;
  status: 'open' | 'closed';
  closedBy: ActionRecord | null;
}

export interface CashMovement {
  businessDate: BusinessDate;
  direction: 'in' | 'out';
  amount: Money;
  record: ActionRecord;
}

export interface PrintJob {
  kind: 'production' | 'check';
  route: 'serverDirect' | 'lan';
  status: 'queued' | 'sent' | 'printed' | 'failed';
  isReprint: boolean;
  createdAt: Millis;
}
