import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { admin, as, cleanup, clearData, denied, seedUsers, stamp } from './helpers';

let root: Firestore;
let owner: Firestore;
let staff: Firestore;
let kitchen: Firestore;
let fired: Firestore;
let stranger: Firestore;
let anonymous: Firestore;

const item = {
  name: '拿鐵',
  price: 120,
  categoryId: 'coffee',
  station: 'bar',
  optionGroupIds: [],
  soldOut: false,
  sort: 10,
  active: true,
  isSample: true,
};
const group = {
  name: '加料',
  mode: 'multi',
  required: false,
  choices: [{ id: 'a', name: '珍珠', priceDelta: 10 }],
  defaultChoiceIds: [],
  soldOutChoiceIds: [],
  sort: 10,
  active: true,
  isSample: true,
};
const table = { name: 'S1', areaId: null, sort: 10, active: true, isSample: true };
const named = { name: '咖啡', sort: 10, active: true, isSample: false };
const store = { storeName: 'C3', dayCutoffMinutes: 300, skipTables: false };
const member = { name: '小美', pinSalt: 'a'.repeat(32), pinHash: 'b'.repeat(64), active: true, sort: 10 };

beforeAll(() => {
  root = admin();
  owner = as('owner1');
  staff = as('staff1');
  kitchen = as('kitchen1');
  fired = as('fired1');
  stranger = as('nobody');
  anonymous = as(null);
});
afterAll(cleanup);
beforeEach(async () => {
  await clearData();
  await seedUsers(root);
  await Promise.all([
    setDoc(doc(root, 'menuItems/latte'), item),
    setDoc(doc(root, 'optionGroups/topping'), group),
    setDoc(doc(root, 'tables/s1'), table),
    setDoc(doc(root, 'settings/store'), store),
    setDoc(doc(root, 'staff/amy'), member),
  ]);
});

describe('菜單', () => {
  it('店主可以新增和修改', async () => {
    await setDoc(doc(owner, 'categories/coffee'), { ...named, ...stamp('owner1') });
    await setDoc(doc(owner, 'menuItems/mocha'), { ...item, name: '摩卡', ...stamp('owner1') });
    await updateDoc(doc(owner, 'menuItems/latte'), { price: 130, ...stamp('owner1') });
    await updateDoc(doc(owner, 'optionGroups/topping'), { name: '配料', ...stamp('owner1') });
    expect((await getDoc(doc(owner, 'menuItems/latte'))).data()?.price).toBe(130);
  });

  it('員工不能改品名、價格、停用，也不能新增', async () => {
    const latte = doc(staff, 'menuItems/latte');
    await denied(updateDoc(latte, { price: 1, ...stamp('staff1') }));
    await denied(updateDoc(latte, { name: '改名', ...stamp('staff1') }));
    await denied(updateDoc(latte, { active: false, ...stamp('staff1') }));
    await denied(updateDoc(latte, { soldOut: true, price: 1, ...stamp('staff1') }));
    await denied(setDoc(doc(staff, 'menuItems/new'), { ...item, ...stamp('staff1') }));
    await denied(setDoc(doc(staff, 'categories/new'), { ...named, ...stamp('staff1') }));
    await denied(updateDoc(doc(staff, 'optionGroups/topping'), { choices: [], ...stamp('staff1') }));
  });

  it('員工可以標售完', async () => {
    await updateDoc(doc(staff, 'menuItems/latte'), { soldOut: true, ...stamp('staff1') });
    await updateDoc(doc(staff, 'optionGroups/topping'), { soldOutChoiceIds: ['a'], ...stamp('staff1') });
    expect((await getDoc(doc(staff, 'menuItems/latte'))).data()?.soldOut).toBe(true);
  });

  it('不能冒用別人的名義修改', async () => {
    await denied(updateDoc(doc(staff, 'menuItems/latte'), { soldOut: true, ...stamp('owner1') }));
    await denied(updateDoc(doc(owner, 'menuItems/latte'), { price: 130 }));
  });

  it('價格必須是 0 到 100000 的整數', async () => {
    for (const price of [12.5, -1, 100001, '120', null]) {
      await denied(updateDoc(doc(owner, 'menuItems/latte'), { price, ...stamp('owner1') }));
    }
  });

  it('不接受不認識的欄位、製作區或空白名稱', async () => {
    const latte = doc(owner, 'menuItems/latte');
    await denied(updateDoc(latte, { hack: 1, ...stamp('owner1') }));
    await denied(updateDoc(latte, { station: 'roof', ...stamp('owner1') }));
    await denied(updateDoc(latte, { name: '', ...stamp('owner1') }));
  });

  it('2 樓只能看，不能標售完', async () => {
    expect((await getDocs(collection(kitchen, 'menuItems'))).size).toBe(1);
    await denied(updateDoc(doc(kitchen, 'menuItems/latte'), { soldOut: true, ...stamp('kitchen1') }));
  });
});

describe('桌位', () => {
  it('店主可以新增、改名、停用；員工不行', async () => {
    await setDoc(doc(owner, 'areas/sofa'), { ...named, name: '沙發區', ...stamp('owner1') });
    await setDoc(doc(owner, 'tables/w1'), { ...table, name: 'W1', areaId: 'sofa', ...stamp('owner1') });
    await updateDoc(doc(owner, 'tables/s1'), { name: '窗邊', active: false, ...stamp('owner1') });
    await denied(updateDoc(doc(staff, 'tables/s1'), { name: 'X', ...stamp('staff1') }));
    await denied(setDoc(doc(staff, 'tables/x'), { ...table, ...stamp('staff1') }));
    expect((await getDocs(collection(staff, 'tables'))).size).toBe(2);
  });
});

