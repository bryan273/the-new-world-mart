import type { ShopperProfile } from './AnomalyRegistry';

export type CheckoutPhase =
  | 'idle'
  | 'browsing'
  | 'scanning_and_bagging'
  | 'awaiting_payment'
  | 'awaiting_change'
  | 'ready_to_hand_bag';

export class CheckoutSession {
  public activeShopper: ShopperProfile | null = null;
  public phase: CheckoutPhase = 'idle';
  public totalItems = 0;
  public scannedCount = 0;
  public baggedCount = 0;
  public totalPrice = 0;
  public cashInspected = false;
  public changeSelected: number | null = null;

  public startBrowsing(shopper: ShopperProfile): void {
    this.activeShopper = shopper;
    this.phase = 'browsing';
    this.totalItems = shopper.items.length;
    this.scannedCount = 0;
    this.baggedCount = 0;
    this.totalPrice = 0;
    this.cashInspected = false;
    this.changeSelected = null;
  }

  public arriveAtCounter(): void {
    if (!this.activeShopper) return;
    this.phase = 'scanning_and_bagging';
  }

  public recordItemScanned(price: number): void {
    if (this.phase !== 'scanning_and_bagging') return;
    this.scannedCount = Math.min(this.totalItems, this.scannedCount + 1);
    this.totalPrice += price;
  }

  public recordItemBagged(): boolean {
    if (this.phase !== 'scanning_and_bagging') return false;
    this.baggedCount = Math.min(this.totalItems, this.baggedCount + 1);
    if (this.baggedCount >= this.totalItems) {
      this.phase = 'awaiting_payment';
      return true;
    }
    return false;
  }

  public inspectPaymentTray(): { isLeafMoney: boolean; tendered: number } {
    if (!this.activeShopper) return { isLeafMoney: false, tendered: 0 };
    this.cashInspected = true;
    const isLeaf =
      this.activeShopper.tell === 'leaf_money' ||
      this.activeShopper.tell === 'blood_leaf_money' ||
      this.activeShopper.tell === 'back_head_twist';
    if (this.phase === 'awaiting_payment') {
      this.phase = 'awaiting_change';
    }
    return { isLeafMoney: isLeaf, tendered: this.activeShopper.tenderedCash };
  }

  public selectChange(amount: number): { exactMatch: boolean; expected: number } {
    if (!this.activeShopper) return { exactMatch: true, expected: 0 };
    this.changeSelected = amount;
    const expected = this.activeShopper.expectedChange;
    this.phase = 'ready_to_hand_bag';
    return { exactMatch: amount === expected, expected };
  }

  public clear(): void {
    this.activeShopper = null;
    this.phase = 'idle';
    this.totalItems = 0;
    this.scannedCount = 0;
    this.baggedCount = 0;
    this.totalPrice = 0;
    this.cashInspected = false;
    this.changeSelected = null;
  }
}
