/**
 * Database contract — mirrors supabase/migrations.
 *
 * Hand-authored rather than generated so the repo type-checks before anyone
 * runs `supabase gen types`. Regenerate with:
 *   supabase gen types typescript --local > src/types/database.ts
 */

export type AppRole = 'apprentice' | 'art_director' | 'admin';
export type TaskKind = 'micro' | 'brief' | 'audit' | 'live_review' | 'capstone';
export type SubmissionState = 'draft' | 'queued' | 'submitted' | 'in_review' | 'approved' | 'revise';
export type SyncState = 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';
export type AuditState = 'none' | 'queued' | 'running' | 'complete' | 'failed';
export type SessionState = 'scheduled' | 'live' | 'ended' | 'canceled';
export type StreamProvider = 'zoom' | 'meet' | 'custom';
export type RsvpState = 'going' | 'maybe' | 'declined';
export type EnrollmentState = 'active' | 'paused' | 'completed' | 'dropped';
/**
 * Every way the balance can move.
 *
 * Credits are a *spending* currency: they enter the account only by being
 * granted or bought, and they leave it only by unlocking a challenge. Finishing
 * a challenge pays nothing — what it pays is the pass itself. Anything that
 * credited work back into the balance would make the sprint self-funding, which
 * is precisely what a paid platform cannot afford.
 */
export type CreditReason =
  | 'welcome_grant'
  | 'demo_grant'
  | 'subscription_grant'
  | 'annual_bonus'
  | 'pack_purchase'
  | 'challenge_unlock'
  | 'refund'
  | 'promo'
  | 'manual_adjust';

export type Json = {
  [key: string]: unknown;
}

/* -------------------------------------------------------------------------- */
/* Structured JSONB payloads                                                  */
/* -------------------------------------------------------------------------- */

export type DeliverableSpec = {
  format?: string;
  accepts?: string[];
  count?: number;
  dimensions?: string;
  pages?: number | string;
  items?: string[];
  variants?: string[];
  must_include?: string[];
  sections?: string[];
  answer_type?: string;
  publish_to_portfolio?: boolean;
}

export type HintMedia = {
  type: 'video' | 'gif' | 'image';
  url: string;
  poster?: string;
  duration_seconds: number;
  captions_url?: string;
}

/** Layer in the Day 1 Shock mock. Positions are percentages of the canvas. */
export type MockLayer = {
  id: string;
  type: 'pill' | 'heading' | 'body' | 'card' | 'button';
  text: string;
  top: number;
  start: number;
  width: number;
  /** The deliberately misaligned layer. Never leaks the answer on its own. */
  offset?: boolean;
}

export type MicroOption = { id: string; label: string };

/** Photoshop shock: a layer stack where one step is destructive. */
export type StackLayer = {
  id: string;
  name: string;
  kind: 'text' | 'adjustment' | 'raster' | 'smart' | 'group';
  note: string;
  /** Marks the offending layer. Presentation-neutral — never styled from this. */
  flagged?: boolean;
};

/** UX shock: statements where exactly one is a problem rather than a solution. */
export type MicroStatement = { id: string; text: string };

/**
 * Day 1 Shock configuration. One variant per track, all graded identically:
 * a single choice inside a time limit, checked server-side.
 */
export type MicroTaskPayload =
  | {
      variant: 'spot_the_error';
      time_limit_seconds: number;
      prompt: string;
      mock: { device: 'mobile' | 'desktop'; title: string; layers: MockLayer[] };
      options: MicroOption[];
    }
  | {
      variant: 'layer_stack';
      time_limit_seconds: number;
      prompt: string;
      stack: { title: string; layers: StackLayer[] };
      options: MicroOption[];
    }
  | {
      variant: 'pick_statement';
      time_limit_seconds: number;
      prompt: string;
      context: string;
      statements: MicroStatement[];
      options: MicroOption[];
    }

export type SubmissionFile = {
  storage_path: string;
  name: string;
  size: number;
  mime: string;
  checksum?: string;
  captured_at?: string;
}

/** Gemini micro-audit result. Strictly structured — no prose filler. */
export type AuditResult = {
  verdict: 'pass' | 'revise' | 'incomplete';
  score: number;
  criteria: {
    id: string;
    label: string;
    met: boolean;
    evidence: string;
  }[];
  detected: {
    alignment_issues: number;
    spacing_scale_violations: number;
    contrast_failures: number;
    font_count: number;
    color_count: number;
  };
  missing_deliverables: string[];
  model: string;
  audited_at: string;
}

