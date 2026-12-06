export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      customers: {
        Row: {
          building_info: string | null
          created_at: string | null
          default_notes: string | null
          delivery_address: string | null
          favorite_items: Json | null
          first_order_at: string | null
          frequent_notes: Json | null
          id: string
          last_order_at: string | null
          name: string
          phone: string | null
          total_orders: number
          total_spent: number
          updated_at: string | null
        }
        Insert: {
          building_info?: string | null
          created_at?: string | null
          default_notes?: string | null
          delivery_address?: string | null
          favorite_items?: Json | null
          first_order_at?: string | null
          frequent_notes?: Json | null
          id?: string
          last_order_at?: string | null
          name: string
          phone?: string | null
          total_orders?: number
          total_spent?: number
          updated_at?: string | null
        }
        Update: {
          building_info?: string | null
          created_at?: string | null
          default_notes?: string | null
          delivery_address?: string | null
          favorite_items?: Json | null
          first_order_at?: string | null
          frequent_notes?: Json | null
          id?: string
          last_order_at?: string | null
          name?: string
          phone?: string | null
          total_orders?: number
          total_spent?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      daily_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string | null
          date: string
          description: string | null
          id: string
          notes: string | null
          paid_by: string
          recorded_by: string | null
        }
        Insert: {
          amount: number
          category: string
          created_at?: string | null
          date?: string
          description?: string | null
          id?: string
          notes?: string | null
          paid_by?: string
          recorded_by?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string | null
          date?: string
          description?: string | null
          id?: string
          notes?: string | null
          paid_by?: string
          recorded_by?: string | null
        }
        Relationships: []
      }
      delivery_pager_jobs: {
        Row: {
          amount_to_pay: number | null
          building_info: string | null
          created_at: string
          custom_note: string | null
          customer_address: string | null
          customer_name: string
          customer_phone: string | null
          id: string
          instructions: Json | null
          is_prepaid: boolean | null
          order_id: string | null
          printed_at: string | null
          rider_plate: string | null
          status: string
        }
        Insert: {
          amount_to_pay?: number | null
          building_info?: string | null
          created_at?: string
          custom_note?: string | null
          customer_address?: string | null
          customer_name: string
          customer_phone?: string | null
          id?: string
          instructions?: Json | null
          is_prepaid?: boolean | null
          order_id?: string | null
          printed_at?: string | null
          rider_plate?: string | null
          status?: string
        }
        Update: {
          amount_to_pay?: number | null
          building_info?: string | null
          created_at?: string
          custom_note?: string | null
          customer_address?: string | null
          customer_name?: string
          customer_phone?: string | null
          id?: string
          instructions?: Json | null
          is_prepaid?: boolean | null
          order_id?: string | null
          printed_at?: string | null
          rider_plate?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_pager_jobs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_trips: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          order_count: number
          trip_fee: number
        }
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          order_count?: number
          trip_fee?: number
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          order_count?: number
          trip_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "delivery_trips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_absences: {
        Row: {
          absence_date: string
          created_at: string | null
          employee_id: string
          id: string
          points: number
          reason: string | null
        }
        Insert: {
          absence_date?: string
          created_at?: string | null
          employee_id: string
          id?: string
          points?: number
          reason?: string | null
        }
        Update: {
          absence_date?: string
          created_at?: string | null
          employee_id?: string
          id?: string
          points?: number
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_absences_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          address: string | null
          created_at: string | null
          daily_rate: number | null
          hire_date: string
          id: string
          is_active: boolean
          name: string
          phone: string
          position: string | null
          salary: number | null
          updated_at: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string | null
          daily_rate?: number | null
          hire_date?: string
          id?: string
          is_active?: boolean
          name: string
          phone: string
          position?: string | null
          salary?: number | null
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string | null
          daily_rate?: number | null
          hire_date?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string
          position?: string | null
          salary?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      menu_item_extras: {
        Row: {
          additional_price: number
          created_at: string | null
          extra_item_id: string | null
          id: string
          is_active: boolean | null
          is_default: boolean | null
          max_quantity: number | null
          menu_item_id: string | null
          sort_order: number | null
          updated_at: string | null
        }
        Insert: {
          additional_price?: number
          created_at?: string | null
          extra_item_id?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          max_quantity?: number | null
          menu_item_id?: string | null
          sort_order?: number | null
          updated_at?: string | null
        }
        Update: {
          additional_price?: number
          created_at?: string | null
          extra_item_id?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          max_quantity?: number | null
          menu_item_id?: string | null
          sort_order?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_extras_extra_item_id_fkey"
            columns: ["extra_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_extras_extra_item_id_fkey"
            columns: ["extra_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items_with_extras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_extras_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_extras_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items_with_extras"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          aliases: Json | null
          category: Database["public"]["Enums"]["menu_category"]
          combo_members: Json | null
          combo_note_summary: string | null
          combo_slots: Json | null
          combo_type: string | null
          created_at: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          is_combo: boolean
          is_regular: boolean
          is_vegan: boolean
          name_burmese: string
          name_english: string
          name_thai: string | null
          price: number
          quick_note_ids: string[] | null
          requires_addon: boolean
          requires_stock_check: boolean | null
          sensitive_ingredients: string[] | null
          tags: Database["public"]["Enums"]["menu_tags"][] | null
          taste_profile: string | null
        }
        Insert: {
          aliases?: Json | null
          category: Database["public"]["Enums"]["menu_category"]
          combo_members?: Json | null
          combo_note_summary?: string | null
          combo_slots?: Json | null
          combo_type?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_combo?: boolean
          is_regular?: boolean
          is_vegan?: boolean
          name_burmese: string
          name_english: string
          name_thai?: string | null
          price: number
          quick_note_ids?: string[] | null
          requires_addon?: boolean
          requires_stock_check?: boolean | null
          sensitive_ingredients?: string[] | null
          tags?: Database["public"]["Enums"]["menu_tags"][] | null
          taste_profile?: string | null
        }
        Update: {
          aliases?: Json | null
          category?: Database["public"]["Enums"]["menu_category"]
          combo_members?: Json | null
          combo_note_summary?: string | null
          combo_slots?: Json | null
          combo_type?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_combo?: boolean
          is_regular?: boolean
          is_vegan?: boolean
          name_burmese?: string
          name_english?: string
          name_thai?: string | null
          price?: number
          quick_note_ids?: string[] | null
          requires_addon?: boolean
          requires_stock_check?: boolean | null
          sensitive_ingredients?: string[] | null
          tags?: Database["public"]["Enums"]["menu_tags"][] | null
          taste_profile?: string | null
        }
        Relationships: []
      }
      monthly_overheads: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string | null
          description: string
          due_date: string | null
          id: string
          is_recurring: boolean
          month: string
          notes: string | null
          paid_date: string | null
          updated_at: string | null
        }
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string | null
          description: string
          due_date?: string | null
          id?: string
          is_recurring?: boolean
          month: string
          notes?: string | null
          paid_date?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string | null
          description?: string
          due_date?: string | null
          id?: string
          is_recurring?: boolean
          month?: string
          notes?: string | null
          paid_date?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      monthly_sales: {
        Row: {
          created_at: string | null
          delivery_fee: number | null
          id: string
          item_notes: string | null
          menu_item_category:
            | Database["public"]["Enums"]["menu_category"]
            | null
          menu_item_id: string
          menu_item_name_burmese: string
          menu_item_name_english: string | null
          menu_item_price: number
          order_id: string
          order_number: string
          order_type: Database["public"]["Enums"]["order_type"] | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          quantity_sold: number
          sale_date: string
          sale_timestamp: string
          total_revenue: number
        }
        Insert: {
          created_at?: string | null
          delivery_fee?: number | null
          id?: string
          item_notes?: string | null
          menu_item_category?:
            | Database["public"]["Enums"]["menu_category"]
            | null
          menu_item_id: string
          menu_item_name_burmese: string
          menu_item_name_english?: string | null
          menu_item_price: number
          order_id: string
          order_number: string
          order_type?: Database["public"]["Enums"]["order_type"] | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          quantity_sold?: number
          sale_date: string
          sale_timestamp: string
          total_revenue?: number
        }
        Update: {
          created_at?: string | null
          delivery_fee?: number | null
          id?: string
          item_notes?: string | null
          menu_item_category?:
            | Database["public"]["Enums"]["menu_category"]
            | null
          menu_item_id?: string
          menu_item_name_burmese?: string
          menu_item_name_english?: string | null
          menu_item_price?: number
          order_id?: string
          order_number?: string
          order_type?: Database["public"]["Enums"]["order_type"] | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          quantity_sold?: number
          sale_date?: string
          sale_timestamp?: string
          total_revenue?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_sales_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_sales_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items_with_extras"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          delivery_address: string | null
          delivery_fee: number | null
          delivery_fee_paid: boolean
          delivery_provider: string | null
          delivery_trip_id: string | null
          discount_amount: number
          id: string
          item_extra_prices: Json | null
          item_notes: Json | null
          notes: string | null
          order_items: Json
          order_number: string
          order_source: string | null
          order_type: Database["public"]["Enums"]["order_type"]
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          pos_order_status: Database["public"]["Enums"]["pos_order_status"]
          selected_extras: Json | null
          served_by: string | null
          session_token: string | null
          subtotal: number
          table_number: number | null
          total_amount: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_fee_paid?: boolean
          delivery_provider?: string | null
          delivery_trip_id?: string | null
          discount_amount?: number
          id?: string
          item_extra_prices?: Json | null
          item_notes?: Json | null
          notes?: string | null
          order_items?: Json
          order_number: string
          order_source?: string | null
          order_type?: Database["public"]["Enums"]["order_type"]
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pos_order_status?: Database["public"]["Enums"]["pos_order_status"]
          selected_extras?: Json | null
          served_by?: string | null
          session_token?: string | null
          subtotal?: number
          table_number?: number | null
          total_amount?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_fee_paid?: boolean
          delivery_provider?: string | null
          delivery_trip_id?: string | null
          discount_amount?: number
          id?: string
          item_extra_prices?: Json | null
          item_notes?: Json | null
          notes?: string | null
          order_items?: Json
          order_number?: string
          order_source?: string | null
          order_type?: Database["public"]["Enums"]["order_type"]
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pos_order_status?: Database["public"]["Enums"]["pos_order_status"]
          selected_extras?: Json | null
          served_by?: string | null
          session_token?: string | null
          subtotal?: number
          table_number?: number | null
          total_amount?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_delivery_trip_id_fkey"
            columns: ["delivery_trip_id"]
            isOneToOne: false
            referencedRelation: "delivery_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      print_jobs: {
        Row: {
          created_at: string
          customer_name: string | null
          customer_phone: string | null
          delivery_address: string | null
          delivery_fee: number | null
          discount_amount: number | null
          id: string
          items: Json
          note: string | null
          order_no: string
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          printed_at: string | null
          status: string
          subtotal: number | null
          table_no: string | null
          total_amount: number | null
        }
        Insert: {
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          discount_amount?: number | null
          id?: string
          items: Json
          note?: string | null
          order_no: string
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          printed_at?: string | null
          status?: string
          subtotal?: number | null
          table_no?: string | null
          total_amount?: number | null
        }
        Update: {
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          discount_amount?: number | null
          id?: string
          items?: Json
          note?: string | null
          order_no?: string
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          printed_at?: string | null
          status?: string
          subtotal?: number | null
          table_no?: string | null
          total_amount?: number | null
        }
        Relationships: []
      }
      quick_notes: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          label: string
          options: Json | null
          type: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          label: string
          options?: Json | null
          type: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          label?: string
          options?: Json | null
          type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      shop_accounts: {
        Row: {
          allowed_modules: string[]
          created_at: string
          employee_id: string | null
          failed_attempts: number
          id: string
          kind: string
          last_login_at: string | null
          locked_until: string | null
          username: string
        }
        Insert: {
          allowed_modules?: string[]
          created_at?: string
          employee_id?: string | null
          failed_attempts?: number
          id: string
          kind: string
          last_login_at?: string | null
          locked_until?: string | null
          username: string
        }
        Update: {
          allowed_modules?: string[]
          created_at?: string
          employee_id?: string | null
          failed_attempts?: number
          id?: string
          kind?: string
          last_login_at?: string | null
          locked_until?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_accounts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      menu_items_with_extras: {
        Row: {
          aliases: Json | null
          available_extras: Json | null
          category: Database["public"]["Enums"]["menu_category"] | null
          combo_members: Json | null
          combo_note_summary: string | null
          combo_slots: Json | null
          combo_type: string | null
          created_at: string | null
          description: string | null
          id: string | null
          image_url: string | null
          is_active: boolean | null
          is_combo: boolean | null
          is_regular: boolean | null
          is_vegan: boolean | null
          name_burmese: string | null
          name_english: string | null
          name_thai: string | null
          price: number | null
          requires_addon: boolean | null
          sensitive_ingredients: string[] | null
          taste_profile: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      can_use: { Args: { module: string }; Returns: boolean }
      get_customer_dashboard_overview: { Args: never; Returns: Json }
      is_admin: { Args: never; Returns: boolean }
      is_shop: { Args: never; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      jwt_role: { Args: never; Returns: string }
      normalize_delivery_address: {
        Args: { raw_addr: string }
        Returns: string
      }
      recalculate_customer_metrics: {
        Args: { p_customer_id: string }
        Returns: undefined
      }
      revoke_user_sessions: { Args: { target: string }; Returns: undefined }
      search_customers: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          building_info: string
          default_notes: string
          delivery_address: string
          id: string
          name: string
          phone: string
          total_orders: number
        }[]
      }
      shop_account_attempt: { Args: { account_id: string }; Returns: number }
      shop_account_lock: { Args: { account_id: string }; Returns: string }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      expense_category:
        | "ingredients"
        | "utilities"
        | "rent"
        | "salaries"
        | "equipment"
        | "packaging"
        | "delivery"
        | "marketing"
        | "maintenance"
        | "other"
        | "gas"
      menu_category:
        | "Salad"
        | "Other"
        | "Rice"
        | "Noodles"
        | "Drink"
        | "Extra"
        | "Combo"
        | "Snack"
        | "Discontinued"
      menu_tags:
        | "night"
        | "day"
        | "recommend"
        | "best-seller"
        | "signature"
        | "popular"
        | "must-try"
        | "new"
      order_type: "dine_in" | "takeaway" | "delivery"
      payment_method: "unpaid" | "cash" | "qr"
      payment_status: "unpaid" | "paid"
      pos_order_status:
        | "pending"
        | "preparing"
        | "ready"
        | "completed"
        | "cancelled"
        | "refunded"
      serve_type: "Dine-in" | "Pick-up" | "Delivery"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      expense_category: [
        "ingredients",
        "utilities",
        "rent",
        "salaries",
        "equipment",
        "packaging",
        "delivery",
        "marketing",
        "maintenance",
        "other",
        "gas",
      ],
      menu_category: [
        "Salad",
        "Other",
        "Rice",
        "Noodles",
        "Drink",
        "Extra",
        "Combo",
        "Snack",
        "Discontinued",
      ],
      menu_tags: [
        "night",
        "day",
        "recommend",
        "best-seller",
        "signature",
        "popular",
        "must-try",
        "new",
      ],
      order_type: ["dine_in", "takeaway", "delivery"],
      payment_method: ["unpaid", "cash", "qr"],
      payment_status: ["unpaid", "paid"],
      pos_order_status: [
        "pending",
        "preparing",
        "ready",
        "completed",
        "cancelled",
        "refunded",
      ],
      serve_type: ["Dine-in", "Pick-up", "Delivery"],
    },
  },
} as const

