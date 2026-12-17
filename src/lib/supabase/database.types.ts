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
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_errors: {
        Row: {
          created_at: string
          digest: string | null
          id: number
          kind: string
          message: string
          notified: boolean
          path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          digest?: string | null
          id?: number
          kind: string
          message: string
          notified?: boolean
          path?: string | null
        }
        Update: {
          created_at?: string
          digest?: string | null
          id?: number
          kind?: string
          message?: string
          notified?: boolean
          path?: string | null
        }
        Relationships: []
      }
      appointment_staff: {
        Row: {
          appointment_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          user_id: string
        }
        Update: {
          appointment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_staff_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          address: string | null
          city: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          customer_name: string | null
          customer_whatsapp: string | null
          ends_at: string
          id: string
          kind: Database["public"]["Enums"]["appointment_kind"]
          notes: string | null
          overdue_notified_at: string | null
          quote_id: string | null
          rescheduled_count: number
          responsible_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          store_id: string
          title: string
          updated_at: string
          appointment_label: string | null
        }
        ComputedFields: "appointment_label"
        Insert: {
          address?: string | null
          city?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          customer_whatsapp?: string | null
          ends_at: string
          id?: string
          kind: Database["public"]["Enums"]["appointment_kind"]
          notes?: string | null
          overdue_notified_at?: string | null
          quote_id?: string | null
          rescheduled_count?: number
          responsible_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          store_id: string
          title: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          customer_whatsapp?: string | null
          ends_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["appointment_kind"]
          notes?: string | null
          overdue_notified_at?: string | null
          quote_id?: string | null
          rescheduled_count?: number
          responsible_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          store_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "solar_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          created_at: string | null
          data: Json | null
          entity: string | null
          entity_id: string | null
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          created_at?: string | null
          data?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: number
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string | null
          data?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: number
        }
        Relationships: []
      }
      banners: {
        Row: {
          active: boolean | null
          area: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          id: string
          image_path: string
          link: string | null
          mobile_image_path: string | null
          sort_order: number | null
          subtitle: string | null
          title: string | null
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          area?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          image_path: string
          link?: string | null
          mobile_image_path?: string | null
          sort_order?: number | null
          subtitle?: string | null
          title?: string | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          active?: boolean | null
          area?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          image_path?: string
          link?: string | null
          mobile_image_path?: string | null
          sort_order?: number | null
          subtitle?: string | null
          title?: string | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          quantity: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          quantity: number
          variant_id: string
        }
        Update: {
          cart_id?: string
          quantity?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          coupon_id: string | null
          id: string
          session_id: string | null
          store_id: string
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          coupon_id?: string | null
          id?: string
          session_id?: string | null
          store_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          coupon_id?: string | null
          id?: string
          session_id?: string | null
          store_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "carts_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "carts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          active: boolean | null
          area: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          description: string | null
          icon: string | null
          id: string
          name: string
          site_visible: boolean
          slug: string
          sort_order: number | null
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          area?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          site_visible?: boolean
          slug: string
          sort_order?: number | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          active?: boolean | null
          area?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          site_visible?: boolean
          slug?: string
          sort_order?: number | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: []
      }
      change_log: {
        Row: {
          actor: string | null
          at: string
          changes: NonNullable<Json>
          id: number
          op: string
          row_key: string
          table_name: string
          via: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          at?: string
          changes: NonNullable<Json>
          id?: number
          op: string
          row_key: string
          table_name: string
          via?: string | null
        }
        Update: {
          actor?: string | null
          at?: string
          changes?: NonNullable<Json>
          id?: number
          op?: string
          row_key?: string
          table_name?: string
          via?: string | null
        }
        Relationships: []
      }
      commission_payouts: {
        Row: {
          adjustment_cents: number
          commission_cents: number
          min_kind: string
          min_value: number
          mob_bp: number
          mob_cents: number
          month: string
          paid_at: string
          paid_by: string | null
          sales_count: number
          sol_bp: number
          sol_cents: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          adjustment_cents?: number
          commission_cents: number
          min_kind?: string
          min_value?: number
          mob_bp?: number
          mob_cents?: number
          month: string
          paid_at?: string
          paid_by?: string | null
          sales_count?: number
          sol_bp?: number
          sol_cents?: number
          user_id: string
        }
        Update: {
          adjustment_cents?: number
          commission_cents?: number
          min_kind?: string
          min_value?: number
          mob_bp?: number
          mob_cents?: number
          month?: string
          paid_at?: string
          paid_by?: string | null
          sales_count?: number
          sol_bp?: number
          sol_cents?: number
          user_id?: string
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string | null
          order_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          created_at?: string | null
          order_id: string
          user_id?: string | null
        }
        Update: {
          coupon_id?: string
          created_at?: string | null
          order_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_stores: {
        Row: {
          coupon_id: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          store_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          store_id: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          coupon_id?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupon_stores_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_stores_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean | null
          category_id: string | null
          code: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          description: string | null
          ends_at: string | null
          id: string
          kind: Database["public"]["Enums"]["coupon_kind"]
          max_uses: number | null
          max_uses_per_user: number | null
          min_subtotal_cents: number | null
          product_id: string | null
          scope: Database["public"]["Enums"]["coupon_scope"]
          starts_at: string | null
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          value: number
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          category_id?: string | null
          code: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["coupon_kind"]
          max_uses?: number | null
          max_uses_per_user?: number | null
          min_subtotal_cents?: number | null
          product_id?: string | null
          scope?: Database["public"]["Enums"]["coupon_scope"]
          starts_at?: string | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          value: number
          variant_id?: string | null
        }
        Update: {
          active?: boolean | null
          category_id?: string | null
          code?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["coupon_kind"]
          max_uses?: number | null
          max_uses_per_user?: number | null
          min_subtotal_cents?: number | null
          product_id?: string | null
          scope?: Database["public"]["Enums"]["coupon_scope"]
          starts_at?: string | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          value?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupons_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "coupons_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      featured_products: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          product_id: string
          sort_order: number | null
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          product_id: string
          sort_order?: number | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          product_id?: string
          sort_order?: number | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "featured_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      home_popup: {
        Row: {
          active: boolean
          allow_reply: boolean
          created_at: string | null
          created_by: string | null
          created_via: string | null
          cta_link: string | null
          cta_text: string | null
          id: number
          instagram_url: string | null
          media_path: string | null
          media_type: string | null
          updated_at: string
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allow_reply?: boolean
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          cta_link?: string | null
          cta_text?: string | null
          id?: number
          instagram_url?: string | null
          media_path?: string | null
          media_type?: string | null
          updated_at?: string
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          active?: boolean
          allow_reply?: boolean
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          cta_link?: string | null
          cta_text?: string | null
          id?: number
          instagram_url?: string | null
          media_path?: string | null
          media_type?: string | null
          updated_at?: string
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          actor: string | null
          created_at: string | null
          id: number
          invoice_mime: string | null
          invoice_name: string | null
          invoice_number: string | null
          invoice_path: string | null
          note: string | null
          order_id: string | null
          quantity: number
          reason: Database["public"]["Enums"]["movement_reason"]
          solar_quote_id: string | null
          store_id: string
          transfer_id: string | null
          unit_cost_cents: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string | null
          id?: number
          invoice_mime?: string | null
          invoice_name?: string | null
          invoice_number?: string | null
          invoice_path?: string | null
          note?: string | null
          order_id?: string | null
          quantity: number
          reason: Database["public"]["Enums"]["movement_reason"]
          solar_quote_id?: string | null
          store_id?: string
          transfer_id?: string | null
          unit_cost_cents?: number | null
          variant_id: string
        }
        Update: {
          actor?: string | null
          created_at?: string | null
          id?: number
          invoice_mime?: string | null
          invoice_name?: string | null
          invoice_number?: string | null
          invoice_path?: string | null
          note?: string | null
          order_id?: string | null
          quantity?: number
          reason?: Database["public"]["Enums"]["movement_reason"]
          solar_quote_id?: string | null
          store_id?: string
          transfer_id?: string | null
          unit_cost_cents?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_solar_quote_id_fkey"
            columns: ["solar_quote_id"]
            isOneToOne: false
            referencedRelation: "solar_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_items: {
        Row: {
          created_at: string
          kit_id: string
          part_id: string
          quantity: number
          sort_order: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kit_id: string
          part_id: string
          quantity: number
          sort_order?: number
          unit?: string
        }
        Update: {
          created_at?: string
          kit_id?: string
          part_id?: string
          quantity?: number
          sort_order?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_items_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_items_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          id: number
          source: string
          user_agent: string | null
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          id?: never
          source: string
          user_agent?: string | null
          user_id: string
          version: string
        }
        Update: {
          accepted_at?: string
          id?: never
          source?: string
          user_agent?: string | null
          user_id?: string
          version?: string
        }
        Relationships: []
      }
      newsletter_subscribers: {
        Row: {
          active: boolean | null
          created_at: string | null
          email: string
          unsubscribe_token: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          email: string
          unsubscribe_token?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          email?: string
          unsubscribe_token?: string
          user_id?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          product_name: string
          quantity: number
          unit_price_cents: number
          variant_id: string
          variant_name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          order_id: string
          product_name: string
          quantity: number
          unit_price_cents: number
          variant_id: string
          variant_name: string
        }
        Update: {
          id?: string
          order_id?: string
          product_name?: string
          quantity?: number
          unit_price_cents?: number
          variant_id?: string
          variant_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: NonNullable<Json>
          channel: string
          coupon_id: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          customer: NonNullable<Json>
          delivery: Database["public"]["Enums"]["delivery_method"]
          delivery_fee_cents: number
          discount_cents: number
          id: string
          interest_free_installments: number | null
          invoice_number: string | null
          max_installments: number | null
          note: string | null
          number: number
          paid_at: string | null
          paid_installments: number | null
          paid_with: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          pix_discount_cents: number
          receipt_token: string
          release_token_id: string | null
          reserved_until: string | null
          seller_id: string | null
          service_area_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          store_id: string
          subtotal_cents: number
          total_cents: number
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address: NonNullable<Json>
          channel?: string
          coupon_id?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          customer: NonNullable<Json>
          delivery: Database["public"]["Enums"]["delivery_method"]
          delivery_fee_cents?: number
          discount_cents?: number
          id?: string
          interest_free_installments?: number | null
          invoice_number?: string | null
          max_installments?: number | null
          note?: string | null
          number?: number
          paid_at?: string | null
          paid_installments?: number | null
          paid_with?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          pix_discount_cents?: number
          receipt_token?: string
          release_token_id?: string | null
          reserved_until?: string | null
          seller_id?: string | null
          service_area_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          store_id?: string
          subtotal_cents: number
          total_cents: number
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string | null
        }
        Update: {
          address?: NonNullable<Json>
          channel?: string
          coupon_id?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          customer?: NonNullable<Json>
          delivery?: Database["public"]["Enums"]["delivery_method"]
          delivery_fee_cents?: number
          discount_cents?: number
          id?: string
          interest_free_installments?: number | null
          invoice_number?: string | null
          max_installments?: number | null
          note?: string | null
          number?: number
          paid_at?: string | null
          paid_installments?: number | null
          paid_with?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          pix_discount_cents?: number
          receipt_token?: string
          release_token_id?: string | null
          reserved_until?: string | null
          seller_id?: string | null
          service_area_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          store_id?: string
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_release_token_id_fkey"
            columns: ["release_token_id"]
            isOneToOne: false
            referencedRelation: "sale_release_tokens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_service_area_id_fkey"
            columns: ["service_area_id"]
            isOneToOne: false
            referencedRelation: "service_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          payload: NonNullable<Json>
          payment_id: string | null
          provider_event_id: string
          received_at: string | null
        }
        ComputedFields: never
        Insert: {
          payload: NonNullable<Json>
          payment_id?: string | null
          provider_event_id: string
          received_at?: string | null
        }
        Update: {
          payload?: NonNullable<Json>
          payment_id?: string | null
          provider_event_id?: string
          received_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          confirmed_by: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          id: string
          installments: number | null
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          provider_data: Json | null
          provider_payment_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          confirmed_by?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          installments?: number | null
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          provider_data?: Json | null
          provider_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          amount_cents?: number
          confirmed_by?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          installments?: number | null
          method?: Database["public"]["Enums"]["payment_method"]
          order_id?: string
          provider_data?: Json | null
          provider_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          id: string
          product_id: string
          sort_order: number | null
          storage_path: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          alt?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          product_id: string
          sort_order?: number | null
          storage_path: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          variant_id?: string | null
        }
        Update: {
          alt?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          product_id?: string
          sort_order?: number | null
          storage_path?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          active: boolean | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          id: string
          min_stock: number | null
          name: string
          price_cents: number
          product_id: string
          promo_price_cents: number | null
          reserved: number
          sku: string | null
          stock: number
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          min_stock?: number | null
          name?: string
          price_cents: number
          product_id: string
          promo_price_cents?: number | null
          reserved?: number
          sku?: string | null
          stock?: number
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          min_stock?: number | null
          name?: string
          price_cents?: number
          product_id?: string
          promo_price_cents?: number | null
          reserved?: number
          sku?: string | null
          stock?: number
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean | null
          binho_note: string | null
          binho_pick: boolean
          brand: string | null
          category_id: string | null
          code: number
          created_at: string | null
          created_by: string | null
          created_via: string | null
          description: string | null
          free_shipping: boolean
          id: string
          interest_free_installments: number | null
          max_installments: number | null
          name: string
          pix_discount_pct: number | null
          quote_only: boolean
          shipping_extra_cents: number
          slug: string
          specs: Json | null
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          video_path: string | null
          warranty: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          binho_note?: string | null
          binho_pick?: boolean
          brand?: string | null
          category_id?: string | null
          code?: number
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          description?: string | null
          free_shipping?: boolean
          id?: string
          interest_free_installments?: number | null
          max_installments?: number | null
          name: string
          pix_discount_pct?: number | null
          quote_only?: boolean
          shipping_extra_cents?: number
          slug: string
          specs?: Json | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          video_path?: string | null
          warranty?: string | null
        }
        Update: {
          active?: boolean | null
          binho_note?: string | null
          binho_pick?: boolean
          brand?: string | null
          category_id?: string | null
          code?: number
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          description?: string | null
          free_shipping?: boolean
          id?: string
          interest_free_installments?: number | null
          max_installments?: number | null
          name?: string
          pix_discount_pct?: number | null
          quote_only?: boolean
          shipping_extra_cents?: number
          slug?: string
          specs?: Json | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          video_path?: string | null
          warranty?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          birth_date: string | null
          cep: string | null
          city: string | null
          complement: string | null
          cpf: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          deleted_at: string | null
          district: string | null
          full_name: string | null
          id: string
          legal_accepted_at: string | null
          legal_version: string | null
          marketing_opt_in: boolean
          marketing_opt_in_at: string | null
          number: string | null
          phone_is_whatsapp: boolean
          preferred_store_id: string | null
          state: string | null
          street: string | null
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          cep?: string | null
          city?: string | null
          complement?: string | null
          cpf?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          deleted_at?: string | null
          district?: string | null
          full_name?: string | null
          id: string
          legal_accepted_at?: string | null
          legal_version?: string | null
          marketing_opt_in?: boolean
          marketing_opt_in_at?: string | null
          number?: string | null
          phone_is_whatsapp?: boolean
          preferred_store_id?: string | null
          state?: string | null
          street?: string | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          whatsapp?: string | null
        }
        Update: {
          birth_date?: string | null
          cep?: string | null
          city?: string | null
          complement?: string | null
          cpf?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          deleted_at?: string | null
          district?: string | null
          full_name?: string | null
          id?: string
          legal_accepted_at?: string | null
          legal_version?: string | null
          marketing_opt_in?: boolean
          marketing_opt_in_at?: string | null
          number?: string | null
          phone_is_whatsapp?: boolean
          preferred_store_id?: string | null
          state?: string | null
          street?: string | null
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_preferred_store_id_fkey"
            columns: ["preferred_store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_ok_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_ok_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_ok_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          action: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          module: string
          role_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          module: string
          role_id: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          module?: string
          role_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          id: string
          is_superadmin: boolean | null
          name: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          is_superadmin?: boolean | null
          name: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          id?: string
          is_superadmin?: boolean | null
          name?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: []
      }
      sale_attachments: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          mime: string
          name: string
          order_id: string | null
          path: string
          quote_id: string | null
          size_bytes: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          mime: string
          name: string
          order_id?: string | null
          path: string
          quote_id?: string | null
          size_bytes: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          mime?: string
          name?: string
          order_id?: string | null
          path?: string
          quote_id?: string | null
          size_bytes?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_attachments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_attachments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "solar_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_release_requests: {
        Row: {
          admin_note: string | null
          cep: string
          city: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          decided_at: string | null
          decided_by: string | null
          id: string
          items: NonNullable<Json>
          state: string | null
          status: Database["public"]["Enums"]["release_status"]
          store_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          cep: string
          city?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          items: NonNullable<Json>
          state?: string | null
          status?: Database["public"]["Enums"]["release_status"]
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id: string
        }
        Update: {
          admin_note?: string | null
          cep?: string
          city?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          items?: NonNullable<Json>
          state?: string | null
          status?: Database["public"]["Enums"]["release_status"]
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_release_requests_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_release_tokens: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          delivery_fee_cents: number
          expires_at: string
          id: string
          request_id: string
          token: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          delivery_fee_cents?: number
          expires_at?: string
          id?: string
          request_id: string
          token?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          used_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          delivery_fee_cents?: number
          expires_at?: string
          id?: string
          request_id?: string
          token?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sale_release_tokens_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "sale_release_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_areas: {
        Row: {
          active: boolean | null
          cep_end: string
          cep_start: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          delivery_fee_cents: number
          free_above_cents: number | null
          id: string
          name: string
          store_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          cep_end: string
          cep_start: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          delivery_fee_cents?: number
          free_above_cents?: number | null
          id?: string
          name: string
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          active?: boolean | null
          cep_end?: string
          cep_start?: string
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          delivery_fee_cents?: number
          free_above_cents?: number | null
          id?: string
          name?: string
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_areas_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      solar_questions: {
        Row: {
          active: boolean
          audience: Database["public"]["Enums"]["solar_customer_type"][]
          created_at: string
          help: string | null
          id: string
          kind: Database["public"]["Enums"]["solar_question_kind"]
          label: string
          options: string[]
          required: boolean
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audience?: Database["public"]["Enums"]["solar_customer_type"][]
          created_at?: string
          help?: string | null
          id?: string
          kind: Database["public"]["Enums"]["solar_question_kind"]
          label: string
          options?: string[]
          required?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          audience?: Database["public"]["Enums"]["solar_customer_type"][]
          created_at?: string
          help?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["solar_question_kind"]
          label?: string
          options?: string[]
          required?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      solar_quote_items: {
        Row: {
          created_at: string
          quantity: number
          quote_id: string
          unit_price_cents: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          quantity: number
          quote_id: string
          unit_price_cents: number
          variant_id: string
        }
        Update: {
          created_at?: string
          quantity?: number
          quote_id?: string
          unit_price_cents?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solar_quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "solar_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_quote_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "solar_quote_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      solar_quote_parts: {
        Row: {
          created_at: string
          done_at: string | null
          needed: number
          quote_id: string
          reserved: number
          status: string
          store_id: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string | null
          needed: number
          quote_id: string
          reserved?: number
          status?: string
          store_id: string
          variant_id: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          needed?: number
          quote_id?: string
          reserved?: number
          status?: string
          store_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solar_quote_parts_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "solar_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_quote_parts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_quote_parts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "solar_quote_parts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      solar_quotes: {
        Row: {
          address: string | null
          admin_note: string | null
          anonymized_at: string | null
          answers: NonNullable<Json>
          bill_kwh: number | null
          bill_path: string | null
          bill_value_cents: number | null
          cep: string | null
          city: string
          closed_at: string | null
          closed_cents: number | null
          code: string
          created_at: string
          created_by: string | null
          customer_type: Database["public"]["Enums"]["solar_customer_type"]
          email: string | null
          first_response_at: string | null
          handled_by: string | null
          id: string
          invoice_number: string | null
          legal_version: string | null
          lost_reason: string | null
          message: string | null
          name: string
          number: number
          paid_installments: number | null
          paid_with: string | null
          product_id: string | null
          proposal_cents: number | null
          receipt_token: string
          source: string
          state: string | null
          status: Database["public"]["Enums"]["solar_quote_status"]
          store_id: string
          system_kwp: number | null
          updated_at: string
          user_id: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          admin_note?: string | null
          anonymized_at?: string | null
          answers?: NonNullable<Json>
          bill_kwh?: number | null
          bill_path?: string | null
          bill_value_cents?: number | null
          cep?: string | null
          city: string
          closed_at?: string | null
          closed_cents?: number | null
          code?: string
          created_at?: string
          created_by?: string | null
          customer_type: Database["public"]["Enums"]["solar_customer_type"]
          email?: string | null
          first_response_at?: string | null
          handled_by?: string | null
          id?: string
          invoice_number?: string | null
          legal_version?: string | null
          lost_reason?: string | null
          message?: string | null
          name: string
          number?: never
          paid_installments?: number | null
          paid_with?: string | null
          product_id?: string | null
          proposal_cents?: number | null
          receipt_token?: string
          source?: string
          state?: string | null
          status?: Database["public"]["Enums"]["solar_quote_status"]
          store_id: string
          system_kwp?: number | null
          updated_at?: string
          user_id?: string | null
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          admin_note?: string | null
          anonymized_at?: string | null
          answers?: NonNullable<Json>
          bill_kwh?: number | null
          bill_path?: string | null
          bill_value_cents?: number | null
          cep?: string | null
          city?: string
          closed_at?: string | null
          closed_cents?: number | null
          code?: string
          created_at?: string
          created_by?: string | null
          customer_type?: Database["public"]["Enums"]["solar_customer_type"]
          email?: string | null
          first_response_at?: string | null
          handled_by?: string | null
          id?: string
          invoice_number?: string | null
          legal_version?: string | null
          lost_reason?: string | null
          message?: string | null
          name?: string
          number?: never
          paid_installments?: number | null
          paid_with?: string | null
          product_id?: string | null
          proposal_cents?: number | null
          receipt_token?: string
          source?: string
          state?: string | null
          status?: Database["public"]["Enums"]["solar_quote_status"]
          store_id?: string
          system_kwp?: number | null
          updated_at?: string
          user_id?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solar_quotes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solar_quotes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_compensation: {
        Row: {
          commission_mob_bp: number
          commission_sol_bp: number
          goal_mob_cents: number | null
          goal_sol_cents: number | null
          min_kind: string
          min_value: number
          salary_cents: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          commission_mob_bp?: number
          commission_sol_bp?: number
          goal_mob_cents?: number | null
          goal_sol_cents?: number | null
          min_kind?: string
          min_value?: number
          salary_cents?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          commission_mob_bp?: number
          commission_sol_bp?: number
          goal_mob_cents?: number | null
          goal_sol_cents?: number | null
          min_kind?: string
          min_value?: number
          salary_cents?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          all_stores: boolean
          created_at: string
          created_by: string | null
          created_via: string | null
          display_name: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          revoked_at: string | null
          role_id: string
          store_ids: string[]
          token: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          all_stores?: boolean
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          display_name: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          revoked_at?: string | null
          role_id: string
          store_ids?: string[]
          token?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          all_stores?: boolean
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          display_name?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          revoked_at?: string | null
          role_id?: string
          store_ids?: string[]
          token?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_invites_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_notifications: {
        Row: {
          attempts: number
          body: string | null
          created_at: string
          id: number
          sent_at: string | null
          store_id: string | null
          title: string
          topic: string
          url: string
          user_ids: string[] | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body?: string | null
          created_at?: string
          id?: number
          sent_at?: string | null
          store_id?: string | null
          title: string
          topic: string
          url?: string
          user_ids?: string[] | null
        }
        Update: {
          attempts?: number
          body?: string | null
          created_at?: string
          id?: number
          sent_at?: string | null
          store_id?: string | null
          title?: string
          topic?: string
          url?: string
          user_ids?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_notifications_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_store_access: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          store_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          store_id: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_store_access_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_users: {
        Row: {
          active: boolean | null
          all_stores: boolean
          created_at: string | null
          created_by: string | null
          created_via: string | null
          display_name: string | null
          invited_by: string | null
          onboarded_at: string | null
          push_muted: string[]
          role_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          all_stores?: boolean
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          display_name?: string | null
          invited_by?: string | null
          onboarded_at?: string | null
          push_muted?: string[]
          role_id: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          all_stores?: boolean
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          display_name?: string | null
          invited_by?: string | null
          onboarded_at?: string | null
          push_muted?: string[]
          role_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_users_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_alerts: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          email: string
          id: string
          notified_at: string | null
          store_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          email: string
          id?: string
          notified_at?: string | null
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string | null
          variant_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          email?: string
          id?: string
          notified_at?: string | null
          store_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_alerts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "stock_alerts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_goals: {
        Row: {
          mobilidade_cents: number | null
          solar_cents: number | null
          store_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          mobilidade_cents?: number | null
          solar_cents?: number | null
          store_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          mobilidade_cents?: number | null
          solar_cents?: number | null
          store_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_goals_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          default_warranty: string
          hidden_menu: string[]
          id: number
          interest_free_installments: number
          max_installments: number
          min_installment_cents: number
          online_card_enabled: boolean
          online_pix_enabled: boolean
          owner_instagram: string
          owner_name: string
          owner_photo_path: string | null
          payment_gateway: string
          pix_discount_pct: number
          pix_stacks_with_coupon: boolean
          release_link_hours: number
          reserve_minutes: number
          seller_direct_hours: number
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          default_warranty?: string
          hidden_menu?: string[]
          id?: number
          interest_free_installments?: number
          max_installments?: number
          min_installment_cents?: number
          online_card_enabled?: boolean
          online_pix_enabled?: boolean
          owner_instagram?: string
          owner_name?: string
          owner_photo_path?: string | null
          payment_gateway?: string
          pix_discount_pct?: number
          pix_stacks_with_coupon?: boolean
          release_link_hours?: number
          reserve_minutes?: number
          seller_direct_hours?: number
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          default_warranty?: string
          hidden_menu?: string[]
          id?: number
          interest_free_installments?: number
          max_installments?: number
          min_installment_cents?: number
          online_card_enabled?: boolean
          online_pix_enabled?: boolean
          owner_instagram?: string
          owner_name?: string
          owner_photo_path?: string | null
          payment_gateway?: string
          pix_discount_pct?: number
          pix_stacks_with_coupon?: boolean
          release_link_hours?: number
          reserve_minutes?: number
          seller_direct_hours?: number
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: []
      }
      store_stock: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_via: string | null
          min_stock: number | null
          reserved: number
          stock: number
          store_id: string
          updated_at: string
          updated_by: string | null
          updated_via: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          min_stock?: number | null
          reserved?: number
          stock?: number
          store_id: string
          updated_at?: string
          updated_by?: string | null
          updated_via?: string | null
          variant_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          min_stock?: number | null
          reserved?: number
          stock?: number
          store_id?: string
          updated_at?: string
          updated_by?: string | null
          updated_via?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_stock_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_stock_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "store_stock_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_stock_cost: {
        Row: {
          avg_cost_cents: number
          store_id: string
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          avg_cost_cents: number
          store_id: string
          updated_at?: string
          variant_id: string
        }
        Update: {
          avg_cost_cents?: number
          store_id?: string
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_stock_cost_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_stock_cost_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_availability"
            referencedColumns: ["variant_id"]
          },
          {
            foreignKeyName: "store_stock_cost_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          active: boolean
          cep: string | null
          city: string
          cnpj: string | null
          complement: string | null
          created_at: string
          created_by: string | null
          created_via: string | null
          district: string | null
          hours: string | null
          id: string
          is_default: boolean
          lat: number | null
          latitude: number | null
          legal_name: string | null
          lng: number | null
          longitude: number | null
          name: string
          number: string | null
          online: boolean
          phone: string | null
          photo_path: string | null
          pickup_enabled: boolean
          segment: string
          slug: string
          solar_irradiance: number | null
          solar_yield_kwh_kwp: number | null
          sort_order: number
          state: string
          state_reg: string | null
          street: string | null
          updated_at: string
          updated_by: string | null
          updated_via: string | null
          whatsapp: string | null
          whatsapp_solar: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cep?: string | null
          city: string
          cnpj?: string | null
          complement?: string | null
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          district?: string | null
          hours?: string | null
          id?: string
          is_default?: boolean
          lat?: number | null
          latitude?: number | null
          legal_name?: string | null
          lng?: number | null
          longitude?: number | null
          name: string
          number?: string | null
          online?: boolean
          phone?: string | null
          photo_path?: string | null
          pickup_enabled?: boolean
          segment?: string
          slug: string
          solar_irradiance?: number | null
          solar_yield_kwh_kwp?: number | null
          sort_order?: number
          state: string
          state_reg?: string | null
          street?: string | null
          updated_at?: string
          updated_by?: string | null
          updated_via?: string | null
          whatsapp?: string | null
          whatsapp_solar?: string | null
        }
        Update: {
          active?: boolean
          cep?: string | null
          city?: string
          cnpj?: string | null
          complement?: string | null
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          district?: string | null
          hours?: string | null
          id?: string
          is_default?: boolean
          lat?: number | null
          latitude?: number | null
          legal_name?: string | null
          lng?: number | null
          longitude?: number | null
          name?: string
          number?: string | null
          online?: boolean
          phone?: string | null
          photo_path?: string | null
          pickup_enabled?: boolean
          segment?: string
          slug?: string
          solar_irradiance?: number | null
          solar_yield_kwh_kwp?: number | null
          sort_order?: number
          state?: string
          state_reg?: string | null
          street?: string | null
          updated_at?: string
          updated_by?: string | null
          updated_via?: string | null
          whatsapp?: string | null
          whatsapp_solar?: string | null
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          attachments: string[]
          author: string
          author_id: string | null
          body: string
          created_at: string
          created_by: string | null
          created_via: string | null
          id: string
          ticket_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: string[]
          author: string
          author_id?: string | null
          body: string
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          id?: string
          ticket_id: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Update: {
          attachments?: string[]
          author?: string
          author_id?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          id?: string
          ticket_id?: string
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          admin_note: string | null
          assigned_to: string | null
          attachments: string[] | null
          awaiting_since: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          customer_unread: boolean
          description: string
          email: string | null
          id: string
          last_message_at: string | null
          name: string | null
          number: number
          order_id: string | null
          resolved_at: string | null
          staff_unread: boolean
          status: Database["public"]["Enums"]["ticket_status"]
          store_id: string
          type: Database["public"]["Enums"]["ticket_type"]
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          assigned_to?: string | null
          attachments?: string[] | null
          awaiting_since?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          customer_unread?: boolean
          description: string
          email?: string | null
          id?: string
          last_message_at?: string | null
          name?: string | null
          number?: number
          order_id?: string | null
          resolved_at?: string | null
          staff_unread?: boolean
          status?: Database["public"]["Enums"]["ticket_status"]
          store_id?: string
          type: Database["public"]["Enums"]["ticket_type"]
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string | null
          whatsapp?: string | null
        }
        Update: {
          admin_note?: string | null
          assigned_to?: string | null
          attachments?: string[] | null
          awaiting_since?: string | null
          created_at?: string | null
          created_by?: string | null
          created_via?: string | null
          customer_unread?: boolean
          description?: string
          email?: string | null
          id?: string
          last_message_at?: string | null
          name?: string | null
          number?: number
          order_id?: string | null
          resolved_at?: string | null
          staff_unread?: boolean
          status?: Database["public"]["Enums"]["ticket_status"]
          store_id?: string
          type?: Database["public"]["Enums"]["ticket_type"]
          updated_at?: string | null
          updated_by?: string | null
          updated_via?: string | null
          user_id?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      product_availability: {
        Row: {
          available: number | null
          product_id: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          available?: never
          product_id?: string | null
          variant_id?: string | null
        }
        Update: {
          available?: never
          product_id?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      app_actor: { Args: Record<PropertyKey, never>; Returns: string }
      app_trusted: { Args: Record<PropertyKey, never>; Returns: boolean }
      app_via: { Args: Record<PropertyKey, never>; Returns: string }
      appointment_label: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["appointments"]["Row"],
            Database["public"]["Tables"]["appointments"]["ComputedFields"]
          >
        }
        Returns: string
      }
      appointments_overdue_check: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      appointments_reminder: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      brl_text: { Args: { p_cents: number }; Returns: string }
      can_store: { Args: { p_store: string }; Returns: boolean }
      cancel_order: {
        Args: { p_actor: string; p_order: string; p_reason?: string }
        Returns: string
      }
      checkout_calc: {
        Args: {
          p_cep: string
          p_coupon_code: string
          p_delivery: Database["public"]["Enums"]["delivery_method"]
          p_payment: Database["public"]["Enums"]["payment_method"]
          p_release_token: string
          p_user: string
        }
        Returns: Json
      }
      checkout_quote: {
        Args: {
          p_cep?: string
          p_coupon_code?: string
          p_delivery: Database["public"]["Enums"]["delivery_method"]
          p_payment: Database["public"]["Enums"]["payment_method"]
          p_release_token?: string
        }
        Returns: Json
      }
      claim_staff_notifications: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          body: string | null
          created_at: string
          id: number
          sent_at: string | null
          store_id: string | null
          title: string
          topic: string
          url: string
          user_ids: string[] | null
        }[]
        SetofOptions: {
          from: "*"
          to: "staff_notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      create_manual_order: {
        Args: {
          p_actor: string
          p_address: Json
          p_customer: Json
          p_delivery: Database["public"]["Enums"]["delivery_method"]
          p_fee_cents: number
          p_items: Json
          p_note: string
          p_payment_note: string
          p_store?: string
        }
        Returns: {
          address: NonNullable<Json>
          channel: string
          coupon_id: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          customer: NonNullable<Json>
          delivery: Database["public"]["Enums"]["delivery_method"]
          delivery_fee_cents: number
          discount_cents: number
          id: string
          interest_free_installments: number | null
          invoice_number: string | null
          max_installments: number | null
          note: string | null
          number: number
          paid_at: string | null
          paid_installments: number | null
          paid_with: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          pix_discount_cents: number
          receipt_token: string
          release_token_id: string | null
          reserved_until: string | null
          seller_id: string | null
          service_area_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          store_id: string
          subtotal_cents: number
          total_cents: number
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_order: {
        Args: {
          p_coupon_code?: string
          p_delivery: Database["public"]["Enums"]["delivery_method"]
          p_payment: Database["public"]["Enums"]["payment_method"]
          p_release_token?: string
        }
        Returns: {
          address: NonNullable<Json>
          channel: string
          coupon_id: string | null
          created_at: string | null
          created_by: string | null
          created_via: string | null
          customer: NonNullable<Json>
          delivery: Database["public"]["Enums"]["delivery_method"]
          delivery_fee_cents: number
          discount_cents: number
          id: string
          interest_free_installments: number | null
          invoice_number: string | null
          max_installments: number | null
          note: string | null
          number: number
          paid_at: string | null
          paid_installments: number | null
          paid_with: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          pix_discount_cents: number
          receipt_token: string
          release_token_id: string | null
          reserved_until: string | null
          seller_id: string | null
          service_area_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          store_id: string
          subtotal_cents: number
          total_cents: number
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      default_store_id: { Args: Record<PropertyKey, never>; Returns: string }
      dispatch_staff_push: { Args: Record<PropertyKey, never>; Returns: number }
      expire_stale_orders: { Args: Record<PropertyKey, never>; Returns: number }
      find_service_area: {
        Args: { p_cep: string; p_store?: string }
        Returns: {
          active: boolean | null
          cep_end: string
          cep_start: string
          created_at: string | null
          created_by: string | null
          created_via: string | null
          delivery_fee_cents: number
          free_above_cents: number | null
          id: string
          name: string
          store_id: string
          updated_at: string | null
          updated_by: string | null
          updated_via: string | null
        }
        SetofOptions: {
          from: "*"
          to: "service_areas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      gen_order_number: { Args: Record<PropertyKey, never>; Returns: number }
      gen_ticket_number: { Args: Record<PropertyKey, never>; Returns: number }
      has_permission: {
        Args: { p_action: string; p_module: string }
        Returns: boolean
      }
      is_assigned: { Args: { p_appointment: string }; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_superadmin: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_order_paid: { Args: { p_order: string }; Returns: undefined }
      movement_summary: {
        Args: {
          p_area?: string
          p_from: string
          p_stores: string[]
          p_to: string
        }
        Returns: {
          cost_in_cents: number
          moves: number
          reason: string
          units_in: number
          units_out: number
        }[]
      }
      notify_staff: {
        Args: {
          p_body: string
          p_store?: string
          p_title: string
          p_topic: string
          p_url: string
        }
        Returns: undefined
      }
      notify_stock_alerts: {
        Args: { p_store: string; p_variant: string }
        Returns: undefined
      }
      notify_users: {
        Args: {
          p_body: string
          p_store: string
          p_title: string
          p_topic: string
          p_url: string
          p_users: string[]
        }
        Returns: undefined
      }
      payment_method_enabled: {
        Args: { p: Database["public"]["Enums"]["payment_method"] }
        Returns: boolean
      }
      product_hidden: { Args: { p_product: string }; Returns: boolean }
      release_order_stock: {
        Args: {
          p_order: string
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      release_sale: {
        Args: {
          p_actor: string
          p_fee_cents: number
          p_note: string
          p_request: string
        }
        Returns: string
      }
      report_app_error: {
        Args: {
          p_digest: string
          p_kind: string
          p_message: string
          p_path: string
        }
        Returns: undefined
      }
      run_mp_reconcile: { Args: Record<PropertyKey, never>; Returns: number }
      set_stock_cost: {
        Args: {
          p_actor: string
          p_cost: number
          p_store: string
          p_variant: string
        }
        Returns: undefined
      }
      solar_new_code: { Args: Record<PropertyKey, never>; Returns: string }
      solar_parts_top_up: {
        Args: { p_store: string; p_variant: string }
        Returns: undefined
      }
      solar_quote_consume_parts: {
        Args: { p_actor: string; p_quote: string }
        Returns: undefined
      }
      solar_quote_refresh_parts: { Args: { p_quote: string }; Returns: string }
      solar_quote_release_parts: {
        Args: { p_quote: string }
        Returns: undefined
      }
      solar_quote_reserve_parts: {
        Args: { p_quote: string }
        Returns: undefined
      }
      solar_quote_unconsume_parts: {
        Args: { p_actor: string; p_quote: string }
        Returns: undefined
      }
      stock_age: {
        Args: { p_area?: string; p_stores: string[] }
        Returns: {
          available: number
          avg_cost_cents: number
          first_in_at: string
          last_sale_at: string
          store_id: string
          variant_id: string
        }[]
      }
      transfer_stock: {
        Args: {
          p_actor: string
          p_from: string
          p_note?: string
          p_qty: number
          p_to: string
          p_variant: string
        }
        Returns: string
      }
      variants_never_stocked: {
        Args: { p_stores?: string[]; p_variants: string[] }
        Returns: string[]
      }
    }
    Enums: {
      appointment_kind: "visita" | "instalacao" | "manutencao" | "homologacao"
      appointment_status:
        | "agendado"
        | "em_andamento"
        | "concluido"
        | "cancelado"
      coupon_kind: "percent" | "fixed"
      coupon_scope: "all" | "category" | "product" | "binho"
      delivery_method: "delivery" | "pickup"
      movement_reason:
        | "entry"
        | "sale"
        | "reserve"
        | "release"
        | "adjustment"
        | "manual_sale"
        | "transfer"
      order_status:
        | "awaiting_payment"
        | "paid"
        | "preparing"
        | "out_for_delivery"
        | "ready_for_pickup"
        | "delivered"
        | "cancelled"
        | "expired"
      payment_method: "mercadopago_pix" | "mercadopago_card" | "seller_direct"
      payment_status:
        | "pending"
        | "approved"
        | "rejected"
        | "refunded"
        | "cancelled"
      release_status: "pending" | "released" | "refused" | "expired" | "used"
      solar_customer_type: "residencial" | "comercial" | "rural" | "industrial"
      solar_question_kind: "choice" | "multi" | "yes_no" | "number" | "text"
      solar_quote_status: "new" | "analyzing" | "sent" | "won" | "lost"
      ticket_status: "open" | "in_progress" | "resolved"
      ticket_type: "question" | "maintenance" | "warranty" | "other"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      appointment_kind: ["visita", "instalacao", "manutencao", "homologacao"],
      appointment_status: [
        "agendado",
        "em_andamento",
        "concluido",
        "cancelado",
      ],
      coupon_kind: ["percent", "fixed"],
      coupon_scope: ["all", "category", "product", "binho"],
      delivery_method: ["delivery", "pickup"],
      movement_reason: [
        "entry",
        "sale",
        "reserve",
        "release",
        "adjustment",
        "manual_sale",
        "transfer",
      ],
      order_status: [
        "awaiting_payment",
        "paid",
        "preparing",
        "out_for_delivery",
        "ready_for_pickup",
        "delivered",
        "cancelled",
        "expired",
      ],
      payment_method: ["mercadopago_pix", "mercadopago_card", "seller_direct"],
      payment_status: [
        "pending",
        "approved",
        "rejected",
        "refunded",
        "cancelled",
      ],
      release_status: ["pending", "released", "refused", "expired", "used"],
      solar_customer_type: ["residencial", "comercial", "rural", "industrial"],
      solar_question_kind: ["choice", "multi", "yes_no", "number", "text"],
      solar_quote_status: ["new", "analyzing", "sent", "won", "lost"],
      ticket_status: ["open", "in_progress", "resolved"],
      ticket_type: ["question", "maintenance", "warranty", "other"],
    },
  },
} as const