export type AgendaItem = {
  minutes: number;
  label: string;
}

/* -------------------------------------------------------------------------- */
/* Rows                                                                       */
/* -------------------------------------------------------------------------- */

export type Cohort = {
  id: string;
  slug: string;
  name: string;
  starts_on: string;
  ends_on: string | null;
  timezone: string;
  art_director: string | null;
  seats: number;
  created_at: string;
}

export type ProfileLinks = {
  behance?: string;
  dribbble?: string;
  instagram?: string;
  linkedin?: string;
  x?: string;
  website?: string;
}

export type Profile = {
  id: string;
  handle: string | null;
  full_name: string | null;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  city: string | null;
  links: ProfileLinks;
  role: AppRole;
  cohort_id: string | null;
  locale: string;
  theme: 'dark' | 'light' | 'system';
  onboarded_at: string | null;
  day_one_at: string | null;
  day_one_ms: number | null;
  day_one_correct: boolean | null;
  created_at: string;
  updated_at: string;
}

export type Sprint = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  discipline: string;
  duration_days: number;
  difficulty: number;
  cover_gradient: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type SprintDay = {
  id: string;
  sprint_id: string;
  day_number: number;
  title: string;
  theme: string | null;
  unlock_offset: number;
  is_milestone: boolean;
}

/**
 * One client scenario. Each day offers three; the learner picks one, and the
 * choice is recorded on the submission so review and portfolio show which brief
 * was actually answered.
 */
export type TaskVariant = {
  id: string;
  label: string;
  client: string;
};

/** Client-visible task columns. `solution` and `hint_media` are revoked. */
export type Task = {
  id: string;
  sprint_day_id: string;
  order_index: number;
  kind: TaskKind;
  title: string;
  /** الهدف المهاري — what this day trains. */
  skill_objective: string;
  /** مهمة الوكالة — the assignment, in one imperative sentence. */
  assignment: string;
  /** النماذج الثلاثة — pick one. */
  variants: TaskVariant[];
  /** مخرج التسليم — what must be handed in. */
  deliverable: string;
  client_name: string | null;
  client_logo_hint: string | null;
  client_brief: string;
  deliverable_spec: DeliverableSpec;
  acceptance_criteria: string[];
  estimated_minutes: number;
  /** What it costs to open this challenge. Zero for the free taster. */
  credit_cost: number;
  tool_slug: string | null;
  is_day_one_shock: boolean;
  payload: MicroTaskPayload | Record<string, never>;
  requires_upload: boolean;
  created_at: string;
  updated_at: string;
}

