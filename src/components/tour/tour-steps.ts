import { readStoredValue } from "@/lib/migrated-storage";

export interface TourStep {
  id: string;
  /** CSS selector for the target element (uses data-tour attribute) */
  selector: string;
  title: string;
  description: string;
  /** URL pattern the step belongs to (exact match or prefix) */
  page: string;
  /** Where the tooltip appears relative to the target */
  placement: "top" | "bottom" | "left" | "right";
  /**
   * If set, clicking "Next" navigates to this URL before activating
   * the next step. Useful when the next step is on a different page.
   */
  advanceTo?: string;
  /** Wait for an element matching this selector before showing the step */
  waitFor?: string;
  /** If true, clicking the target does NOT auto-advance the tour */
  noAutoAdvance?: boolean;
  /**
   * CSS selector for an input/textarea. When set, "Next" is disabled
   * until the matched element has a non-empty value.
   */
  requireInput?: string;
  /**
   * CSS selector â€” auto-advance the tour when an element matching this
   * selector appears in the DOM (e.g. a dropdown menu item after opening).
   */
  advanceOnAppear?: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "new-interview",
    selector: '[data-tour="new-interview"]',
    title: "Create a new interview",
    description:
      'Click **"+ New Interview"** to set up your first AI-powered interview.',
    page: "/dashboard",
    placement: "bottom",
  },
  {
    id: "interview-prompt",
    selector: '[data-tour="interview-prompt"]',
    title: "Describe your interview",
    description:
      "**Type a description** of the interview you need. Be specific about the role and skills you want to assess.",
    page: "/interviews/new",
    placement: "bottom",
    noAutoAdvance: true,
    requireInput: "#ai-description",
  },
  {
    id: "generate-interview",
    noAutoAdvance: true,
    advanceOnAppear: '[data-tour="accept-create"]',
    selector: '[data-tour="generate-interview"] button',
    title: "Generate with AI",
    description:
      'Click **"Generate"** to let AI create a complete interview structure with questions and assessment criteria.',
    page: "/interviews/new",
    placement: "top",
  },
  {
    id: "accept-create",
    selector: '[data-tour="accept-create"]',
    title: "Accept & create",
    description:
      'Review the AI-generated questions, then click **"Accept & create"** to create the interview.',
    page: "/interviews/new",
    placement: "top",
    waitFor: '[data-tour="accept-create"]',
  },
  {
    id: "choose-ai",
    selector: "#mode-ai-interview",
    title: "Choose AI Interview",
    description: "Select **AI Interview** for a voice interview with automated scoring.",
    page: "/edit",
    placement: "bottom",
  },
  {
    id: "launch-ai",
    selector: "#mode-launch-btn",
    title: "Create a candidate link",
    description: "Click **Launch** to create the invitation.",
    page: "/edit",
    placement: "top",
    noAutoAdvance: true,
    advanceOnAppear: '[data-tour="copy-candidate-link"]',
  },
  {
    id: "share-link",
    selector: '[data-tour="copy-candidate-link"]',
    title: "Copy the invitation",
    description: "Copy the link to share it with your candidate.",
    page: "/edit",
    placement: "top",
  },
  {
    id: "open-candidate",
    selector: '[data-tour="open-candidate"]',
    title: "Open the candidate interview",
    description: "Open the invitation to see the candidate experience, or choose **Finish** to stay here.",
    page: "/edit",
    placement: "top",
  },
];

export const TOUR_STORAGE_KEY = "antifirm_onboarding_tour";
export const TOUR_EDIT_URL_KEY = "antifirm_tour_last_edit_url";

export interface TourState {
  currentStep: number;
  completed: boolean;
  dismissed: boolean;
}

export function getStoredTourState(): TourState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = readStoredValue(TOUR_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredTourState(state: TourState) {
  if (typeof window === "undefined") return;
  readStoredValue(TOUR_STORAGE_KEY);
  localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(state));
}
