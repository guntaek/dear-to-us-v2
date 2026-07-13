// DB 스키마와 1:1 대응하는 타입.
// 추후 `npx supabase gen types typescript` 로 자동생성으로 교체 가능.

export type UserRole = "admin" | "staff";
export type PaymentMethod = "cash" | "card" | "transfer" | "etc";
export type StockChange = "in" | "out" | "adjust";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "현금",
  card: "카드",
  transfer: "계좌이체",
  etc: "기타",
};

// 주의: Supabase 제네릭(GenericTable.Row)은 Row가 Record<string, unknown> 에
// 할당 가능하길 요구한다. interface 는 암묵적 인덱스 시그니처가 없어 이 제약을
// 통과하지 못하고 쿼리 결과가 never 로 무너지므로, 반드시 type 별칭을 사용한다.
export type Branch = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
};

export type Profile = {
  id: string;
  branch_id: string | null;
  role: UserRole;
  name: string;
  created_at: string;
};

export type Sale = {
  id: string;
  branch_id: string;
  sold_at: string;
  class_time: string | null;
  item_name: string | null;
  amount: number;
  custom_order_amount: number;
  reservation_amount: number;
  as_amount: number;
  quantity: number;
  payment_method: PaymentMethod;
  staff_id: string;
  memo: string | null;
  created_at: string;
};

export type InventoryItem = {
  id: string;
  branch_id: string;
  item_name: string;
  ring_size: string | null;
  material: string | null;
  quantity: number;
  low_stock_threshold: number;
  note: string | null;
  updated_at: string;
};

export type InventoryLog = {
  id: string;
  inventory_id: string;
  branch_id: string;
  change_type: StockChange;
  change_qty: number;
  reason: string | null;
  staff_id: string | null;
  created_at: string;
};

// createServerClient/createBrowserClient 제네릭에 넘기는 최소 Database 타입.
// 정밀한 행/삽입 타입이 필요하면 supabase gen types 로 교체.
export type Database = {
  public: {
    Tables: {
      branches: { Row: Branch; Insert: Partial<Branch>; Update: Partial<Branch>; Relationships: [] };
      profiles: { Row: Profile; Insert: Partial<Profile>; Update: Partial<Profile>; Relationships: [] };
      sales: { Row: Sale; Insert: Partial<Sale>; Update: Partial<Sale>; Relationships: [] };
      inventory: { Row: InventoryItem; Insert: Partial<InventoryItem>; Update: Partial<InventoryItem>; Relationships: [] };
      inventory_logs: { Row: InventoryLog; Insert: Partial<InventoryLog>; Update: Partial<InventoryLog>; Relationships: [] };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_sale: {
        Args: {
          p_amount: number;
          p_payment_method: PaymentMethod;
          p_sold_at?: string;
          p_class_time?: string | null;
          p_memo?: string | null;
          p_branch_id?: string | null;
          p_custom_order_amount?: number;
          p_stock_items?: { inventory_id: string; qty: number }[];
          p_reservation_amount?: number;
          p_as_amount?: number;
        };
        Returns: string;
      };
      adjust_stock: {
        Args: {
          p_inventory_id: string;
          p_change_type: StockChange;
          p_quantity: number;
          p_reason?: string | null;
        };
        Returns: undefined;
      };
      my_sales: {
        Args: { p_from?: string; p_to?: string };
        Returns: {
          id: string;
          sold_at: string;
          class_time: string | null;
          payment_method: PaymentMethod;
          memo: string | null;
          amount: number;
          custom_order_amount: number;
          reservation_amount: number;
          as_amount: number;
          created_at: string;
        }[];
      };
      my_sales_stock: {
        Args: { p_from?: string; p_to?: string };
        Returns: {
          sale_id: string;
          item_name: string;
          ring_size: string | null;
          material: string | null;
          qty: number;
        }[];
      };
      delete_my_sale: {
        Args: { p_sale_id: string };
        Returns: undefined;
      };
      update_my_sale: {
        Args: {
          p_sale_id: string;
          p_sold_at: string;
          p_class_time: string | null;
          p_payment_method: PaymentMethod;
          p_memo: string | null;
          p_amount?: number | null;
          p_custom_order_amount?: number | null;
          p_reservation_amount?: number | null;
          p_as_amount?: number | null;
        };
        Returns: undefined;
      };
    };
    Enums: {
      user_role: UserRole;
      payment_method: PaymentMethod;
      stock_change: StockChange;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
