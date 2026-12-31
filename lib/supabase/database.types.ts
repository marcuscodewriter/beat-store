/**
 * Types for the schema in supabase/migrations. Kept in sync by hand rather than
 * generated, so the app has no dependency on the Supabase CLI being installed.
 */

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export type BeatStatus = "draft" | "published" | "archived";
export type TagKind = "genre" | "mood" | "artist" | "instrument" | "other";
export type BeatFileKind = "mp3" | "wav" | "stems" | "other";
export type OrderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "expired"
  | "disputed";
export type PaymentProvider = "stripe" | "paypal";
export type DiscountKind = "percent" | "amount";

type Timestamps = {
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      admins: {
        Row: { user_id: string; email: string | null; created_at: string };
        Insert: { user_id: string; email?: string | null; created_at?: string };
        Update: { user_id?: string; email?: string | null };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          name: string;
          slug: string;
          kind: TagKind;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          kind?: TagKind;
          created_at?: string;
        };
        Update: { name?: string; slug?: string; kind?: TagKind };
        Relationships: [];
      };
      beats: {
        Row: Timestamps & {
          id: string;
          slug: string;
          title: string;
          description: string | null;
          bpm: number | null;
          musical_key: string | null;
          cover_path: string | null;
          preview_path: string | null;
          duration_seconds: number | null;
          status: BeatStatus;
          is_featured: boolean;
          sold_exclusive_at: string | null;
          exclusive_hold_order_id: string | null;
          exclusive_hold_expires_at: string | null;
          play_count: number;
          currency: string;
          published_at: string | null;
          /** Tag names, denormalised by trigger so search is one index lookup. */
          tags_text: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          description?: string | null;
          bpm?: number | null;
          musical_key?: string | null;
          cover_path?: string | null;
          preview_path?: string | null;
          duration_seconds?: number | null;
          status?: BeatStatus;
          is_featured?: boolean;
          sold_exclusive_at?: string | null;
          currency?: string;
        };
        Update: {
          slug?: string;
          title?: string;
          description?: string | null;
          bpm?: number | null;
          musical_key?: string | null;
          cover_path?: string | null;
          preview_path?: string | null;
          duration_seconds?: number | null;
          status?: BeatStatus;
          is_featured?: boolean;
          sold_exclusive_at?: string | null;
          currency?: string;
        };
        Relationships: [];
      };
      beat_tags: {
        Row: { beat_id: string; tag_id: string };
        Insert: { beat_id: string; tag_id: string };
        Update: { beat_id?: string; tag_id?: string };
        Relationships: [];
      };
      license_types: {
        Row: Timestamps & {
          id: string;
          slug: string;
          name: string;
          summary: string | null;
          terms: string | null;
          default_price_cents: number;
          is_exclusive: boolean;
          is_active: boolean;
          sort_order: number;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          summary?: string | null;
          terms?: string | null;
          default_price_cents?: number;
          is_exclusive?: boolean;
          is_active?: boolean;
          sort_order?: number;
        };
        Update: {
          slug?: string;
          name?: string;
          summary?: string | null;
          terms?: string | null;
          default_price_cents?: number;
          is_exclusive?: boolean;
          is_active?: boolean;
          sort_order?: number;
        };
        Relationships: [];
      };
      beat_files: {
        Row: {
          id: string;
          beat_id: string;
          kind: BeatFileKind;
          storage_path: string;
          filename: string;
          size_bytes: number | null;
          content_type: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          beat_id: string;
          kind: BeatFileKind;
          storage_path: string;
          filename: string;
          size_bytes?: number | null;
          content_type?: string | null;
        };
        Update: {
          kind?: BeatFileKind;
          storage_path?: string;
          filename?: string;
          size_bytes?: number | null;
          content_type?: string | null;
        };
        Relationships: [];
      };
      beat_licenses: {
        Row: Timestamps & {
          id: string;
          beat_id: string;
          license_type_id: string;
          price_cents: number;
          is_active: boolean;
          included_formats: string[];
        };
        Insert: {
          id?: string;
          beat_id: string;
          license_type_id: string;
          price_cents: number;
          is_active?: boolean;
        };
        Update: {
          price_cents?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      beat_license_files: {
        Row: { beat_license_id: string; beat_file_id: string };
        Insert: { beat_license_id: string; beat_file_id: string };
        Update: { beat_license_id?: string; beat_file_id?: string };
        Relationships: [];
      };
      orders: {
        Row: Timestamps & {
          id: string;
          order_number: string;
          customer_email: string;
          customer_name: string | null;
          amount_cents: number;
          currency: string;
          status: OrderStatus;
          provider: PaymentProvider;
          provider_ref: string | null;
          provider_payment_id: string | null;
          paid_at: string | null;
          delivered_at: string | null;
          refunded_at: string | null;
          disputed_at: string | null;
          buyer_country: string | null;
          terms_version: string | null;
          terms_accepted_at: string | null;
          terms_accepted_ip: string | null;
          terms_accepted_user_agent: string | null;
          metadata: Json;
        };
        Insert: {
          id?: string;
          order_number?: string;
          customer_email: string;
          customer_name?: string | null;
          amount_cents: number;
          currency?: string;
          status?: OrderStatus;
          provider: PaymentProvider;
          provider_ref?: string | null;
          provider_payment_id?: string | null;
          buyer_country?: string | null;
          terms_version?: string | null;
          terms_accepted_at?: string | null;
          terms_accepted_ip?: string | null;
          terms_accepted_user_agent?: string | null;
          metadata?: Json;
        };
        Update: {
          status?: OrderStatus;
          provider_ref?: string | null;
          provider_payment_id?: string | null;
          paid_at?: string | null;
          delivered_at?: string | null;
          refunded_at?: string | null;
          disputed_at?: string | null;
          customer_name?: string | null;
          buyer_country?: string | null;
          metadata?: Json;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          beat_id: string | null;
          beat_license_id: string | null;
          license_type_id: string | null;
          beat_title: string;
          beat_slug: string;
          license_name: string;
          license_terms: string | null;
          unit_price_cents: number;
          quantity: number;
          files: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          beat_id?: string | null;
          beat_license_id?: string | null;
          license_type_id?: string | null;
          beat_title: string;
          beat_slug: string;
          license_name: string;
          license_terms?: string | null;
          unit_price_cents: number;
          quantity?: number;
          files?: Json;
        };
        Update: { files?: Json };
        Relationships: [];
      };
      download_tokens: {
        Row: {
          id: string;
          order_id: string;
          token_hash: string;
          expires_at: string;
          max_uses: number;
          use_count: number;
          revoked_at: string | null;
          last_used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          token_hash: string;
          expires_at: string;
          max_uses?: number;
        };
        Update: {
          use_count?: number;
          revoked_at?: string | null;
          last_used_at?: string | null;
          expires_at?: string;
        };
        Relationships: [];
      };
      download_events: {
        Row: {
          id: number;
          token_id: string | null;
          order_item_id: string | null;
          file_path: string | null;
          ip: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          token_id?: string | null;
          order_item_id?: string | null;
          file_path?: string | null;
          ip?: string | null;
          user_agent?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      webhook_events: {
        Row: {
          id: string;
          provider: PaymentProvider;
          event_id: string;
          event_type: string | null;
          payload: Json;
          processed_at: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          provider: PaymentProvider;
          event_id: string;
          event_type?: string | null;
          payload?: Json;
          processed_at?: string | null;
          error?: string | null;
        };
        Update: { processed_at?: string | null; error?: string | null };
        Relationships: [];
      };
      subscribers: {
        Row: Timestamps & {
          id: string;
          email: string;
          source: string | null;
          marketing_consent: boolean;
        };
        Insert: {
          id?: string;
          email: string;
          source?: string | null;
          marketing_consent?: boolean;
        };
        Update: { source?: string | null; marketing_consent?: boolean };
        Relationships: [];
      };
      coupons: {
        Row: {
          id: string;
          code: string;
          kind: DiscountKind;
          value: number;
          min_subtotal_cents: number;
          max_redemptions: number | null;
          redemption_count: number;
          starts_at: string | null;
          ends_at: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          kind: DiscountKind;
          value: number;
          min_subtotal_cents?: number;
          max_redemptions?: number | null;
          starts_at?: string | null;
          ends_at?: string | null;
          is_active?: boolean;
        };
        Update: {
          redemption_count?: number;
          is_active?: boolean;
          ends_at?: string | null;
        };
        Relationships: [];
      };
      site_settings: {
        Row: { key: string; value: Json; updated_at: string };
        Insert: { key: string; value: Json };
        Update: { value?: Json };
        Relationships: [];
      };
      beat_play_stats: {
        Row: { beat_id: string; day: string; plays: number };
        Insert: { beat_id: string; day?: string; plays?: number };
        Update: { plays?: number };
        Relationships: [];
      };
      rate_limits: {
        Row: { bucket_key: string; window_started_at: string; hits: number };
        Insert: { bucket_key: string; window_started_at?: string; hits?: number };
        Update: { window_started_at?: string; hits?: number };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      register_beat_play: {
        Args: { target_beat_id: string };
        Returns: undefined;
      };
      is_admin: {
        Args: Record<never, never>;
        Returns: boolean;
      };
      reserve_exclusive: {
        Args: { target_beat_id: string; holder_order_id: string; hold_minutes?: number };
        Returns: boolean;
      };
      claim_exclusive_sale: {
        Args: { target_beat_id: string; holder_order_id: string };
        Returns: boolean;
      };
      /** Uses left after spending one, or null when the link cannot be spent. */
      consume_download_use: {
        Args: { target_token_id: string };
        Returns: number | null;
      };
      check_rate_limit: {
        Args: { target_key: string; max_hits: number; window_seconds: number };
        Returns: Array<{ allowed: boolean; retry_after_seconds: number }>;
      };
      /** One page of the storefront: search, tag filter, sort and offset in one call. */
      browse_beats: {
        Args: {
          search?: string | null;
          tag_slugs?: string[] | null;
          sort?: string;
          page_size?: number;
          page_offset?: number;
          seed?: string | null;
          beat_ids?: string[] | null;
          bpm_min?: number | null;
          bpm_max?: number | null;
          musical_keys?: string[] | null;
        };
        Returns: Array<{
          /** Beats matching the filters in total, not just on this page. */
          total_count: number;
          id: string;
          slug: string;
          title: string;
          description: string | null;
          bpm: number | null;
          musical_key: string | null;
          cover_path: string | null;
          preview_path: string | null;
          duration_seconds: number | null;
          is_featured: boolean;
          sold_exclusive_at: string | null;
          play_count: number;
          currency: string;
          published_at: string | null;
          created_at: string;
          price_from_cents: number | null;
          cheapest_license_id: string | null;
          license_count: number;
          tags: Array<{ id: string; name: string; slug: string; kind: TagKind }>;
        }>;
      };
      list_beat_tags: {
        Args: { max_tags?: number };
        Returns: Array<{
          id: string;
          name: string;
          slug: string;
          kind: TagKind;
          beat_count: number;
        }>;
      };
      list_beat_keys: {
        Args: { max_keys?: number };
        Returns: Array<{
          musical_key: string;
          beat_count: number;
        }>;
      };
      /**
       * Headline reporting numbers in one row. `since` is a date string, or
       * omitted for all time. Admin-only by row level security.
       */
      report_overview: {
        Args: { since?: string | null };
        Returns: Array<{
          plays: number;
          paid_orders: number;
          paid_cents: number;
          units_sold: number;
          pending_orders: number;
          pending_cents: number;
          beats_published: number;
          beats_draft: number;
          beats_with_sales: number;
        }>;
      };
      /** Per-beat plays against sales. `only_unsold` flips it to the dead-weight list. */
      report_beat_conversion: {
        Args: {
          since?: string | null;
          min_plays?: number;
          only_unsold?: boolean;
          row_limit?: number;
        };
        Returns: Array<{
          beat_id: string;
          slug: string;
          title: string;
          bpm: number | null;
          musical_key: string | null;
          plays: number;
          units_sold: number;
          revenue_cents: number;
          conversion: number;
        }>;
      };
      /** The same ratio grouped by tag, tempo band or key. */
      report_conversion_by: {
        Args: {
          dimension: "tag" | "tempo" | "key";
          since?: string | null;
          min_plays?: number;
        };
        Returns: Array<{
          label: string;
          beats: number;
          plays: number;
          units_sold: number;
          revenue_cents: number;
          conversion: number;
        }>;
      };
    };
    Enums: {
      beat_status: BeatStatus;
      tag_kind: TagKind;
      beat_file_kind: BeatFileKind;
      order_status: OrderStatus;
      payment_provider: PaymentProvider;
      discount_kind: DiscountKind;
    };
    CompositeTypes: Record<never, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