export type Enrollment = {
  id: string;
  user_id: string;
  sprint_id: string;
  cohort_id: string | null;
  status: EnrollmentState;
  started_on: string;
  current_day: number;
  streak_count: number;
  last_active_on: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type Submission = {
  id: string;
  user_id: string;
  task_id: string;
  enrollment_id: string | null;
  client_uuid: string;
  /** Which of the three client scenarios the learner chose. */
  variant_choice: string | null;
  status: SubmissionState;
  sync_status: SyncState;
  sync_attempts: number;
  sync_error: string | null;
  device_id: string | null;
  notes: string | null;
  files: SubmissionFile[];
  self_review: Record<string, unknown>;
  response: Record<string, unknown>;
  audit_status: AuditState;
  audit: AuditResult | null;
  audit_model: string | null;
  audited_at: string | null;
  score: number | null;
  reviewer_id: string | null;
  reviewer_notes: string | null;
  reviewed_at: string | null;
  client_created_at: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type UserCredits = {
  user_id: string;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  updated_at: string;
}

export type CreditLedgerEntry = {
  id: string;
  user_id: string;
  delta: number;
  reason: CreditReason;
  ref_type: string | null;
  ref_id: string | null;
  balance_after: number;
  note: string | null;
  idempotency_key: string;
  created_at: string;
}

/**
 * A revealed tutorial.
 *
 * The tutorial ships with the challenge — charging for it again would be
 * charging twice for one thing. The lock that remains is pedagogical: it opens
 * after a first attempt, and `before_attempt` records the learner who forced it
 * early so the art director can see it in the review.
 */
export type HintReveal = {
  user_id: string;
  task_id: string;
  before_attempt: boolean;
  revealed_at: string;
}

/* -------------------------------------------------------------------------- */
/* Billing                                                                    */
/* -------------------------------------------------------------------------- */

export type BillingInterval = 'month' | 'year';
export type PlanSlug = 'free' | 'monthly' | 'annual';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired';
export type PurchaseStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type Plan = {
  slug: PlanSlug;
  title: string;
  tagline: string;
  /** Halalas — integer minor units, so no float ever touches a price. */
  price_minor: number;
  currency: 'SAR';
  interval: BillingInterval | null;
  /** Credits granted at the start of every billing month. */
  monthly_credits: number;
  /** One-off credits granted when an annual term is activated. */
  activation_bonus: number;
  features: string[];
  is_default: boolean;
}

export type CreditPack = {
  slug: string;
  title: string;
  credits: number;
  price_minor: number;
  currency: 'SAR';
  /** Marketing flag only — never affects what is charged. */
  best_value: boolean;
}

export type Subscription = {
  id: string;
  user_id: string;
  plan: PlanSlug;
  status: SubscriptionStatus;
  interval: BillingInterval | null;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  /** Set once the last monthly grant landed, so it can never double-pay. */
  last_grant_on: string | null;
  provider: string;
  provider_ref: string | null;
  created_at: string;
  updated_at: string;
}

export type Purchase = {
  id: string;
  user_id: string;
  kind: 'subscription' | 'pack';
  /** Plan slug or pack slug. */
  item: string;
  credits: number;
  amount_minor: number;
  currency: 'SAR';
  status: PurchaseStatus;
  provider: string;
  provider_ref: string | null;
  idempotency_key: string;
  created_at: string;
}

/** One paid-for challenge. Insert-only: an unlock is never revoked. */
export type ChallengeUnlock = {
  user_id: string;
  task_id: string;
  credits_paid: number;
  /** True for the one free challenge every account gets. */
  was_free: boolean;
  unlocked_at: string;
}

export type ReviewSession = {
  id: string;
  cohort_id: string | null;
  sprint_id: string | null;
  title: string;
  agenda: AgendaItem[];
  director_name: string;
  director_role: string | null;
  director_avatar: string | null;
  starts_at: string;
  ends_at: string;
  timezone: string;
  provider: StreamProvider;
  stream_url: string | null;
  replay_url: string | null;
  capacity: number;
  status: SessionState;
  created_at: string;
  updated_at: string;
}

export type ReviewRsvp = {
  session_id: string;
  user_id: string;
  status: RsvpState;
  submission_id: string | null;
  question: string | null;
  attended: boolean;
  created_at: string;
  updated_at: string;
}

export type Portfolio = {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  headline: string | null;
  bio: string | null;
  accent: string;
  is_public: boolean;
  watermark: boolean;
  share_token: string;
  view_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export type PortfolioItem = {
  id: string;
  portfolio_id: string;
  submission_id: string;
  order_index: number;
  headline: string | null;
  role_summary: string | null;
  process_notes: string | null;
  outcome_notes: string | null;
  cover_path: string | null;
  created_at: string;
}

/** Row shape of `public.v_sprint_board`. */
export type SprintBoardRow = {
  sprint_id: string;
  day_id: string;
  day_number: number;
  day_title: string;
  day_theme: string | null;
  is_milestone: boolean;
  unlock_offset: number;
  task_id: string;
  task_title: string;
  task_kind: TaskKind;
  client_name: string | null;
  estimated_minutes: number;
  credit_cost: number;
  tool_slug: string | null;
  requires_upload: boolean;
  is_day_one_shock: boolean;
  submission_id: string | null;
  submission_status: SubmissionState | null;
  sync_status: SyncState | null;
  score: number | null;
  submitted_at: string | null;
  hint_revealed: boolean;
  /** Paid for (or free), so the brief is readable. */
  purchased: boolean;
  /** Reached by the calendar and by the milestone gate. */
  unlocked: boolean;
  skill_objective: string;
  variant_choice: string | null;
}

/** Payload of `public.get_public_case_study`. */
export type PublicCaseStudy = {
  portfolio: {
    slug: string;
    title: string;
    headline: string | null;
    bio: string | null;
    accent: string;
    watermark: boolean;
    published_at: string | null;
  };
  author: {
    full_name: string | null;
    handle: string | null;
    headline: string | null;
    avatar_url: string | null;
  };
  items: {
    id: string;
    order_index: string;
    headline: string;
    role_summary: string | null;
    process_notes: string | null;
    outcome_notes: string | null;
    cover_path: string | null;
    task_title: string;
    client_name: string | null;
    brief: string;
    deliverable_spec: DeliverableSpec;
    score: number | null;
    reviewer_notes: string | null;
    audit: AuditResult | null;
    submitted_at: string | null;
    sprint_title: string;
    day_number: number;
  }[];
}

/**
 * Outcome of the 60-second taster.
 *
 * No credits: this is the free sample, and what it hands back is a verdict and
 * the reasoning behind it. The percentile is what makes it land — being told
 * where you sit against everyone else who tried is the hook that a credit
 * payout never was.
 */
export type DayOneResult = {
  submission_id: string;
  correct: boolean;
  elapsed_ms: number;
  /** Share of learners who were slower or wrong, 0–100. */
  percentile: number;
  explanation: string | null;
}

/* -------------------------------------------------------------------------- */
/* supabase-js generic                                                        */
/* -------------------------------------------------------------------------- */

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  // Pins the PostgREST feature set the generated helpers assume.
  __InternalSupabase: { PostgrestVersion: '12' };
  public: {
    Tables: {
      cohorts: Table<Cohort>;
      profiles: Table<Profile>;
      sprints: Table<Sprint>;
      sprint_days: Table<SprintDay>;
      tasks: Table<Task>;
      enrollments: Table<Enrollment>;
      submissions: Table<Submission>;
      user_credits: Table<UserCredits>;
      credit_ledger: Table<CreditLedgerEntry>;
      hint_reveals: Table<HintReveal>;
      challenge_unlocks: Table<ChallengeUnlock>;
      subscriptions: Table<Subscription>;
      purchases: Table<Purchase>;
      review_sessions: Table<ReviewSession>;
      review_rsvps: Table<ReviewRsvp>;
      portfolios: Table<Portfolio>;
      portfolio_items: Table<PortfolioItem>;
    };
    Views: {
      v_sprint_board: { Row: SprintBoardRow; Relationships: [] };
    };
    Functions: {
      upsert_submission: {
        Args: {
          p_client_uuid: string;
          p_task_id: string;
          p_status: SubmissionState;
          p_notes?: string | null;
          p_files?: SubmissionFile[];
          p_response?: Record<string, unknown>;
          p_self_review?: Record<string, unknown>;
          p_device_id?: string | null;
          p_client_at?: string;
        };
        Returns: Submission;
      };
      complete_day_one: {
        Args: {
          p_task_id: string;
          p_client_uuid: string;
          p_answer: { answer: string };
          p_elapsed_ms: number;
        };
        Returns: DayOneResult;
      };
      reveal_hint: {
        Args: { p_task_id: string; p_before_attempt: boolean };
        Returns: HintReveal;
      };
      unlock_challenge: { Args: { p_task_id: string }; Returns: ChallengeUnlock };
      get_task_hint: {
        Args: { p_task_id: string };
        Returns: { unlocked: boolean; media: HintMedia | null };
      };
      /** Grants a purchase's credits. Callable only by the service role. */
      settle_purchase: {
        Args: { p_idempotency_key: string; p_provider_ref: string | null };
        Returns: { credits: number; balance: number };
      };
      is_day_unlocked: { Args: { p_user_id: string; p_day_id: string }; Returns: boolean };
      get_public_case_study: { Args: { p_slug: string }; Returns: PublicCaseStudy | null };
      bump_portfolio_views: { Args: { p_slug: string }; Returns: void };
    };
    Enums: {
      app_role: AppRole;
      task_kind: TaskKind;
      submission_state: SubmissionState;
      sync_state: SyncState;
      audit_state: AuditState;
      credit_reason: CreditReason;
      session_state: SessionState;
      stream_provider: StreamProvider;
      rsvp_state: RsvpState;
      enrollment_state: EnrollmentState;
    };
    CompositeTypes: Record<never, never>;
  };
}
