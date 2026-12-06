export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      additional_income: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["income_category"]
          created_at: string | null
          date: string
          description: string
          id: string
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          recorded_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["income_category"]
          created_at?: string | null
          date?: string
          description: string
          id?: string
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          recorded_by?: string | null
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["income_category"]
          created_at?: string | null
          date?: string
          description?: string
          id?: string
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          recorded_by?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      bonus_config: {
        Row: {
          allowed_absences: number
          created_at: string | null
          created_by: string | null
          effective_from: string
          effective_to: string | null
          id: string
          penalty_tiers: NonNullable<Json>
          pool_percentage: number
        }
        ComputedFields: never
        Insert: {
          allowed_absences?: number
          created_at?: string | null
          created_by?: string | null
          effective_from: string
          effective_to?: string | null
          id?: string
          penalty_tiers?: NonNullable<Json>
          pool_percentage?: number
        }
        Update: {
          allowed_absences?: number
          created_at?: string | null
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          penalty_tiers?: NonNullable<Json>
          pool_percentage?: number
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
        ComputedFields: never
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
      daily_cash: {
        Row: {
          card_sales: number
          cash_collected: number
          cash_deposited: number
          cash_sales: number
          cash_shortage: number | null
          closing_balance: number
          created_at: string | null
          date: string
          id: string
          notes: string | null
          online_sales: number
          opening_balance: number
          updated_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          card_sales?: number
          cash_collected?: number
          cash_deposited?: number
          cash_sales?: number
          cash_shortage?: never
          closing_balance?: number
          created_at?: string | null
          date?: string
          id?: string
          notes?: string | null
          online_sales?: number
          opening_balance?: number
          updated_at?: string | null
          verified_by?: string | null
        }
        Update: {
          card_sales?: number
          cash_collected?: number
          cash_deposited?: number
          cash_sales?: number
          cash_shortage?: never
          closing_balance?: number
          created_at?: string | null
          date?: string
          id?: string
          notes?: string | null
          online_sales?: number
          opening_balance?: number
          updated_at?: string | null
          verified_by?: string | null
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      employee_bonus_log: {
        Row: {
          absence_points: number
          base_bonus_amount: number
          bonus_month: string
          bonus_paid: boolean | null
          calculated_at: string | null
          config_snapshot: NonNullable<Json>
          created_at: string | null
          employee_id: string
          employee_share_percentage: number
          final_bonus_amount: number
          id: string
          paid_date: string | null
          penalty_percentage: number | null
          total_bonus_pool: number
        }
        ComputedFields: never
        Insert: {
          absence_points?: number
          base_bonus_amount: number
          bonus_month: string
          bonus_paid?: boolean | null
          calculated_at?: string | null
          config_snapshot: NonNullable<Json>
          created_at?: string | null
          employee_id: string
          employee_share_percentage: number
          final_bonus_amount: number
          id?: string
          paid_date?: string | null
          penalty_percentage?: number | null
          total_bonus_pool: number
        }
        Update: {
          absence_points?: number
          base_bonus_amount?: number
          bonus_month?: string
          bonus_paid?: boolean | null
          calculated_at?: string | null
          config_snapshot?: NonNullable<Json>
          created_at?: string | null
          employee_id?: string
          employee_share_percentage?: number
          final_bonus_amount?: number
          id?: string
          paid_date?: string | null
          penalty_percentage?: number | null
          total_bonus_pool?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_bonus_log_employee_id_fkey"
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
        ComputedFields: never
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
      inventory_items: {
        Row: {
          base_quantity_per_unit: number
          base_unit: string
          category: string
          cost_per_unit: number
          created_at: string | null
          default_vendor_id: string | null
          id: string
          image_url: string | null
          is_regular: boolean | null
          name_burmese: string
          name_english: string
          order_cycle_days: number
          quantity: number | null
          threshold: number | null
          unit: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          base_quantity_per_unit?: number
          base_unit?: string
          category?: string
          cost_per_unit?: number
          created_at?: string | null
          default_vendor_id?: string | null
          id?: string
          image_url?: string | null
          is_regular?: boolean | null
          name_burmese: string
          name_english: string
          order_cycle_days?: number
          quantity?: number | null
          threshold?: number | null
          unit?: string
          updated_at?: string | null
        }
        Update: {
          base_quantity_per_unit?: number
          base_unit?: string
          category?: string
          cost_per_unit?: number
          created_at?: string | null
          default_vendor_id?: string | null
          id?: string
          image_url?: string | null
          is_regular?: boolean | null
          name_burmese?: string
          name_english?: string
          order_cycle_days?: number
          quantity?: number | null
          threshold?: number | null
          unit?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_default_vendor_id_fkey"
            columns: ["default_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_stock_audits: {
        Row: {
          actual_closing_qty: number
          audit_date: string
          audited_by: string | null
          created_at: string | null
          id: string
          inventory_item_id: string
          theoretical_closing_qty: number
          variance_cost: number
          variance_qty: number | null
          waste_reason: string | null
        }
        ComputedFields: never
        Insert: {
          actual_closing_qty: number
          audit_date?: string
          audited_by?: string | null
          created_at?: string | null
          id?: string
          inventory_item_id: string
          theoretical_closing_qty: number
          variance_cost?: number
          variance_qty?: never
          waste_reason?: string | null
        }
        Update: {
          actual_closing_qty?: number
          audit_date?: string
          audited_by?: string | null
          created_at?: string | null
          id?: string
          inventory_item_id?: string
          theoretical_closing_qty?: number
          variance_cost?: number
          variance_qty?: never
          waste_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_stock_audits_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_unit_conversions: {
        Row: {
          created_at: string | null
          id: string
          inventory_item_id: string
          multiplier_to_base: number
          notes: string | null
          unit_code: string
          units_per_purchase_pack: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          inventory_item_id: string
          multiplier_to_base: number
          notes?: string | null
          unit_code: string
          units_per_purchase_pack?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          inventory_item_id?: string
          multiplier_to_base?: number
          notes?: string | null
          unit_code?: string
          units_per_purchase_pack?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "item_unit_conversions_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_unit_conversions_unit_code_fkey"
            columns: ["unit_code"]
            isOneToOne: false
            referencedRelation: "measurement_units"
            referencedColumns: ["code"]
          },
        ]
      }
      kitchen_prep_logs: {
        Row: {
          batches_produced: number
          created_at: string | null
          id: string
          log_date: string
          quantity_produced: number
          recipe_id: string
          recorded_by: string | null
          unit: string
          waste_quantity: number
          waste_reason: string | null
        }
        ComputedFields: never
        Insert: {
          batches_produced?: number
          created_at?: string | null
          id?: string
          log_date?: string
          quantity_produced: number
          recipe_id: string
          recorded_by?: string | null
          unit: string
          waste_quantity?: number
          waste_reason?: string | null
        }
        Update: {
          batches_produced?: number
          created_at?: string | null
          id?: string
          log_date?: string
          quantity_produced?: number
          recipe_id?: string
          recorded_by?: string | null
          unit?: string
          waste_quantity?: number
          waste_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_prep_logs_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      market_list: {
        Row: {
          added_at: string | null
          added_by: string | null
          custom_item_name: string | null
          id: string
          inventory_item_id: string | null
          is_ordered: boolean | null
          notes: string | null
          order_id: string | null
          ordered_at: string | null
          quantity: number
          unit: string
          updated_at: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string | null
          added_by?: string | null
          custom_item_name?: string | null
          id?: string
          inventory_item_id?: string | null
          is_ordered?: boolean | null
          notes?: string | null
          order_id?: string | null
          ordered_at?: string | null
          quantity?: number
          unit: string
          updated_at?: string | null
          vendor_id?: string | null
        }
        Update: {
          added_at?: string | null
          added_by?: string | null
          custom_item_name?: string | null
          id?: string
          inventory_item_id?: string | null
          is_ordered?: boolean | null
          notes?: string | null
          order_id?: string | null
          ordered_at?: string | null
          quantity?: number
          unit?: string
          updated_at?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_list_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_list_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      measurement_units: {
        Row: {
          base_unit_code: string | null
          code: string
          default_base_multiplier: number | null
          name_burmese: string
          name_english: string
          unit_category: string
        }
        ComputedFields: never
        Insert: {
          base_unit_code?: string | null
          code: string
          default_base_multiplier?: number | null
          name_burmese: string
          name_english: string
          unit_category: string
        }
        Update: {
          base_unit_code?: string | null
          code?: string
          default_base_multiplier?: number | null
          name_burmese?: string
          name_english?: string
          unit_category?: string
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      order_requests: {
        Row: {
          clean_address: string | null
          clean_building_info: string | null
          created_at: string | null
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delivery_address: string
          delivery_fee: number
          expires_at: string | null
          final_order_id: string | null
          has_uncertain_items: boolean | null
          id: string
          item_extra_prices: Json | null
          item_notes: Json | null
          items: NonNullable<Json>
          notes: string | null
          payment_slip_url: string | null
          payment_submitted_at: string | null
          payment_type: string | null
          request_number: string
          session_token: string
          status: string
          stock_checked_at: string | null
          stock_rejection_reason: string | null
          stock_status: string
          subtotal: number
          total_amount: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          clean_address?: string | null
          clean_building_info?: string | null
          created_at?: string | null
          customer_id?: string | null
          customer_name: string
          customer_phone: string
          delivery_address: string
          delivery_fee?: number
          expires_at?: string | null
          final_order_id?: string | null
          has_uncertain_items?: boolean | null
          id?: string
          item_extra_prices?: Json | null
          item_notes?: Json | null
          items?: NonNullable<Json>
          notes?: string | null
          payment_slip_url?: string | null
          payment_submitted_at?: string | null
          payment_type?: string | null
          request_number: string
          session_token: string
          status?: string
          stock_checked_at?: string | null
          stock_rejection_reason?: string | null
          stock_status?: string
          subtotal?: number
          total_amount?: number
          updated_at?: string | null
        }
        Update: {
          clean_address?: string | null
          clean_building_info?: string | null
          created_at?: string | null
          customer_id?: string | null
          customer_name?: string
          customer_phone?: string
          delivery_address?: string
          delivery_fee?: number
          expires_at?: string | null
          final_order_id?: string | null
          has_uncertain_items?: boolean | null
          id?: string
          item_extra_prices?: Json | null
          item_notes?: Json | null
          items?: NonNullable<Json>
          notes?: string | null
          payment_slip_url?: string | null
          payment_submitted_at?: string | null
          payment_type?: string | null
          request_number?: string
          session_token?: string
          status?: string
          stock_checked_at?: string | null
          stock_rejection_reason?: string | null
          stock_status?: string
          subtotal?: number
          total_amount?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_requests_final_order_id_fkey"
            columns: ["final_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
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
          order_items: NonNullable<Json>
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
        ComputedFields: never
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
          order_items?: NonNullable<Json>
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
          order_items?: NonNullable<Json>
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
          items: NonNullable<Json>
          note: string | null
          order_no: string
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          printed_at: string | null
          status: string
          subtotal: number | null
          table_no: string | null
          total_amount: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          discount_amount?: number | null
          id?: string
          items: NonNullable<Json>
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
          items?: NonNullable<Json>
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
      procurement_order_items: {
        Row: {
          created_at: string | null
          custom_item_name: string | null
          id: string
          inventory_item_id: string | null
          is_missed: boolean | null
          market_list_item_id: string | null
          notes: string | null
          order_id: string | null
          quantity: number
          received: boolean | null
          received_quantity: number | null
          total_price: number | null
          unit: string
          unit_price: number | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          custom_item_name?: string | null
          id?: string
          inventory_item_id?: string | null
          is_missed?: boolean | null
          market_list_item_id?: string | null
          notes?: string | null
          order_id?: string | null
          quantity: number
          received?: boolean | null
          received_quantity?: number | null
          total_price?: number | null
          unit: string
          unit_price?: number | null
          vendor_id?: string | null
        }
        Update: {
          created_at?: string | null
          custom_item_name?: string | null
          id?: string
          inventory_item_id?: string | null
          is_missed?: boolean | null
          market_list_item_id?: string | null
          notes?: string | null
          order_id?: string | null
          quantity?: number
          received?: boolean | null
          received_quantity?: number | null
          total_price?: number | null
          unit?: string
          unit_price?: number | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "procurement_order_items_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_order_items_market_list_item_id_fkey"
            columns: ["market_list_item_id"]
            isOneToOne: false
            referencedRelation: "market_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "procurement_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_order_items_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_orders: {
        Row: {
          arrived_at: string | null
          confirmed_at: string | null
          created_at: string | null
          estimated_arrival: string | null
          id: string
          notes: string | null
          order_number: string | null
          status: string
          total_items: number | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          confirmed_at?: string | null
          created_at?: string | null
          estimated_arrival?: string | null
          id?: string
          notes?: string | null
          order_number?: string | null
          status?: string
          total_items?: number | null
          vendor_id?: string | null
        }
        Update: {
          arrived_at?: string | null
          confirmed_at?: string | null
          created_at?: string | null
          estimated_arrival?: string | null
          id?: string
          notes?: string | null
          order_number?: string | null
          status?: string
          total_items?: number | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "procurement_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
      recipe_components: {
        Row: {
          component_type: string
          created_at: string | null
          id: string
          inventory_item_id: string | null
          notes: string | null
          parent_recipe_id: string
          quantity: number
          sort_order: number | null
          sub_recipe_id: string | null
          unit: string
          waste_percentage: number
        }
        ComputedFields: never
        Insert: {
          component_type: string
          created_at?: string | null
          id?: string
          inventory_item_id?: string | null
          notes?: string | null
          parent_recipe_id: string
          quantity: number
          sort_order?: number | null
          sub_recipe_id?: string | null
          unit: string
          waste_percentage?: number
        }
        Update: {
          component_type?: string
          created_at?: string | null
          id?: string
          inventory_item_id?: string | null
          notes?: string | null
          parent_recipe_id?: string
          quantity?: number
          sort_order?: number | null
          sub_recipe_id?: string | null
          unit?: string
          waste_percentage?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_components_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_components_parent_recipe_id_fkey"
            columns: ["parent_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_components_sub_recipe_id_fkey"
            columns: ["sub_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_components_unit_fkey"
            columns: ["unit"]
            isOneToOne: false
            referencedRelation: "measurement_units"
            referencedColumns: ["code"]
          },
        ]
      }
      recipes: {
        Row: {
          created_at: string | null
          id: string
          image_url: string | null
          instructions_burmese: string | null
          instructions_english: string | null
          is_active: boolean
          menu_item_id: string | null
          name_burmese: string
          name_english: string
          notes: string | null
          prep_time_minutes: number | null
          recipe_type: string
          shelf_life_days: number | null
          updated_at: string | null
          yield_quantity: number
          yield_unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          image_url?: string | null
          instructions_burmese?: string | null
          instructions_english?: string | null
          is_active?: boolean
          menu_item_id?: string | null
          name_burmese: string
          name_english: string
          notes?: string | null
          prep_time_minutes?: number | null
          recipe_type: string
          shelf_life_days?: number | null
          updated_at?: string | null
          yield_quantity?: number
          yield_unit?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          image_url?: string | null
          instructions_burmese?: string | null
          instructions_english?: string | null
          is_active?: boolean
          menu_item_id?: string | null
          name_burmese?: string
          name_english?: string
          notes?: string | null
          prep_time_minutes?: number | null
          recipe_type?: string
          shelf_life_days?: number | null
          updated_at?: string | null
          yield_quantity?: number
          yield_unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipes_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: true
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipes_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: true
            referencedRelation: "menu_items_with_extras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipes_yield_unit_fkey"
            columns: ["yield_unit"]
            isOneToOne: false
            referencedRelation: "measurement_units"
            referencedColumns: ["code"]
          },
        ]
      }
      table_sessions: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          last_activity: string | null
          session_token: string
          status: string | null
          table_number: number
          total_amount: number | null
          total_bills: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          last_activity?: string | null
          session_token: string
          status?: string | null
          table_number: number
          total_amount?: number | null
          total_bills?: number | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          last_activity?: string | null
          session_token?: string
          status?: string | null
          table_number?: number
          total_amount?: number | null
          total_bills?: number | null
        }
        Relationships: []
      }
      vendors: {
        Row: {
          created_at: string | null
          id: string
          line_id: string | null
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          line_id?: string | null
          name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          line_id?: string | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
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
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      calculate_monthly_employee_bonuses: {
        Args: { p_bonus_month: string }
        Returns: {
          out_employee_id: string
          out_final_bonus: number
        }[]
      }
      delete_expired_payment_slips: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      explode_recipe_bom: {
        Args: { target_recipe_id: string }
        Returns: {
          inventory_item_id: string
          name_burmese: string
          name_english: string
          purchase_unit: string
          total_cost: number
          total_purchase_units_required: number
          unit_cost: number
          vendor_id: string
        }[]
      }
      get_customer_dashboard_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      normalize_delivery_address: {
        Args: { raw_addr: string }
        Returns: string
      }
      recalculate_customer_metrics: {
        Args: { p_customer_id: string }
        Returns: undefined
      }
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
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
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
      income_category:
        | "dine_in"
        | "takeaway"
        | "delivery"
        | "subscription"
        | "other"
      ingredient_category:
        | "meat"
        | "vegetable"
        | "dry goods"
        | "dairy"
        | "spices"
        | "condiments"
        | "others"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      income_category: [
        "dine_in",
        "takeaway",
        "delivery",
        "subscription",
        "other",
      ],
      ingredient_category: [
        "meat",
        "vegetable",
        "dry goods",
        "dairy",
        "spices",
        "condiments",
        "others",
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