describe('設定、員工名單', () => {
  it('只有店主能改設定，換日時間要合理', async () => {
    const ref = doc(owner, 'settings/store');
    await updateDoc(ref, { dayCutoffMinutes: 240, ...stamp('owner1') });
    for (const bad of [-1, 721, 4.5, '300']) {
      await denied(updateDoc(ref, { dayCutoffMinutes: bad, ...stamp('owner1') }));
    }
    await denied(updateDoc(doc(staff, 'settings/store'), { dayCutoffMinutes: 0, ...stamp('staff1') }));
  });
  it('員工名單：店主可改、員工帳號可讀、2 樓不能讀', async () => {
    await setDoc(doc(owner, 'staff/bob'), { ...member, name: '阿明', ...stamp('owner1') });
    await denied(updateDoc(doc(staff, 'staff/amy'), { pinHash: 'c'.repeat(64), ...stamp('staff1') }));
    expect((await getDocs(collection(staff, 'staff'))).size).toBe(2);
    await denied(getDocs(collection(kitchen, 'staff')));
  });
});

describe('登入帳號', () => {
  const newUser = { name: 'iPad', loginName: 'ipad', role: 'staff', active: true };

  it('店主可以建立和停用其他帳號', async () => {
    await setDoc(doc(owner, 'users/new1'), { ...newUser, ...stamp('owner1') });
    await updateDoc(doc(owner, 'users/staff1'), { active: false, ...stamp('owner1') });
    await denied(getDocs(collection(staff, 'menuItems')));
  });
  it('員工不能把自己變成店主，也不能建立帳號', async () => {
    await denied(updateDoc(doc(staff, 'users/staff1'), { role: 'owner', ...stamp('staff1') }));
    await denied(setDoc(doc(staff, 'users/new1'), { ...newUser, ...stamp('staff1') }));
  });
  it('自己註冊的陌生帳號不能替自己加權限，也看不到任何資料', async () => {
    await denied(
      setDoc(doc(stranger, 'users/nobody'), { ...newUser, role: 'owner', ...stamp('nobody') }),
    );
    for (const name of ['menuItems', 'tables', 'staff', 'users', 'devices', 'orders']) {
      await denied(getDocs(collection(stranger, name)));
    }
    expect((await getDoc(doc(stranger, 'users/nobody'))).exists()).toBe(false);
  });
  it('店主不能停用自己或改掉自己的角色', async () => {
    const me = doc(owner, 'users/owner1');
    await denied(updateDoc(me, { active: false, ...stamp('owner1') }));
    await denied(updateDoc(me, { role: 'staff', ...stamp('owner1') }));
    await updateDoc(me, { name: '老闆', ...stamp('owner1') });
  });
  it('員工只看得到自己的帳號', async () => {
    expect((await getDoc(doc(staff, 'users/staff1'))).exists()).toBe(true);
    await denied(getDoc(doc(staff, 'users/owner1')));
    await denied(getDocs(collection(staff, 'users')));
  });
  it('停用的帳號和沒登入的人什麼都不能讀', async () => {
    await denied(getDocs(collection(fired, 'menuItems')));
    await denied(getDocs(collection(anonymous, 'menuItems')));
  });
});

describe('裝置代號', () => {
  const device = { name: '吧台 iPad', purpose: 'pos', createdBy: 'staff1' };
  it('同一個代號不能被登記兩次', async () => {
    await setDoc(doc(staff, 'devices/A'), { ...device, ...stamp('staff1') });
    await denied(setDoc(doc(staff, 'devices/A'), { ...device, name: '別台', ...stamp('staff1') }));
  });
  it('代號格式要正確，2 樓帳號不能登記', async () => {
    for (const code of ['a', 'I', 'O', 'ABC', '1']) {
      await denied(setDoc(doc(staff, `devices/${code}`), { ...device, ...stamp('staff1') }));
    }
    await denied(
      setDoc(doc(kitchen, 'devices/B'), { ...device, createdBy: 'kitchen1', ...stamp('kitchen1') }),
    );
  });
});

describe('一律禁止', () => {
  it('連店主也不能刪除任何資料', async () => {
    for (const path of ['menuItems/latte', 'optionGroups/topping', 'tables/s1', 'settings/store', 'staff/amy', 'users/staff1']) {
      await denied(deleteDoc(doc(owner, path)));
    }
  });
  it('訂單可以查但還不能寫；沒列出的集合完全拒絕', async () => {
    await setDoc(doc(root, 'orders/o1'), { status: 'open', tableIds: ['s1'] });
    const open = query(
      collection(staff, 'orders'),
      where('status', '==', 'open'),
      where('tableIds', 'array-contains', 's1'),
    );
    expect((await getDocs(open)).size).toBe(1);
    await denied(setDoc(doc(owner, 'orders/o2'), { status: 'open' }));
    await denied(getDoc(doc(owner, 'checks/c1')));
    await denied(setDoc(doc(owner, 'whatever/x'), { a: 1 }));
  });
});
