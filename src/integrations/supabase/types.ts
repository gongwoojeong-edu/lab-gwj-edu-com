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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      analysis_review_requests: {
        Row: {
          analysis_rate: number
          attempt_no: number
          created_at: string
          id: string
          requested_at: string
          required_filled: boolean
          responded_at: string | null
          responded_by: string | null
          response_note: string | null
          sentence_id: string
          status: Database["public"]["Enums"]["analysis_review_status"]
          track: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis_rate?: number
          attempt_no?: number
          created_at?: string
          id?: string
          requested_at?: string
          required_filled?: boolean
          responded_at?: string | null
          responded_by?: string | null
          response_note?: string | null
          sentence_id: string
          status?: Database["public"]["Enums"]["analysis_review_status"]
          track?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          analysis_rate?: number
          attempt_no?: number
          created_at?: string
          id?: string
          requested_at?: string
          required_filled?: boolean
          responded_at?: string | null
          responded_by?: string | null
          response_note?: string | null
          sentence_id?: string
          status?: Database["public"]["Enums"]["analysis_review_status"]
          track?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      analysis_skip_requests: {
        Row: {
          id: string
          request_kind: string
          requested_at: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sentence_id: string
          status: string
          student_note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          request_kind?: string
          requested_at?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sentence_id: string
          status?: string
          student_note?: string | null
          user_id: string
        }
        Update: {
          id?: string
          request_kind?: string
          requested_at?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sentence_id?: string
          status?: string
          student_note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      assignments: {
        Row: {
          created_at: string
          description: string | null
          due_at: string | null
          id: string
          include_analysis: boolean
          include_pre: boolean
          include_translation: boolean
          include_wordtest: boolean
          mem_direction:
            | Database["public"]["Enums"]["mem_direction_setting"]
            | null
          mem_include_interpret: boolean | null
          mem_include_translate: boolean | null
          round_no: number
          sentence_id: string | null
          student_id: string | null
          task_mode: Database["public"]["Enums"]["passage_task_mode"] | null
          teacher_id: string
          title: string
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          due_at?: string | null
          id?: string
          include_analysis?: boolean
          include_pre?: boolean
          include_translation?: boolean
          include_wordtest?: boolean
          mem_direction?:
            | Database["public"]["Enums"]["mem_direction_setting"]
            | null
          mem_include_interpret?: boolean | null
          mem_include_translate?: boolean | null
          round_no?: number
          sentence_id?: string | null
          student_id?: string | null
          task_mode?: Database["public"]["Enums"]["passage_task_mode"] | null
          teacher_id: string
          title: string
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          due_at?: string | null
          id?: string
          include_analysis?: boolean
          include_pre?: boolean
          include_translation?: boolean
          include_wordtest?: boolean
          mem_direction?:
            | Database["public"]["Enums"]["mem_direction_setting"]
            | null
          mem_include_interpret?: boolean | null
          mem_include_translate?: boolean | null
          round_no?: number
          sentence_id?: string | null
          student_id?: string | null
          task_mode?: Database["public"]["Enums"]["passage_task_mode"] | null
          teacher_id?: string
          title?: string
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "textbook_units"
            referencedColumns: ["id"]
          },
        ]
      }
      badge_offsets: {
        Row: {
          dx: number
          id: string
          owner_id: string
          sentence_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          dx?: number
          id?: string
          owner_id: string
          sentence_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          dx?: number
          id?: string
          owner_id?: string
          sentence_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      class_review_items: {
        Row: {
          approval_id: string | null
          coach_memo: string | null
          coach_memo_text: string | null
          created_at: string
          created_by: string
          done_at: string | null
          id: string
          note: string | null
          sentence_id: string
          status: string
          teacher_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          coach_memo?: string | null
          coach_memo_text?: string | null
          created_at?: string
          created_by?: string
          done_at?: string | null
          id?: string
          note?: string | null
          sentence_id: string
          status?: string
          teacher_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_id?: string | null
          coach_memo?: string | null
          coach_memo_text?: string | null
          created_at?: string
          created_by?: string
          done_at?: string | null
          id?: string
          note?: string | null
          sentence_id?: string
          status?: string
          teacher_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      class_session_attendance: {
        Row: {
          approval_id: string | null
          created_at: string
          held_at: string
          id: string
          sentence_id: string
          teacher_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          created_at?: string
          held_at?: string
          id?: string
          sentence_id: string
          teacher_id?: string | null
          user_id: string
        }
        Update: {
          approval_id?: string | null
          created_at?: string
          held_at?: string
          id?: string
          sentence_id?: string
          teacher_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      handout_results: {
        Row: {
          created_at: string
          id: string
          is_integrated: boolean
          sentence_id: string | null
          session_no: number
          syntax_ho_result: string | null
          teacher_id: string | null
          test_date: string
          updated_at: string
          user_id: string
          word_ho_score: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_integrated?: boolean
          sentence_id?: string | null
          session_no?: number
          syntax_ho_result?: string | null
          teacher_id?: string | null
          test_date?: string
          updated_at?: string
          user_id: string
          word_ho_score?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          is_integrated?: boolean
          sentence_id?: string | null
          session_no?: number
          syntax_ho_result?: string | null
          teacher_id?: string | null
          test_date?: string
          updated_at?: string
          user_id?: string
          word_ho_score?: number | null
        }
        Relationships: []
      }
      idiom_test_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          completed_at: string | null
          correct: number | null
          created_at: string
          id: string
          item_ids: NonNullable<Json>
          results: Json | null
          score: number | null
          total: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          completed_at?: string | null
          correct?: number | null
          created_at?: string
          id?: string
          item_ids: NonNullable<Json>
          results?: Json | null
          score?: number | null
          total: number
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          completed_at?: string | null
          correct?: number | null
          created_at?: string
          id?: string
          item_ids?: NonNullable<Json>
          results?: Json | null
          score?: number | null
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      idioms: {
        Row: {
          created_at: string
          id: string
          indices: number[]
          meaning: string
          sentence_id: string
          surface: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          indices: number[]
          meaning: string
          sentence_id: string
          surface: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          indices?: number[]
          meaning?: string
          sentence_id?: string
          surface?: string
          user_id?: string | null
        }
        Relationships: []
      }
      import_tokens: {
        Row: {
          created_at: string
          id: string
          label: string
          last_used_at: string | null
          revoked: boolean
          teacher_id: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string
          last_used_at?: string | null
          revoked?: boolean
          teacher_id: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          last_used_at?: string | null
          revoked?: boolean
          teacher_id?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      level_labels: {
        Row: {
          label: string
          level: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          label: string
          level: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          label?: string
          level?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      material_view_requests: {
        Row: {
          created_at: string
          id: string
          requested_at: string
          responded_at: string | null
          responded_by: string | null
          status: string
          unit_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          requested_at?: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
          unit_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          requested_at?: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
          unit_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_view_requests_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "textbook_units"
            referencedColumns: ["id"]
          },
        ]
      }
      memorization_recordings: {
        Row: {
          created_at: string
          duration_ms: number | null
          id: string
          mem_direction: string | null
          mime: string | null
          sentence_id: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number | null
          id?: string
          mem_direction?: string | null
          mime?: string | null
          sentence_id: string
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          id?: string
          mem_direction?: string | null
          mime?: string | null
          sentence_id?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: []
      }
      modifier_relations: {
        Row: {
          created_at: string
          id: string
          sentence_id: string
          source_owner_id: string
          target_owner_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sentence_id: string
          source_owner_id: string
          target_owner_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          sentence_id?: string
          source_owner_id?: string
          target_owner_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      orbit_campus_cache: {
        Row: {
          id: string
          name: string
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          name: string
          synced_at?: string
        }
        Update: {
          id?: string
          name?: string
          synced_at?: string
        }
        Relationships: []
      }
      orbit_staff_cache: {
        Row: {
          active: boolean
          auth_user_id: string | null
          campus_id: string | null
          campus_name: string | null
          employee_no: string | null
          id: string
          name: string
          platform_auth_user_id: string | null
          rank: number
          subjects: string[]
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auth_user_id?: string | null
          campus_id?: string | null
          campus_name?: string | null
          employee_no?: string | null
          id: string
          name: string
          platform_auth_user_id?: string | null
          rank?: number
          subjects?: string[]
          synced_at?: string
        }
        Update: {
          active?: boolean
          auth_user_id?: string | null
          campus_id?: string | null
          campus_name?: string | null
          employee_no?: string | null
          id?: string
          name?: string
          platform_auth_user_id?: string | null
          rank?: number
          subjects?: string[]
          synced_at?: string
        }
        Relationships: []
      }
      owner_progress: {
        Row: {
          completed: boolean
          created_at: string
          custom_answer: Json | null
          id: string
          owner_id: string
          progress: Json | null
          sentence_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          custom_answer?: Json | null
          id?: string
          owner_id: string
          progress?: Json | null
          sentence_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          completed?: boolean
          created_at?: string
          custom_answer?: Json | null
          id?: string
          owner_id?: string
          progress?: Json | null
          sentence_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      paragraph_flow_progress: {
        Row: {
          attempt_count: number
          best_score: number | null
          created_at: string
          id: string
          passed_at: string | null
          unit_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          best_score?: number | null
          created_at?: string
          id?: string
          passed_at?: string | null
          unit_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempt_count?: number
          best_score?: number | null
          created_at?: string
          id?: string
          passed_at?: string | null
          unit_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paragraph_flow_progress_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "textbook_units"
            referencedColumns: ["id"]
          },
        ]
      }
      passage_audio: {
        Row: {
          created_at: string
          duration_ms: number | null
          id: string
          sentence_id: string
          source: string
          storage_path: string
          updated_at: string
          voice_label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number | null
          id?: string
          sentence_id: string
          source?: string
          storage_path: string
          updated_at?: string
          voice_label?: string | null
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          id?: string
          sentence_id?: string
          source?: string
          storage_path?: string
          updated_at?: string
          voice_label?: string | null
        }
        Relationships: []
      }
      points_log: {
        Row: {
          created_at: string
          delta: number
          id: string
          reason: string
          sentence_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          reason: string
          sentence_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          reason?: string
          sentence_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      print_requests: {
        Row: {
          created_at: string
          file_url: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          note: string | null
          requested_at: string
          sentence_id: string
          status: Database["public"]["Enums"]["print_request_status"]
          teacher_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_url?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          requested_at?: string
          sentence_id: string
          status?: Database["public"]["Enums"]["print_request_status"]
          teacher_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_url?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          requested_at?: string
          sentence_id?: string
          status?: Database["public"]["Enums"]["print_request_status"]
          teacher_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pronoun_referent_ai_reviews: {
        Row: {
          approval_id: string
          items: NonNullable<Json>
          model: string | null
          reviewed_at: string
          sentence_id: string
          source_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id: string
          items?: NonNullable<Json>
          model?: string | null
          reviewed_at?: string
          sentence_id: string
          source_key: string
          user_id: string
        }
        Update: {
          approval_id?: string
          items?: NonNullable<Json>
          model?: string | null
          reviewed_at?: string
          sentence_id?: string
          source_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pronoun_referent_ai_reviews_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: true
            referencedRelation: "sentence_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      pronoun_referents: {
        Row: {
          id: string
          kind: string
          non_pronoun_type: string | null
          outside_text: string | null
          sentence_id: string
          target_index: number | null
          updated_at: string
          user_id: string
          word: string
          word_index: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          non_pronoun_type?: string | null
          outside_text?: string | null
          sentence_id: string
          target_index?: number | null
          updated_at?: string
          user_id: string
          word: string
          word_index: number
        }
        Update: {
          id?: string
          kind?: string
          non_pronoun_type?: string | null
          outside_text?: string | null
          sentence_id?: string
          target_index?: number | null
          updated_at?: string
          user_id?: string
          word?: string
          word_index?: number
        }
        Relationships: []
      }
      punctuation_ai_reviews: {
        Row: {
          approval_id: string
          items: NonNullable<Json>
          model: string | null
          reviewed_at: string
          sentence_id: string
          source_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id: string
          items?: NonNullable<Json>
          model?: string | null
          reviewed_at?: string
          sentence_id: string
          source_key: string
          user_id: string
        }
        Update: {
          approval_id?: string
          items?: NonNullable<Json>
          model?: string | null
          reviewed_at?: string
          sentence_id?: string
          source_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "punctuation_ai_reviews_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: true
            referencedRelation: "sentence_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      punctuation_marks: {
        Row: {
          id: string
          kind: string
          mark: string
          mark_index: number
          sentence_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          mark: string
          mark_index: number
          sentence_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          mark?: string
          mark_index?: number
          sentence_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referent_relations: {
        Row: {
          created_at: string
          id: string
          sentence_id: string
          source_owner_id: string
          target_owner_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sentence_id: string
          source_owner_id: string
          target_owner_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          sentence_id?: string
          source_owner_id?: string
          target_owner_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sentence_annotation_history: {
        Row: {
          action: string
          actor_id: string
          annotation_id: string
          created_at: string
          id: string
          rev: number
          strokes: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          annotation_id: string
          created_at?: string
          id?: string
          rev: number
          strokes: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string
          annotation_id?: string
          created_at?: string
          id?: string
          rev?: number
          strokes?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "sentence_annotation_history_annotation_id_fkey"
            columns: ["annotation_id"]
            isOneToOne: false
            referencedRelation: "sentence_annotations"
            referencedColumns: ["id"]
          },
        ]
      }
      sentence_annotations: {
        Row: {
          aspect: number
          author_id: string
          created_at: string
          deleted_at: string | null
          id: string
          rev: number
          scope: string
          sentence_id: string
          strokes: NonNullable<Json>
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          aspect?: number
          author_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          rev?: number
          scope?: string
          sentence_id: string
          strokes?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          aspect?: number
          author_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          rev?: number
          scope?: string
          sentence_id?: string
          strokes?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sentence_approvals: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assignment_id: string | null
          attempt_no: number
          created_at: string
          feedback_resolved: boolean
          grade: string | null
          held_at: string | null
          held_by: string | null
          held_memo: string | null
          held_teacher_id: string | null
          id: string
          manual_copy_suspect: boolean
          memo: string | null
          praise_text: string | null
          redo_start_step: string | null
          requested_at: string
          resolved_feedback: boolean
          sentence_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assignment_id?: string | null
          attempt_no?: number
          created_at?: string
          feedback_resolved?: boolean
          grade?: string | null
          held_at?: string | null
          held_by?: string | null
          held_memo?: string | null
          held_teacher_id?: string | null
          id?: string
          manual_copy_suspect?: boolean
          memo?: string | null
          praise_text?: string | null
          redo_start_step?: string | null
          requested_at?: string
          resolved_feedback?: boolean
          sentence_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assignment_id?: string | null
          attempt_no?: number
          created_at?: string
          feedback_resolved?: boolean
          grade?: string | null
          held_at?: string | null
          held_by?: string | null
          held_memo?: string | null
          held_teacher_id?: string | null
          id?: string
          manual_copy_suspect?: boolean
          memo?: string | null
          praise_text?: string | null
          redo_start_step?: string | null
          requested_at?: string
          resolved_feedback?: boolean
          sentence_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sentence_approvals_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      sentence_attempt_logs: {
        Row: {
          analysis_match_rate: number
          analysis_passed: boolean
          assignment_id: string | null
          attempt_no: number
          attempt_source: string
          completed_at: string
          created_at: string
          id: string
          owner_diff: NonNullable<Json>
          sentence_id: string
          started_at: string | null
          translation_text: string | null
          user_id: string
          word_test_passed: boolean
          word_test_score: number
        }
        ComputedFields: never
        Insert: {
          analysis_match_rate?: number
          analysis_passed?: boolean
          assignment_id?: string | null
          attempt_no?: number
          attempt_source?: string
          completed_at?: string
          created_at?: string
          id?: string
          owner_diff?: NonNullable<Json>
          sentence_id: string
          started_at?: string | null
          translation_text?: string | null
          user_id: string
          word_test_passed?: boolean
          word_test_score?: number
        }
        Update: {
          analysis_match_rate?: number
          analysis_passed?: boolean
          assignment_id?: string | null
          attempt_no?: number
          attempt_source?: string
          completed_at?: string
          created_at?: string
          id?: string
          owner_diff?: NonNullable<Json>
          sentence_id?: string
          started_at?: string | null
          translation_text?: string | null
          user_id?: string
          word_test_passed?: boolean
          word_test_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "sentence_attempt_logs_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      sentence_progress: {
        Row: {
          analysis_done: boolean
          analysis_match_rate: number | null
          assignment_id: string | null
          coach_flagged_at: string | null
          created_at: string
          id: string
          last_activity_at: string | null
          last_coach_memo: string | null
          last_grade: string | null
          last_memo: string | null
          last_redo_memo: string | null
          mem_attempt_count: number
          mem_cloze_done: boolean
          mem_dictation_done: boolean
          mem_dictation_score: number | null
          mem_direction: string | null
          mem_en_to_ko_done: boolean
          mem_interpret_done: boolean
          mem_interpret_score: number | null
          mem_ko_to_en_done: boolean
          mem_listen_done: boolean
          mem_passed_at: string | null
          mem_record_done: boolean
          mem_scramble_done: boolean
          mem_speech_done: boolean
          mem_translate_done: boolean
          mem_translate_score: number | null
          passed_at: string | null
          pre_done: boolean
          redo_requested_at: string | null
          sentence_id: string
          status: string
          translation_done: boolean
          updated_at: string
          user_id: string | null
          word_test_done: boolean
        }
        ComputedFields: never
        Insert: {
          analysis_done?: boolean
          analysis_match_rate?: number | null
          assignment_id?: string | null
          coach_flagged_at?: string | null
          created_at?: string
          id?: string
          last_activity_at?: string | null
          last_coach_memo?: string | null
          last_grade?: string | null
          last_memo?: string | null
          last_redo_memo?: string | null
          mem_attempt_count?: number
          mem_cloze_done?: boolean
          mem_dictation_done?: boolean
          mem_dictation_score?: number | null
          mem_direction?: string | null
          mem_en_to_ko_done?: boolean
          mem_interpret_done?: boolean
          mem_interpret_score?: number | null
          mem_ko_to_en_done?: boolean
          mem_listen_done?: boolean
          mem_passed_at?: string | null
          mem_record_done?: boolean
          mem_scramble_done?: boolean
          mem_speech_done?: boolean
          mem_translate_done?: boolean
          mem_translate_score?: number | null
          passed_at?: string | null
          pre_done?: boolean
          redo_requested_at?: string | null
          sentence_id: string
          status?: string
          translation_done?: boolean
          updated_at?: string
          user_id?: string | null
          word_test_done?: boolean
        }
        Update: {
          analysis_done?: boolean
          analysis_match_rate?: number | null
          assignment_id?: string | null
          coach_flagged_at?: string | null
          created_at?: string
          id?: string
          last_activity_at?: string | null
          last_coach_memo?: string | null
          last_grade?: string | null
          last_memo?: string | null
          last_redo_memo?: string | null
          mem_attempt_count?: number
          mem_cloze_done?: boolean
          mem_dictation_done?: boolean
          mem_dictation_score?: number | null
          mem_direction?: string | null
          mem_en_to_ko_done?: boolean
          mem_interpret_done?: boolean
          mem_interpret_score?: number | null
          mem_ko_to_en_done?: boolean
          mem_listen_done?: boolean
          mem_passed_at?: string | null
          mem_record_done?: boolean
          mem_scramble_done?: boolean
          mem_speech_done?: boolean
          mem_translate_done?: boolean
          mem_translate_score?: number | null
          passed_at?: string | null
          pre_done?: boolean
          redo_requested_at?: string | null
          sentence_id?: string
          status?: string
          translation_done?: boolean
          updated_at?: string
          user_id?: string | null
          word_test_done?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "sentence_progress_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      sentence_skeletons: {
        Row: {
          created_at: string
          english: string
          items: NonNullable<Json>
          model: string | null
          sentence_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          english: string
          items: NonNullable<Json>
          model?: string | null
          sentence_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          english?: string
          items?: NonNullable<Json>
          model?: string | null
          sentence_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      sentence_translations: {
        Row: {
          id: string
          sentence_id: string
          submitted_at: string
          text: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          sentence_id: string
          submitted_at?: string
          text: string
          user_id?: string | null
        }
        Update: {
          id?: string
          sentence_id?: string
          submitted_at?: string
          text?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sentence_word_extractions: {
        Row: {
          created_at: string
          english: string
          model: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sentence_id: string
          updated_at: string
          words: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          english: string
          model?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sentence_id: string
          updated_at?: string
          words?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          english?: string
          model?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sentence_id?: string
          updated_at?: string
          words?: NonNullable<Json>
        }
        Relationships: []
      }
      skeleton_check_attempts: {
        Row: {
          passed_at: string | null
          sentence_id: string
          updated_at: string
          user_id: string
          wrong_count: number
        }
        ComputedFields: never
        Insert: {
          passed_at?: string | null
          sentence_id: string
          updated_at?: string
          user_id: string
          wrong_count?: number
        }
        Update: {
          passed_at?: string | null
          sentence_id?: string
          updated_at?: string
          user_id?: string
          wrong_count?: number
        }
        Relationships: []
      }
      student_idiom_bank: {
        Row: {
          approval_id: string | null
          created_at: string
          created_by: string | null
          expression: string
          id: string
          meaning: string
          sentence_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          created_at?: string
          created_by?: string | null
          expression: string
          id?: string
          meaning: string
          sentence_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_id?: string | null
          created_at?: string
          created_by?: string | null
          expression?: string
          id?: string
          meaning?: string
          sentence_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_notifications: {
        Row: {
          approval_id: string | null
          body: string | null
          created_at: string
          grade: string | null
          id: string
          kind: string
          read_at: string | null
          sent_by: string | null
          sentence_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          body?: string | null
          created_at?: string
          grade?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          sent_by?: string | null
          sentence_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_id?: string | null
          body?: string | null
          created_at?: string
          grade?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          sent_by?: string | null
          sentence_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_passage_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          important_sentence: boolean
          sentence_id: string
          skip_pre: boolean
          skip_sentence: boolean
          task_mode: Database["public"]["Enums"]["passage_task_mode"] | null
          topic_sentence: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          important_sentence?: boolean
          sentence_id: string
          skip_pre?: boolean
          skip_sentence?: boolean
          task_mode?: Database["public"]["Enums"]["passage_task_mode"] | null
          topic_sentence?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          important_sentence?: boolean
          sentence_id?: string
          skip_pre?: boolean
          skip_sentence?: boolean
          task_mode?: Database["public"]["Enums"]["passage_task_mode"] | null
          topic_sentence?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_profiles: {
        Row: {
          access_level: string | null
          actual_grade: string | null
          analysis_pass_threshold: number
          best_streak: number
          campus: string | null
          created_at: string
          current_level: string
          current_no: number
          current_streak: number
          display_name: string | null
          enrolled_since: string | null
          grade_unlock: string[] | null
          hint_mode_enabled: boolean
          homeroom_teacher_id: string | null
          learning_teacher_ids: string[]
          notes: string | null
          orbit_class_days: string[] | null
          orbit_class_id: string | null
          orbit_class_name: string | null
          orbit_class_schedule: Json | null
          orbit_enrollment_active: boolean
          points: number
          school_name: string | null
          start_level: string
          start_series_id: string | null
          start_unit_id: string | null
          start_volume_id: string | null
          student_no: string
          teacher_id: string | null
          teacher_pin: string | null
          textbook_publisher: string | null
          track_a_label: string | null
          track_b_enabled: boolean
          track_b_label: string | null
          track_b_series_id: string | null
          track_b_unit_id: string | null
          track_b_volume_id: string | null
          unit_workbook_mode: string
          updated_at: string
          user_id: string
          word_test_pass_threshold: number
          word_test_time_limit_sec: number
        }
        ComputedFields: never
        Insert: {
          access_level?: string | null
          actual_grade?: string | null
          analysis_pass_threshold?: number
          best_streak?: number
          campus?: string | null
          created_at?: string
          current_level?: string
          current_no?: number
          current_streak?: number
          display_name?: string | null
          enrolled_since?: string | null
          grade_unlock?: string[] | null
          hint_mode_enabled?: boolean
          homeroom_teacher_id?: string | null
          learning_teacher_ids?: string[]
          notes?: string | null
          orbit_class_days?: string[] | null
          orbit_class_id?: string | null
          orbit_class_name?: string | null
          orbit_class_schedule?: Json | null
          orbit_enrollment_active?: boolean
          points?: number
          school_name?: string | null
          start_level?: string
          start_series_id?: string | null
          start_unit_id?: string | null
          start_volume_id?: string | null
          student_no: string
          teacher_id?: string | null
          teacher_pin?: string | null
          textbook_publisher?: string | null
          track_a_label?: string | null
          track_b_enabled?: boolean
          track_b_label?: string | null
          track_b_series_id?: string | null
          track_b_unit_id?: string | null
          track_b_volume_id?: string | null
          unit_workbook_mode?: string
          updated_at?: string
          user_id: string
          word_test_pass_threshold?: number
          word_test_time_limit_sec?: number
        }
        Update: {
          access_level?: string | null
          actual_grade?: string | null
          analysis_pass_threshold?: number
          best_streak?: number
          campus?: string | null
          created_at?: string
          current_level?: string
          current_no?: number
          current_streak?: number
          display_name?: string | null
          enrolled_since?: string | null
          grade_unlock?: string[] | null
          hint_mode_enabled?: boolean
          homeroom_teacher_id?: string | null
          learning_teacher_ids?: string[]
          notes?: string | null
          orbit_class_days?: string[] | null
          orbit_class_id?: string | null
          orbit_class_name?: string | null
          orbit_class_schedule?: Json | null
          orbit_enrollment_active?: boolean
          points?: number
          school_name?: string | null
          start_level?: string
          start_series_id?: string | null
          start_unit_id?: string | null
          start_volume_id?: string | null
          student_no?: string
          teacher_id?: string | null
          teacher_pin?: string | null
          textbook_publisher?: string | null
          track_a_label?: string | null
          track_b_enabled?: boolean
          track_b_label?: string | null
          track_b_series_id?: string | null
          track_b_unit_id?: string | null
          track_b_volume_id?: string | null
          unit_workbook_mode?: string
          updated_at?: string
          user_id?: string
          word_test_pass_threshold?: number
          word_test_time_limit_sec?: number
        }
        Relationships: []
      }
      student_unit_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          skip_unit: boolean
          unit_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          skip_unit?: boolean
          unit_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          skip_unit?: boolean
          unit_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_unit_overrides_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "textbook_units"
            referencedColumns: ["id"]
          },
        ]
      }
      student_unknown_words: {
        Row: {
          created_at: string
          id: string
          sentence_id: string | null
          user_id: string
          word: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sentence_id?: string | null
          user_id: string
          word: string
        }
        Update: {
          created_at?: string
          id?: string
          sentence_id?: string | null
          user_id?: string
          word?: string
        }
        Relationships: []
      }
      teaching_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          choices: Json | null
          created_at: string
          id: string
          judged_at: string | null
          question: string
          sentence_id: string
          teacher_id: string | null
          updated_at: string
          user_id: string
          verdict: string | null
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          choices?: Json | null
          created_at?: string
          id?: string
          judged_at?: string | null
          question: string
          sentence_id: string
          teacher_id?: string | null
          updated_at?: string
          user_id: string
          verdict?: string | null
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          choices?: Json | null
          created_at?: string
          id?: string
          judged_at?: string | null
          question?: string
          sentence_id?: string
          teacher_id?: string | null
          updated_at?: string
          user_id?: string
          verdict?: string | null
        }
        Relationships: []
      }
      textbook_passages: {
        Row: {
          analysis_status: string
          code: string
          created_at: string
          english: string
          id: string
          korean: string | null
          korean_source: string | null
          mem_cloze_spec: Json | null
          mem_composed_at: string | null
          mem_korean_chunks: Json | null
          mem_status: Database["public"]["Enums"]["passage_mem_status"]
          mem_tokens: Json | null
          passage_no: number
          task_mode: Database["public"]["Enums"]["passage_task_mode"] | null
          textbook_id: string
          tokens: Json | null
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_status?: string
          code: string
          created_at?: string
          english: string
          id?: string
          korean?: string | null
          korean_source?: string | null
          mem_cloze_spec?: Json | null
          mem_composed_at?: string | null
          mem_korean_chunks?: Json | null
          mem_status?: Database["public"]["Enums"]["passage_mem_status"]
          mem_tokens?: Json | null
          passage_no: number
          task_mode?: Database["public"]["Enums"]["passage_task_mode"] | null
          textbook_id: string
          tokens?: Json | null
          unit_id: string
          updated_at?: string
        }
        Update: {
          analysis_status?: string
          code?: string
          created_at?: string
          english?: string
          id?: string
          korean?: string | null
          korean_source?: string | null
          mem_cloze_spec?: Json | null
          mem_composed_at?: string | null
          mem_korean_chunks?: Json | null
          mem_status?: Database["public"]["Enums"]["passage_mem_status"]
          mem_tokens?: Json | null
          passage_no?: number
          task_mode?: Database["public"]["Enums"]["passage_task_mode"] | null
          textbook_id?: string
          tokens?: Json | null
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "textbook_passages_textbook_id_fkey"
            columns: ["textbook_id"]
            isOneToOne: false
            referencedRelation: "textbooks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "textbook_passages_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "textbook_units"
            referencedColumns: ["id"]
          },
        ]
      }
      textbook_series: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          level: string
          series_no: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          level: string
          series_no: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          level?: string
          series_no?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      textbook_units: {
        Row: {
          analysis_pdf_name: string | null
          analysis_pdf_uploaded_at: string | null
          analysis_pdf_url: string | null
          created_at: string
          created_by: string | null
          default_mem_direction: Database["public"]["Enums"]["mem_direction_setting"]
          default_task_mode: Database["public"]["Enums"]["passage_task_mode"]
          description: string | null
          excluded_from_scope: boolean
          id: string
          mem_dictation_blank_ratio: number
          mem_dictation_min_score: number
          mem_include_interpret: boolean
          mem_include_translate: boolean
          mem_require_record: boolean
          structure_data: Json | null
          structure_pdf_name: string | null
          structure_pdf_uploaded_at: string | null
          structure_pdf_url: string | null
          textbook_id: string
          title: string
          unit_no: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_pdf_name?: string | null
          analysis_pdf_uploaded_at?: string | null
          analysis_pdf_url?: string | null
          created_at?: string
          created_by?: string | null
          default_mem_direction?: Database["public"]["Enums"]["mem_direction_setting"]
          default_task_mode?: Database["public"]["Enums"]["passage_task_mode"]
          description?: string | null
          excluded_from_scope?: boolean
          id?: string
          mem_dictation_blank_ratio?: number
          mem_dictation_min_score?: number
          mem_include_interpret?: boolean
          mem_include_translate?: boolean
          mem_require_record?: boolean
          structure_data?: Json | null
          structure_pdf_name?: string | null
          structure_pdf_uploaded_at?: string | null
          structure_pdf_url?: string | null
          textbook_id: string
          title: string
          unit_no: number
          updated_at?: string
        }
        Update: {
          analysis_pdf_name?: string | null
          analysis_pdf_uploaded_at?: string | null
          analysis_pdf_url?: string | null
          created_at?: string
          created_by?: string | null
          default_mem_direction?: Database["public"]["Enums"]["mem_direction_setting"]
          default_task_mode?: Database["public"]["Enums"]["passage_task_mode"]
          description?: string | null
          excluded_from_scope?: boolean
          id?: string
          mem_dictation_blank_ratio?: number
          mem_dictation_min_score?: number
          mem_include_interpret?: boolean
          mem_include_translate?: boolean
          mem_require_record?: boolean
          structure_data?: Json | null
          structure_pdf_name?: string | null
          structure_pdf_uploaded_at?: string | null
          structure_pdf_url?: string | null
          textbook_id?: string
          title?: string
          unit_no?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "textbook_units_textbook_id_fkey"
            columns: ["textbook_id"]
            isOneToOne: false
            referencedRelation: "textbooks"
            referencedColumns: ["id"]
          },
        ]
      }
      textbooks: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          key_grammar: string[]
          level: string
          series_id: string
          title: string
          unit_no: number
          updated_at: string
          volume_no: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          key_grammar?: string[]
          level: string
          series_id: string
          title: string
          unit_no: number
          updated_at?: string
          volume_no: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          key_grammar?: string[]
          level?: string
          series_id?: string
          title?: string
          unit_no?: number
          updated_at?: string
          volume_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "textbooks_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "textbook_series"
            referencedColumns: ["id"]
          },
        ]
      }
      translation_ai_reviews: {
        Row: {
          approval_id: string
          coaching: Json | null
          created_at: string
          id: string
          model: string | null
          reason: string | null
          reviewed_at: string
          sentence_id: string
          source_submitted_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id: string
          coaching?: Json | null
          created_at?: string
          id?: string
          model?: string | null
          reason?: string | null
          reviewed_at?: string
          sentence_id: string
          source_submitted_at: string
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_id?: string
          coaching?: Json | null
          created_at?: string
          id?: string
          model?: string | null
          reason?: string | null
          reviewed_at?: string
          sentence_id?: string
          source_submitted_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "translation_ai_reviews_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: true
            referencedRelation: "sentence_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      translation_process_checks: {
        Row: {
          answered_at: string | null
          answers: string[] | null
          approval_id: string
          choices: string[]
          created_at: string
          english: string
          id: string
          message: string
          sentence_id: string
          student_name: string
          student_note: string | null
          teacher_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          answers?: string[] | null
          approval_id: string
          choices: string[]
          created_at?: string
          english?: string
          id?: string
          message: string
          sentence_id: string
          student_name?: string
          student_note?: string | null
          teacher_id: string
          user_id: string
        }
        Update: {
          answered_at?: string | null
          answers?: string[] | null
          approval_id?: string
          choices?: string[]
          created_at?: string
          english?: string
          id?: string
          message?: string
          sentence_id?: string
          student_name?: string
          student_note?: string | null
          teacher_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "translation_process_checks_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: true
            referencedRelation: "sentence_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_workflows: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          print_requested_at: string | null
          printed_at: string | null
          printed_by: string | null
          status: Database["public"]["Enums"]["unit_workflow_status"]
          teacher_grade: string | null
          teacher_memo: string | null
          unit_id: string
          updated_at: string
          user_id: string
          workbook_submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          print_requested_at?: string | null
          printed_at?: string | null
          printed_by?: string | null
          status?: Database["public"]["Enums"]["unit_workflow_status"]
          teacher_grade?: string | null
          teacher_memo?: string | null
          unit_id: string
          updated_at?: string
          user_id: string
          workbook_submitted_at?: string | null
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          print_requested_at?: string | null
          printed_at?: string | null
          printed_by?: string | null
          status?: Database["public"]["Enums"]["unit_workflow_status"]
          teacher_grade?: string | null
          teacher_memo?: string | null
          unit_id?: string
          updated_at?: string
          user_id?: string
          workbook_submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "unit_workflows_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "textbook_units"
            referencedColumns: ["id"]
          },
        ]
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
      user_sentences: {
        Row: {
          code: string | null
          created_at: string
          id: string
          level: string | null
          text: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          level?: string | null
          text: string
          user_id?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          level?: string | null
          text?: string
          user_id?: string | null
        }
        Relationships: []
      }
      word_learning_skip_requests: {
        Row: {
          activity_id: string | null
          id: string
          requested_at: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          scope: string
          sentence_id: string
          stage: string
          status: string
          user_id: string
          word: string
          word_set: string[] | null
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          id?: string
          requested_at?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scope: string
          sentence_id: string
          stage: string
          status?: string
          user_id: string
          word: string
          word_set?: string[] | null
        }
        Update: {
          activity_id?: string | null
          id?: string
          requested_at?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scope?: string
          sentence_id?: string
          stage?: string
          status?: string
          user_id?: string
          word?: string
          word_set?: string[] | null
        }
        Relationships: []
      }
      word_pre_results: {
        Row: {
          assist_log: NonNullable<Json>
          completed: boolean
          id: string
          known_words: string[]
          sentence_id: string
          taken_at: string
          unknown_words: string[]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assist_log?: NonNullable<Json>
          completed?: boolean
          id?: string
          known_words?: string[]
          sentence_id: string
          taken_at?: string
          unknown_words?: string[]
          user_id?: string | null
        }
        Update: {
          assist_log?: NonNullable<Json>
          completed?: boolean
          id?: string
          known_words?: string[]
          sentence_id?: string
          taken_at?: string
          unknown_words?: string[]
          user_id?: string | null
        }
        Relationships: []
      }
      word_test_results: {
        Row: {
          attempt_no: number
          id: string
          items: NonNullable<Json>
          mode: string
          passed: boolean
          remediation_done: boolean
          score: number
          sentence_id: string
          taken_at: string
          user_id: string | null
          wrong_words: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          attempt_no?: number
          id?: string
          items: NonNullable<Json>
          mode?: string
          passed: boolean
          remediation_done?: boolean
          score: number
          sentence_id: string
          taken_at?: string
          user_id?: string | null
          wrong_words?: NonNullable<Json>
        }
        Update: {
          attempt_no?: number
          id?: string
          items?: NonNullable<Json>
          mode?: string
          passed?: boolean
          remediation_done?: boolean
          score?: number
          sentence_id?: string
          taken_at?: string
          user_id?: string | null
          wrong_words?: NonNullable<Json>
        }
        Relationships: []
      }
      workbook_print_logs: {
        Row: {
          answer_key: boolean
          hide_translation: boolean
          id: string
          mode: string
          passage_count: number
          printed_at: string
          printed_by: string
          student_id: string
          unit_ids: string[]
        }
        ComputedFields: never
        Insert: {
          answer_key?: boolean
          hide_translation?: boolean
          id?: string
          mode: string
          passage_count?: number
          printed_at?: string
          printed_by: string
          student_id: string
          unit_ids: string[]
        }
        Update: {
          answer_key?: boolean
          hide_translation?: boolean
          id?: string
          mode?: string
          passage_count?: number
          printed_at?: string
          printed_by?: string
          student_id?: string
          unit_ids?: string[]
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      answer_translation_process_check: {
        Args: { p_answers: string[]; p_id: string; p_note?: string }
        Returns: undefined
      }
      can_read_learning_student: {
        Args: { p_student_id: string }
        Returns: boolean
      }
      class_kpis_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_today: number
          avg_integrated_today: number
          pass_sentences_today: number
          total_students: number
          weekly_active_students: number
        }[]
      }
      class_queued_approval_marks: {
        Args: Record<PropertyKey, never>
        Returns: {
          approval_id: string
          created_at: string
          sentence_id: string
          user_id: string
        }[]
      }
      complete_class_review_attendance: {
        Args: { p_ids: string[]; p_student_ids: string[] }
        Returns: number
      }
      complete_class_review_coaching: {
        Args: { p_ids: string[] }
        Returns: number
      }
      fn_delete_annotation: { Args: { p_id: string }; Returns: undefined }
      fn_restore_annotation: { Args: { p_id: string }; Returns: undefined }
      fn_save_annotation: {
        Args: {
          p_aspect: number
          p_scope: string
          p_sentence_id: string
          p_strokes: Json
          p_user_id: string
        }
        Returns: string
      }
      fn_student_skip_sentence: {
        Args: { p_pin: string; p_sentence_id: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      held_teacher_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      learning_viewer_student_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      learning_viewer_unrestricted: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      master_analysis_spots: {
        Args: { p_sentence_id: string }
        Returns: {
          core: boolean
          owner_id: string
          required: boolean
        }[]
      }
      merge_passages_with_translations: {
        Args: { p_ids: string[] }
        Returns: undefined
      }
      next_session_no: {
        Args: { p_test_date: string; p_user_id: string }
        Returns: number
      }
      pronoun_referent_required_indices: {
        Args: { _sentence_id: string }
        Returns: number[]
      }
      send_translation_process_check: {
        Args: { p_approval_id: string; p_choices: string[]; p_message: string }
        Returns: string
      }
      upsert_cron_secret: { Args: { p_secret: string }; Returns: undefined }
    }
    Enums: {
      analysis_review_status: "pending" | "approved" | "rejected" | "cancelled"
      app_role: "student" | "teacher" | "admin"
      mem_direction_setting: "ko_to_en" | "en_to_ko" | "both"
      passage_mem_status: "draft" | "ready"
      passage_task_mode:
        | "analysis_only"
        | "memorize_only"
        | "analysis_and_memorize"
      print_request_status: "pending" | "printed" | "canceled"
      unit_workflow_status:
        | "learning"
        | "print_pending"
        | "printed"
        | "workbook_submitted"
        | "completed"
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
      analysis_review_status: ["pending", "approved", "rejected", "cancelled"],
      app_role: ["student", "teacher", "admin"],
      mem_direction_setting: ["ko_to_en", "en_to_ko", "both"],
      passage_mem_status: ["draft", "ready"],
      passage_task_mode: [
        "analysis_only",
        "memorize_only",
        "analysis_and_memorize",
      ],
      print_request_status: ["pending", "printed", "canceled"],
      unit_workflow_status: [
        "learning",
        "print_pending",
        "printed",
        "workbook_submitted",
        "completed",
      ],
    },
  },
} as const
