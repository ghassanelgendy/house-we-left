// This file was auto-generated. Do not edit.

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
      houses: {
        Row: {
          created_at: string
          id: string
          locale: string
          media_bytes: number
          owner_id: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          locale?: string
          media_bytes?: number
          owner_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          locale?: string
          media_bytes?: number
          owner_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      invites: {
        Row: {
          created_at: string
          expires_at: string
          house_id: string
          id: string
          joined_count: number
          max_joins: number
          party_code: string | null
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          house_id: string
          id?: string
          joined_count?: number
          max_joins?: number
          party_code?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          house_id?: string
          id?: string
          joined_count?: number
          max_joins?: number
          party_code?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      media: {
        Row: {
          bytes: number
          created_at: string
          data: string
          house_id: string
          id: string
          key: string
          part: number
          type: string
        }
        Insert: {
          bytes: number
          created_at?: string
          data: string
          house_id: string
          id?: string
          key: string
          part?: number
          type: string
        }
        Update: {
          bytes?: number
          created_at?: string
          data?: string
          house_id?: string
          id?: string
          key?: string
          part?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          created_at: string
          display_name: string
          guest_secret_hash: string | null
          house_id: string
          id: string
          invite_id: string | null
          role: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          display_name: string
          guest_secret_hash?: string | null
          house_id: string
          id?: string
          invite_id?: string | null
          role: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          guest_secret_hash?: string | null
          house_id?: string
          id?: string
          invite_id?: string | null
          role?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
        ]
      }
      pins: {
        Row: {
          body: string
          consent: boolean
          created_at: string
          duration_sec: number | null
          house_id: string
          id: string
          kind: string
          media_bytes: number | null
          media_key: string | null
          media_store: string | null
          media_type: string | null
          member_id: string
          room_key: string
          u: number
          v: number
        }
        Insert: {
          body?: string
          consent?: boolean
          created_at?: string
          duration_sec?: number | null
          house_id: string
          id?: string
          kind: string
          media_bytes?: number | null
          media_key?: string | null
          media_store?: string | null
          media_type?: string | null
          member_id: string
          room_key: string
          u: number
          v: number
        }
        Update: {
          body?: string
          consent?: boolean
          created_at?: string
          duration_sec?: number | null
          house_id?: string
          id?: string
          kind?: string
          media_bytes?: number | null
          media_key?: string | null
          media_store?: string | null
          media_type?: string | null
          member_id?: string
          room_key?: string
          u?: number
          v?: number
        }
        Relationships: [
          {
            foreignKeyName: "pins_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pins_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_versions: {
        Row: {
          house_id: string
          id: string
          member_id: string
          plan: Json
          source: string
          updated_at: string
        }
        Insert: {
          house_id: string
          id?: string
          member_id: string
          plan: Json
          source: string
          updated_at?: string
        }
        Update: {
          house_id?: string
          id?: string
          member_id?: string
          plan?: Json
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_versions_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_versions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reads: {
        Row: {
          house_id: string
          last_read_at: string
          member_id: string
        }
        Insert: {
          house_id: string
          last_read_at?: string
          member_id: string
        }
        Update: {
          house_id?: string
          last_read_at?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reads_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reads_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      room_messages: {
        Row: {
          body: string
          created_at: string
          house_id: string
          id: string
          member_id: string
          room_key: string
        }
        Insert: {
          body: string
          created_at?: string
          house_id: string
          id?: string
          member_id: string
          room_key: string
        }
        Update: {
          body?: string
          created_at?: string
          house_id?: string
          id?: string
          member_id?: string
          room_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_messages_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_messages_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      usage: {
        Row: {
          count: number
          day: string
          kind: string
          subject: string
        }
        Insert: {
          count?: number
          day?: string
          kind: string
          subject: string
        }
        Update: {
          count?: number
          day?: string
          kind?: string
          subject?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bump_usage: {
        Args: { p_kind: string; p_limit: number; p_subject: string }
        Returns: number
      }
      create_house: {
        Args: {
          p_created_at: string
          p_id: string
          p_locale: string
          p_max_houses: number
          p_owner: string
          p_title: string
        }
        Returns: {
          created: boolean
          house_id: string
          house_owner: string
        }[]
      }
      create_invite_with_code: {
        Args: { p_house: string; p_max_live: number; p_party_code: string; p_token_hash: string }
        Returns: Database["public"]["Tables"]["invites"]["Row"][]
      }
      create_invite: {
        Args: { p_house: string; p_max_live: number; p_token_hash: string }
        Returns: {
          created_at: string
          expires_at: string
          house_id: string
          id: string
          joined_count: number
          max_joins: number
          party_code: string | null
          revoked_at: string | null
          token_hash: string
        }[]
        SetofOptions: {
          from: "*"
          to: "invites"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      join_new_member: {
        Args: {
          p_invite: string
          p_member: string
          p_name: string
          p_secret_hash: string
        }
        Returns: string
      }
      release_house_media: {
        Args: { p_bytes: number; p_house: string }
        Returns: number
      }
      reserve_house_media: {
        Args: { p_bytes: number; p_house: string; p_limit: number }
        Returns: number
      }
      take_invite_join: { Args: { p_invite: string }; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalAmplify">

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
    Enums: {},
  },
} as const
