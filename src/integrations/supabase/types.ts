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
  public: {
    Tables: {
      accessory_library: {
        Row: {
          coaching_note: string | null
          created_at: string
          id: string
          name: string
          target_area: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          coaching_note?: string | null
          created_at?: string
          id?: string
          name: string
          target_area?: string
          youtube_url?: string | null
        }
        Update: {
          coaching_note?: string | null
          created_at?: string
          id?: string
          name?: string
          target_area?: string
          youtube_url?: string | null
        }
        Relationships: []
      }
      app_visits: {
        Row: {
          created_at: string
          device: string | null
          id: number
          path: string
          ref: string | null
          referrer: string | null
          standalone: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device?: string | null
          id?: never
          path: string
          ref?: string | null
          referrer?: string | null
          standalone?: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device?: string | null
          id?: never
          path?: string
          ref?: string | null
          referrer?: string | null
          standalone?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      chain_choices: {
        Row: {
          link_key: string
          starts_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          link_key: string
          starts_on?: string
          user_id: string
        }
        Update: {
          link_key?: string
          starts_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chain_choices_link_key_fkey"
            columns: ["link_key"]
            isOneToOne: false
            referencedRelation: "chain_links"
            referencedColumns: ["key"]
          },
        ]
      }
      chain_links: {
        Row: {
          active: boolean
          done_when: string
          due: string
          key: string
          pillar: string
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          done_when: string
          due?: string
          key: string
          pillar: string
          sort_order?: number
          title: string
        }
        Update: {
          active?: boolean
          done_when?: string
          due?: string
          key?: string
          pillar?: string
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      chain_logs: {
        Row: {
          created_at: string
          day_date: string
          link_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_date: string
          link_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          day_date?: string
          link_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chain_logs_link_key_fkey"
            columns: ["link_key"]
            isOneToOne: false
            referencedRelation: "chain_links"
            referencedColumns: ["key"]
          },
        ]
      }
      chain_tasks: {
        Row: {
          created_at: string
          day_date: string
          id: string
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_date: string
          id?: string
          sort_order?: number
          title: string
        }
        Update: {
          created_at?: string
          day_date?: string
          id?: string
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      chain_user_progress: {
        Row: {
          created_at: string
          day_date: string
          id: string
          status: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_date: string
          id?: string
          status?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          day_date?: string
          id?: string
          status?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chain_user_progress_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "chain_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      conditioning_tests: {
        Row: {
          avg_hr: number | null
          created_at: string
          distance_km: number | null
          duration_sec: number | null
          finish_hr: number | null
          hr_after_1min: number | null
          id: string
          lt1_hr: number | null
          lt1_pace_sec: number | null
          report_path: string | null
          test_type: string
          tested_on: string
          threshold_hr: number | null
          threshold_pace_sec: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_hr?: number | null
          created_at?: string
          distance_km?: number | null
          duration_sec?: number | null
          finish_hr?: number | null
          hr_after_1min?: number | null
          id?: string
          lt1_hr?: number | null
          lt1_pace_sec?: number | null
          report_path?: string | null
          test_type: string
          tested_on?: string
          threshold_hr?: number | null
          threshold_pace_sec?: number | null
          user_id: string
        }
        Update: {
          avg_hr?: number | null
          created_at?: string
          distance_km?: number | null
          duration_sec?: number | null
          finish_hr?: number | null
          hr_after_1min?: number | null
          id?: string
          lt1_hr?: number | null
          lt1_pace_sec?: number | null
          report_path?: string | null
          test_type?: string
          tested_on?: string
          threshold_hr?: number | null
          threshold_pace_sec?: number | null
          user_id?: string
        }
        Relationships: []
      }
      content_library: {
        Row: {
          body: string
          created_at: string
          description: string
          id: string
          pillar: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          description: string
          id?: string
          pillar: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          description?: string
          id?: string
          pillar?: string
          title?: string
        }
        Relationships: []
      }
      daily_thoughts: {
        Row: {
          attribution: string | null
          caption: string | null
          content: string | null
          content_type: string
          created_at: string
          id: string
          image_url: string | null
          layout_order: string | null
          publish_date: string
        }
        ComputedFields: never
        Insert: {
          attribution?: string | null
          caption?: string | null
          content?: string | null
          content_type?: string
          created_at?: string
          id?: string
          image_url?: string | null
          layout_order?: string | null
          publish_date: string
        }
        Update: {
          attribution?: string | null
          caption?: string | null
          content?: string | null
          content_type?: string
          created_at?: string
          id?: string
          image_url?: string | null
          layout_order?: string | null
          publish_date?: string
        }
        Relationships: []
      }
      escalation_flags: {
        Row: {
          category: string
          created_at: string
          detail: string | null
          id: string
          refer_to: string | null
          resolved_at: string | null
          source: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          detail?: string | null
          id?: string
          refer_to?: string | null
          resolved_at?: string | null
          source: string
          status?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          detail?: string | null
          id?: string
          refer_to?: string | null
          resolved_at?: string | null
          source?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      exercise_library: {
        Row: {
          category: string | null
          created_at: string
          cues: string[]
          default_reps: string
          default_sets: number
          duration_s: number | null
          emom_interval_sec: number | null
          equipment: string | null
          id: string
          keep_audio: boolean
          machine_id: string | null
          name: string
          needs_review: boolean
          overload_by: string[]
          overload_note: string | null
          pattern: string | null
          progression_id: string | null
          quality: string
          region: string
          regression_id: string | null
          review_note: string | null
          role: string
          slug: string | null
          source_file: string | null
          stream_uid: string | null
          superset_ok: boolean
          unit: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          cues?: string[]
          default_reps?: string
          default_sets?: number
          duration_s?: number | null
          emom_interval_sec?: number | null
          equipment?: string | null
          id?: string
          keep_audio?: boolean
          machine_id?: string | null
          name: string
          needs_review?: boolean
          overload_by?: string[]
          overload_note?: string | null
          pattern?: string | null
          progression_id?: string | null
          quality?: string
          region?: string
          regression_id?: string | null
          review_note?: string | null
          role?: string
          slug?: string | null
          source_file?: string | null
          stream_uid?: string | null
          superset_ok?: boolean
          unit?: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          cues?: string[]
          default_reps?: string
          default_sets?: number
          duration_s?: number | null
          emom_interval_sec?: number | null
          equipment?: string | null
          id?: string
          keep_audio?: boolean
          machine_id?: string | null
          name?: string
          needs_review?: boolean
          overload_by?: string[]
          overload_note?: string | null
          pattern?: string | null
          progression_id?: string | null
          quality?: string
          region?: string
          regression_id?: string | null
          review_note?: string | null
          role?: string
          slug?: string | null
          source_file?: string | null
          stream_uid?: string | null
          superset_ok?: boolean
          unit?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_library_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "exercise_library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_library_progression_id_fkey"
            columns: ["progression_id"]
            isOneToOne: false
            referencedRelation: "exercise_library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_library_regression_id_fkey"
            columns: ["regression_id"]
            isOneToOne: false
            referencedRelation: "exercise_library"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_sets: {
        Row: {
          completion_id: string
          exercise_id: string
          id: string
          is_calibration: boolean
          library_id: string | null
          logged_at: string
          reps: number | null
          rir: number | null
          set_number: number
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          completion_id: string
          exercise_id: string
          id?: string
          is_calibration?: boolean
          library_id?: string | null
          logged_at?: string
          reps?: number | null
          rir?: number | null
          set_number: number
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          completion_id?: string
          exercise_id?: string
          id?: string
          is_calibration?: boolean
          library_id?: string | null
          logged_at?: string
          reps?: number | null
          rir?: number | null
          set_number?: number
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_sets_completion_id_fkey"
            columns: ["completion_id"]
            isOneToOne: false
            referencedRelation: "user_workout_completions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_sets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_sets_library_id_fkey"
            columns: ["library_id"]
            isOneToOne: false
            referencedRelation: "exercise_library"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_views: {
        Row: {
          id: string
          library_id: string
          user_id: string
          watched_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          library_id: string
          user_id: string
          watched_at?: string
        }
        Update: {
          id?: string
          library_id?: string
          user_id?: string
          watched_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_views_library_id_fkey"
            columns: ["library_id"]
            isOneToOne: false
            referencedRelation: "exercise_library"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          alternative_coaching_note: string | null
          alternative_name: string | null
          alternative_youtube_url: string | null
          coaching_note: string | null
          created_at: string
          emom_interval_sec: number | null
          focus: string
          id: string
          is_main_lift: boolean
          library_id: string | null
          name: string
          order_index: number
          pattern: string | null
          reps: string
          role: string | null
          sets: number
          superset_with: string | null
          type: string
          usable_in_strength_block: boolean
          workout_block_id: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          alternative_coaching_note?: string | null
          alternative_name?: string | null
          alternative_youtube_url?: string | null
          coaching_note?: string | null
          created_at?: string
          emom_interval_sec?: number | null
          focus?: string
          id?: string
          is_main_lift?: boolean
          library_id?: string | null
          name: string
          order_index?: number
          pattern?: string | null
          reps?: string
          role?: string | null
          sets?: number
          superset_with?: string | null
          type?: string
          usable_in_strength_block?: boolean
          workout_block_id: string
          youtube_url?: string | null
        }
        Update: {
          alternative_coaching_note?: string | null
          alternative_name?: string | null
          alternative_youtube_url?: string | null
          coaching_note?: string | null
          created_at?: string
          emom_interval_sec?: number | null
          focus?: string
          id?: string
          is_main_lift?: boolean
          library_id?: string | null
          name?: string
          order_index?: number
          pattern?: string | null
          reps?: string
          role?: string | null
          sets?: number
          superset_with?: string | null
          type?: string
          usable_in_strength_block?: boolean
          workout_block_id?: string
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_library_id_fkey"
            columns: ["library_id"]
            isOneToOne: false
            referencedRelation: "exercise_library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_superset_with_fkey"
            columns: ["superset_with"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_workout_block_id_fkey"
            columns: ["workout_block_id"]
            isOneToOne: false
            referencedRelation: "workout_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      food_logs: {
        Row: {
          created_at: string
          eaten_on: string
          estimate_note: string | null
          fibre_high: number | null
          fibre_low: number | null
          id: string
          kcal_high: number | null
          kcal_low: number | null
          meal: string
          note: string | null
          photo_path: string | null
          protein_high: number | null
          protein_low: number | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          eaten_on?: string
          estimate_note?: string | null
          fibre_high?: number | null
          fibre_low?: number | null
          id?: string
          kcal_high?: number | null
          kcal_low?: number | null
          meal: string
          note?: string | null
          photo_path?: string | null
          protein_high?: number | null
          protein_low?: number | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          eaten_on?: string
          estimate_note?: string | null
          fibre_high?: number | null
          fibre_low?: number | null
          id?: string
          kcal_high?: number | null
          kcal_low?: number | null
          meal?: string
          note?: string | null
          photo_path?: string | null
          protein_high?: number | null
          protein_low?: number | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      fuel_profiles: {
        Row: {
          birth_year: number
          created_at: string
          daytime: number
          diet: string
          goal: string
          height_cm: number
          other_sport: number
          sex: string
          show_numbers: boolean
          steps: number
          updated_at: string
          user_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          birth_year: number
          created_at?: string
          daytime?: number
          diet?: string
          goal: string
          height_cm: number
          other_sport?: number
          sex: string
          show_numbers?: boolean
          steps?: number
          updated_at?: string
          user_id: string
          weight_kg: number
        }
        Update: {
          birth_year?: number
          created_at?: string
          daytime?: number
          diet?: string
          goal?: string
          height_cm?: number
          other_sport?: number
          sex?: string
          show_numbers?: boolean
          steps?: number
          updated_at?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: []
      }
      fuel_reviews: {
        Row: {
          adjustment: string | null
          created_at: string
          focus: string
          habits_only: boolean
          id: string
          numbers: NonNullable<Json>
          seen_at: string | null
          user_id: string
          verdict: string
          week_start: string
          went_wrong: string[]
          worked: string[]
        }
        ComputedFields: never
        Insert: {
          adjustment?: string | null
          created_at?: string
          focus: string
          habits_only?: boolean
          id?: string
          numbers?: NonNullable<Json>
          seen_at?: string | null
          user_id: string
          verdict: string
          week_start: string
          went_wrong?: string[]
          worked?: string[]
        }
        Update: {
          adjustment?: string | null
          created_at?: string
          focus?: string
          habits_only?: boolean
          id?: string
          numbers?: NonNullable<Json>
          seen_at?: string | null
          user_id?: string
          verdict?: string
          week_start?: string
          went_wrong?: string[]
          worked?: string[]
        }
        Relationships: []
      }
      invites: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          free_days: number
          id: string
          kind: string
          max_uses: number
          note: string | null
          referrer_id: string | null
          revoked: boolean
          sent_at: string | null
          uses: number
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          free_days?: number
          id?: string
          kind?: string
          max_uses?: number
          note?: string | null
          referrer_id?: string | null
          revoked?: boolean
          sent_at?: string | null
          uses?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          free_days?: number
          id?: string
          kind?: string
          max_uses?: number
          note?: string | null
          referrer_id?: string | null
          revoked?: boolean
          sent_at?: string | null
          uses?: number
        }
        Relationships: []
      }
      lifecycle_messages: {
        Row: {
          key: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          key: string
          sent_at?: string
          user_id: string
        }
        Update: {
          key?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_exercise_overrides: {
        Row: {
          exercise_id: string
          id: string
          paused: boolean
          reps: string | null
          sets: number | null
          source: string
          target_load_kg: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exercise_id: string
          id?: string
          paused?: boolean
          reps?: string | null
          sets?: number | null
          source?: string
          target_load_kg?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          exercise_id?: string
          id?: string
          paused?: boolean
          reps?: string | null
          sets?: number | null
          source?: string
          target_load_kg?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_exercise_overrides_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      member_plans: {
        Row: {
          block_number: number
          block_start_date: string
          block_weeks: number
          created_at: string
          deload_week: number
          id: string
          season_number: number
          status: string
          training_block_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          block_number?: number
          block_start_date?: string
          block_weeks?: number
          created_at?: string
          deload_week?: number
          id?: string
          season_number?: number
          status?: string
          training_block_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          block_number?: number
          block_start_date?: string
          block_weeks?: number
          created_at?: string
          deload_week?: number
          id?: string
          season_number?: number
          status?: string
          training_block_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_plans_training_block_id_fkey"
            columns: ["training_block_id"]
            isOneToOne: false
            referencedRelation: "training_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          beta_tester: boolean
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          founding_number: number | null
          invite_id: string | null
          pass_ends_at: string | null
          pass_paid_at: string | null
          pass_payment: string | null
          pass_starts_at: string | null
          plan: string | null
          plan_started_at: string | null
          referred_by: string | null
          reminded_1_at: string | null
          reminded_7_at: string | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          beta_tester?: boolean
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          founding_number?: number | null
          invite_id?: string | null
          pass_ends_at?: string | null
          pass_paid_at?: string | null
          pass_payment?: string | null
          pass_starts_at?: string | null
          plan?: string | null
          plan_started_at?: string | null
          referred_by?: string | null
          reminded_1_at?: string | null
          reminded_7_at?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          beta_tester?: boolean
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          founding_number?: number | null
          invite_id?: string | null
          pass_ends_at?: string | null
          pass_paid_at?: string | null
          pass_payment?: string | null
          pass_starts_at?: string | null
          plan?: string | null
          plan_started_at?: string | null
          referred_by?: string | null
          reminded_1_at?: string | null
          reminded_7_at?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
        ]
      }
      method_rules: {
        Row: {
          action: NonNullable<Json>
          active: boolean
          condition: NonNullable<Json>
          created_at: string
          description: string
          id: string
          name: string
          priority: number
          step: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action?: NonNullable<Json>
          active?: boolean
          condition?: NonNullable<Json>
          created_at?: string
          description: string
          id?: string
          name: string
          priority?: number
          step: string
          updated_at?: string
        }
        Update: {
          action?: NonNullable<Json>
          active?: boolean
          condition?: NonNullable<Json>
          created_at?: string
          description?: string
          id?: string
          name?: string
          priority?: number
          step?: string
          updated_at?: string
        }
        Relationships: []
      }
      method_settings: {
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
      mobility_flows: {
        Row: {
          created_at: string
          description: string
          duration_minutes: number
          id: string
          tag: string
          title: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          tag?: string
          title: string
          youtube_url?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          tag?: string
          title?: string
          youtube_url?: string | null
        }
        Relationships: []
      }
      recipes: {
        Row: {
          cook_time: number | null
          created_at: string
          description: string
          id: string
          image_url: string | null
          ingredients: string
          instructions: string
          prep_time: number | null
          servings: number | null
          title: string
          week_label: string | null
        }
        ComputedFields: never
        Insert: {
          cook_time?: number | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          ingredients?: string
          instructions?: string
          prep_time?: number | null
          servings?: number | null
          title: string
          week_label?: string | null
        }
        Update: {
          cook_time?: number | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          ingredients?: string
          instructions?: string
          prep_time?: number | null
          servings?: number | null
          title?: string
          week_label?: string | null
        }
        Relationships: []
      }
      referral_rewards: {
        Row: {
          amount_cents: number | null
          created_at: string
          credited_at: string | null
          id: string
          referred_id: string
          referrer_id: string
          status: string
          stripe_balance_txn: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          created_at?: string
          credited_at?: string | null
          id?: string
          referred_id: string
          referrer_id: string
          status?: string
          stripe_balance_txn?: string | null
        }
        Update: {
          amount_cents?: number | null
          created_at?: string
          credited_at?: string | null
          id?: string
          referred_id?: string
          referrer_id?: string
          status?: string
          stripe_balance_txn?: string | null
        }
        Relationships: []
      }
      robbe_answers: {
        Row: {
          answer: string
          created_at: string
          id: string
          question_id: string
          rule_id: string | null
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          id?: string
          question_id: string
          rule_id?: string | null
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          question_id?: string
          rule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "robbe_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "robbe_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "robbe_answers_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "method_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      robbe_questions: {
        Row: {
          context: string | null
          created_at: string
          id: string
          question: string
          source: string
          status: string
          step: string
        }
        ComputedFields: never
        Insert: {
          context?: string | null
          created_at?: string
          id?: string
          question: string
          source?: string
          status?: string
          step: string
        }
        Update: {
          context?: string | null
          created_at?: string
          id?: string
          question?: string
          source?: string
          status?: string
          step?: string
        }
        Relationships: []
      }
      run_logs: {
        Row: {
          avg_hr: number | null
          created_at: string
          distance_km: number | null
          duration_sec: number | null
          feel: number | null
          id: string
          note: string | null
          plan_id: string | null
          run_date: string
          session_type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_hr?: number | null
          created_at?: string
          distance_km?: number | null
          duration_sec?: number | null
          feel?: number | null
          id?: string
          note?: string | null
          plan_id?: string | null
          run_date?: string
          session_type?: string | null
          user_id: string
        }
        Update: {
          avg_hr?: number | null
          created_at?: string
          distance_km?: number | null
          duration_sec?: number | null
          feel?: number | null
          id?: string
          note?: string | null
          plan_id?: string | null
          run_date?: string
          session_type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_logs_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "running_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      running_intake: {
        Row: {
          created_at: string
          goal_time_sec: number | null
          km_per_week: number
          other_sports: string | null
          race_date: string | null
          updated_at: string
          user_id: string
          years_running: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal_time_sec?: number | null
          km_per_week: number
          other_sports?: string | null
          race_date?: string | null
          updated_at?: string
          user_id: string
          years_running?: number
        }
        Update: {
          created_at?: string
          goal_time_sec?: number | null
          km_per_week?: number
          other_sports?: string | null
          race_date?: string | null
          updated_at?: string
          user_id?: string
          years_running?: number
        }
        Relationships: []
      }
      running_plans: {
        Row: {
          attempts: number
          block_start: string
          context: NonNullable<Json>
          created_at: string
          goal: string
          id: string
          notes: string[]
          plan: NonNullable<Json>
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          block_start: string
          context: NonNullable<Json>
          created_at?: string
          goal: string
          id?: string
          notes?: string[]
          plan: NonNullable<Json>
          source: string
          user_id: string
        }
        Update: {
          attempts?: number
          block_start?: string
          context?: NonNullable<Json>
          created_at?: string
          goal?: string
          id?: string
          notes?: string[]
          plan?: NonNullable<Json>
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      suggestions: {
        Row: {
          created_at: string
          decided_at: string | null
          exercise_id: string | null
          id: string
          payload: NonNullable<Json>
          reason: string
          rule_id: string | null
          source: string
          status: string
          type: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          exercise_id?: string | null
          id?: string
          payload?: NonNullable<Json>
          reason: string
          rule_id?: string | null
          source?: string
          status?: string
          type: string
          user_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          exercise_id?: string | null
          id?: string
          payload?: NonNullable<Json>
          reason?: string
          rule_id?: string | null
          source?: string
          status?: string
          type?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "suggestions_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suggestions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "method_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      training_blocks: {
        Row: {
          block_number: number
          created_at: string
          id: string
          power_included: boolean
          starts_on: string
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_number: number
          created_at?: string
          id?: string
          power_included?: boolean
          starts_on: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          block_number?: number
          created_at?: string
          id?: string
          power_included?: boolean
          starts_on?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          ask_when_longer: boolean
          conditioning_goal: string | null
          created_at: string
          equipment_access: string
          experience_level: string
          focus_conditioning: number
          focus_mobility: number
          focus_strength: number
          goal: string | null
          health_consent_at: string | null
          id: string
          legal_version: string | null
          onboarding_completed: boolean
          preferred_days: string[]
          session_minutes: number
          terms_accepted_at: string | null
          training_start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ask_when_longer?: boolean
          conditioning_goal?: string | null
          created_at?: string
          equipment_access?: string
          experience_level?: string
          focus_conditioning?: number
          focus_mobility?: number
          focus_strength?: number
          goal?: string | null
          health_consent_at?: string | null
          id?: string
          legal_version?: string | null
          onboarding_completed?: boolean
          preferred_days?: string[]
          session_minutes?: number
          terms_accepted_at?: string | null
          training_start_date?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ask_when_longer?: boolean
          conditioning_goal?: string | null
          created_at?: string
          equipment_access?: string
          experience_level?: string
          focus_conditioning?: number
          focus_mobility?: number
          focus_strength?: number
          goal?: string | null
          health_consent_at?: string | null
          id?: string
          legal_version?: string | null
          onboarding_completed?: boolean
          preferred_days?: string[]
          session_minutes?: number
          terms_accepted_at?: string | null
          training_start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_workout_completions: {
        Row: {
          completed_at: string
          day_date: string
          id: string
          user_id: string
          week_number: number
          workout_block_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          day_date: string
          id?: string
          user_id: string
          week_number: number
          workout_block_id: string
        }
        Update: {
          completed_at?: string
          day_date?: string
          id?: string
          user_id?: string
          week_number?: number
          workout_block_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_workout_completions_workout_block_id_fkey"
            columns: ["workout_block_id"]
            isOneToOne: false
            referencedRelation: "workout_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist: {
        Row: {
          confirm_sent_at: string | null
          confirmed_at: string | null
          created_at: string
          email: string
          goal: string | null
          id: string
          invite_id: string | null
          invite_kind: string | null
          invited_at: string | null
          mail_attempts: number
          marketing_ok: boolean
          ref: string | null
          source: string | null
          token: string
          unsubscribed_at: string | null
          welcome_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          confirm_sent_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          email: string
          goal?: string | null
          id?: string
          invite_id?: string | null
          invite_kind?: string | null
          invited_at?: string | null
          mail_attempts?: number
          marketing_ok?: boolean
          ref?: string | null
          source?: string | null
          token?: string
          unsubscribed_at?: string | null
          welcome_sent_at?: string | null
        }
        Update: {
          confirm_sent_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          email?: string
          goal?: string | null
          id?: string
          invite_id?: string | null
          invite_kind?: string | null
          invited_at?: string | null
          mail_attempts?: number
          marketing_ok?: boolean
          ref?: string | null
          source?: string | null
          token?: string
          unsubscribed_at?: string | null
          welcome_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_checkins: {
        Row: {
          created_at: string
          energy_levels: number
          hard_this_week: string | null
          id: string
          nutrition_adherence: number
          pain: boolean
          pain_detail: string | null
          sleep_quality: number
          stress_level: number | null
          user_id: string
          waist_cm: number | null
          weight_kg: number | null
          workouts_completed: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          energy_levels?: number
          hard_this_week?: string | null
          id?: string
          nutrition_adherence?: number
          pain?: boolean
          pain_detail?: string | null
          sleep_quality?: number
          stress_level?: number | null
          user_id: string
          waist_cm?: number | null
          weight_kg?: number | null
          workouts_completed?: number
        }
        Update: {
          created_at?: string
          energy_levels?: number
          hard_this_week?: string | null
          id?: string
          nutrition_adherence?: number
          pain?: boolean
          pain_detail?: string | null
          sleep_quality?: number
          stress_level?: number | null
          user_id?: string
          waist_cm?: number | null
          weight_kg?: number | null
          workouts_completed?: number
        }
        Relationships: []
      }
      workout_blocks: {
        Row: {
          created_at: string
          day_type: string
          id: string
          training_block_id: string | null
          week_number: number
          workout_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_type: string
          id?: string
          training_block_id?: string | null
          week_number: number
          workout_name: string
        }
        Update: {
          created_at?: string
          day_type?: string
          id?: string
          training_block_id?: string | null
          week_number?: number
          workout_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_blocks_training_block_id_fkey"
            columns: ["training_block_id"]
            isOneToOne: false
            referencedRelation: "training_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      beta_ends_at: { Args: Record<PropertyKey, never>; Returns: string }
      beta_seats_left: { Args: Record<PropertyKey, never>; Returns: number }
      check_cron_token: { Args: { _token: string }; Returns: boolean }
      claim_invite: {
        Args: { _code: string; _email: string }
        Returns: {
          code: string
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          free_days: number
          id: string
          kind: string
          max_uses: number
          note: string | null
          referrer_id: string | null
          revoked: boolean
          sent_at: string | null
          uses: number
        }
        SetofOptions: {
          from: "*"
          to: "invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_session: {
        Args: {
          _day_date: string
          _sets: Json
          _week_number: number
          _workout_block_id: string
        }
        Returns: string
      }
      decide_suggestion: {
        Args: { _decision: string; _suggestion_id: string }
        Returns: undefined
      }
      founding_spots_left: { Args: Record<PropertyKey, never>; Returns: number }
      has_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      launch_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      release_invite: { Args: { _id: string }; Returns: undefined }
      waitlist_next: {
        Args: { _kind: string; _limit: number }
        Returns: {
          email: string
          id: string
          invited_at: string
          token: string
        }[]
      }
    }
    Enums: {
      app_role: "admin"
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
      app_role: ["admin"],
    },
  },
} as const

